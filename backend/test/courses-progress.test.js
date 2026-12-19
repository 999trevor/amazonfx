import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { pool } = await import("../src/db.js");
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await pool.end();
});

test("enrolled courses include lesson progress and the learner's recent quiz results", async () => {
  const originalExecute = pool.execute;
  const enrolledCourse = {
    id: 2,
    title: "Foundations",
    lesson_count: 4,
    completed_lessons: 2,
    last_lesson_id: 8,
    last_lesson_title: "Risk management",
    last_accessed_at: "2026-12-19 10:00:00",
  };
  const quizResult = {
    id: 13,
    course_id: 2,
    course_title: "Foundations",
    quiz_title: "Position sizing",
    score: 8,
    percentage: "80.00",
    completed_at: "2026-12-19 10:05:00",
  };
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Progress learner",
        email: "learner@example.com",
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM course_enrollments ce")) {
      assert.deepEqual(params, [42]);
      assert.doesNotMatch(sql, /ce\.last_accessed_at/);
      return [[enrolledCourse], []];
    }
    if (sql.includes("FROM quiz_attempts qa")) {
      assert.deepEqual(params, [42]);
      return [[quizResult], []];
    }
    throw new Error(`Unexpected enrolled-courses query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const response = await fetch(`${baseUrl}/api/courses/enrolled`, {
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      enrollments: [enrolledCourse],
      recent_quiz_results: [quizResult],
    });
  } finally {
    pool.execute = originalExecute;
  }
});

test("lesson progress updates only active enrollments and recalculates course progress", async () => {
  const originalExecute = pool.execute;
  const writes = [];
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Progress learner",
        email: "learner@example.com",
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT ce.user_id FROM course_enrollments ce")) {
      assert.match(sql, /ce\.enrollment_status = 'active'/);
      assert.match(sql, /ce\.payment_status IN \('free', 'completed'\)/);
      return [[{ user_id: 42 }], []];
    }
    if (sql.includes("INSERT INTO student_progress")) {
      writes.push({ sql, params });
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("SELECT COUNT(l.id) AS lesson_count")) {
      return [[{ lesson_count: 4, completed_lessons: 3 }], []];
    }
    if (sql.includes("UPDATE course_enrollments")) {
      assert.match(sql, /SET progress_percent = \?/);
      assert.doesNotMatch(sql, /last_accessed_at = CURRENT_TIMESTAMP/);
      writes.push({ sql, params });
      return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected lesson-progress query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const response = await fetch(`${baseUrl}/api/courses/2/lessons/8/progress`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ status: "completed" }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      progress: { lesson_count: 4, completed_lessons: 3, progress_percent: 75 },
    });
    assert.equal(writes.length, 2);
    assert.deepEqual(writes[0].params, [42, 2, 8, "completed", "completed"]);
    assert.deepEqual(writes[1].params, [75, 42, 2]);
  } finally {
    pool.execute = originalExecute;
  }
});

test("lesson progress rejects invalid states and lessons outside an active enrollment", async () => {
  const originalExecute = pool.execute;
  let writeCount = 0;
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Progress learner",
        email: "learner@example.com",
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT ce.user_id FROM course_enrollments ce")) return [[], []];
    if (sql.includes("INSERT INTO student_progress") || sql.includes("UPDATE course_enrollments")) {
      writeCount += 1;
      return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected lesson-progress query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const headers = {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    };
    const invalidStatusResponse = await fetch(`${baseUrl}/api/courses/2/lessons/8/progress`, {
      method: "POST",
      headers,
      body: JSON.stringify({ status: "not_started" }),
    });
    assert.equal(invalidStatusResponse.status, 400);

    const unenrolledResponse = await fetch(`${baseUrl}/api/courses/2/lessons/8/progress`, {
      method: "POST",
      headers,
      body: JSON.stringify({ status: "in_progress" }),
    });
    assert.equal(unenrolledResponse.status, 403);
    assert.equal(writeCount, 0);
  } finally {
    pool.execute = originalExecute;
  }
});
