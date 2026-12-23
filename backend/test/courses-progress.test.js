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

test("course preview returns curriculum metadata without lesson content or resource URLs", async () => {
  const originalExecute = pool.execute;
  const course = {
    id: 2,
    title: "Foundations",
    description: "Market basics",
    level: "beginner",
    estimated_minutes: 120,
    price: 0,
    currency: "KES",
    is_free: 1,
    category: "Forex Fundamentals",
    thumbnail_url: null,
    requirements: null,
    learning_outcomes: "Read a chart",
    is_featured: 0,
    instructor_name: "Academy instructor",
  };
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM courses c")) {
      assert.deepEqual(params, [2]);
      assert.doesNotMatch(sql, /l\.content|course_materials|\.url/);
      return [[course], []];
    }
    if (sql.includes("FROM course_modules cm")) {
      assert.deepEqual(params, [2]);
      return [[{
        id: 5,
        title: "Introduction",
        description: "Start here",
        position: 0,
        lesson_id: 8,
        lesson_title: "Reading a chart",
        lesson_position: 0,
        estimated_minutes: 20,
      }], []];
    }
    throw new Error(`Unexpected course-preview query: ${sql}`);
  };

  try {
    const response = await fetch(`${baseUrl}/api/courses/2`);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.course, course);
    assert.deepEqual(result.modules, [{
      id: 5,
      title: "Introduction",
      description: "Start here",
      position: 0,
      lessons: [{ id: 8, title: "Reading a chart", position: 0, estimated_minutes: 20 }],
    }]);
    assert.doesNotMatch(JSON.stringify(result), /secret lesson body|private-resource\.pdf/);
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

test("course completion requires every lesson and only updates an active paid enrollment", async () => {
  const originalExecute = pool.execute;
  let completedLessons = 1;
  let updateCount = 0;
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
    if (sql.includes("SELECT COUNT(l.id) AS lesson_count")) {
      assert.deepEqual(params, [42, 2]);
      return [[{ lesson_count: 2, completed_lessons: completedLessons }], []];
    }
    if (sql.includes("UPDATE course_enrollments")) {
      assert.match(sql, /enrollment_status = 'active'/);
      assert.match(sql, /payment_status IN \('free', 'completed'\)/);
      updateCount += 1;
      return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected course-completion query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const options = {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    };
    const incompleteResponse = await fetch(`${baseUrl}/api/courses/2/complete`, options);
    assert.equal(incompleteResponse.status, 409);
    assert.equal(updateCount, 0);

    completedLessons = 2;
    const completeResponse = await fetch(`${baseUrl}/api/courses/2/complete`, options);
    assert.equal(completeResponse.status, 200);
    assert.equal(updateCount, 1);
  } finally {
    pool.execute = originalExecute;
  }
});

test("saving a lesson requires enrollment and stores it under the authenticated student", async () => {
  const originalExecute = pool.execute;
  let hasActiveEnrollment = false;
  const savedLessonParams = [];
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
    if (sql.includes("SELECT l.id FROM lessons l")) {
      assert.deepEqual(params, [42, 8, 2]);
      assert.match(sql, /ce\.enrollment_status = 'active'/);
      assert.match(sql, /ce\.payment_status IN \('free', 'completed'\)/);
      return [hasActiveEnrollment ? [{ id: 8 }] : [], []];
    }
    if (sql.includes("INSERT INTO student_saved_lessons")) {
      savedLessonParams.push(params);
      return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected saved-lesson query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const options = {
      method: "PUT",
      headers: { authorization: `Bearer ${token}` },
    };
    const deniedResponse = await fetch(`${baseUrl}/api/courses/2/lessons/8/saved`, options);
    assert.equal(deniedResponse.status, 403);
    assert.equal(savedLessonParams.length, 0);

    hasActiveEnrollment = true;
    const savedResponse = await fetch(`${baseUrl}/api/courses/2/lessons/8/saved`, options);
    assert.equal(savedResponse.status, 200);
    assert.deepEqual(savedLessonParams, [[42, 8]]);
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
