import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { pool } = await import("../src/db.js");
let server;
let baseUrl;

const student = {
  id: 42,
  name: "Assessment learner",
  email: "assessment@example.com",
  role: "user",
  status: "active",
  token_version: 0,
};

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

function installStudentAuth() {
  const originalExecute = pool.execute;
  pool.execute = async (query) => {
    if (String(query).includes("FROM users WHERE id = ? LIMIT 1")) return [[student], []];
    throw new Error(`Unexpected student assessment query: ${query}`);
  };
  return () => {
    pool.execute = originalExecute;
  };
}

function quizRows() {
  return [
    {
      id: 11,
      question_text: "Which chart is used?",
      question_type: "multiple_choice",
      position: 0,
      points: 2,
      correct_option_count: 1,
      option_id: 111,
      option_text: "Candlestick",
      option_position: 0,
    },
    {
      id: 11,
      question_text: "Which chart is used?",
      question_type: "multiple_choice",
      position: 0,
      points: 2,
      correct_option_count: 1,
      option_id: 112,
      option_text: "Pie",
      option_position: 1,
    },
    {
      id: 12,
      question_text: "Is risk management important?",
      question_type: "true_false",
      position: 1,
      points: 1,
      correct_option_count: 1,
      option_id: 121,
      option_text: "False",
      option_position: 0,
    },
    {
      id: 12,
      question_text: "Is risk management important?",
      question_type: "true_false",
      position: 1,
      points: 1,
      correct_option_count: 1,
      option_id: 122,
      option_text: "True",
      option_position: 1,
    },
  ];
}

test("objective quiz attempts save answers and are graded server-side without exposing answer keys", async () => {
  const restoreAuth = installStudentAuth();
  const originalGetConnection = pool.getConnection;
  const token = createAccessToken({ id: student.id, token_version: student.token_version });
  const headers = { authorization: `Bearer ${token}` };
  const quiz = { id: 5, course_id: 2, title: "Foundations quiz", passing_score: 70, attempts_allowed: 2, time_limit_minutes: null };
  const questions = quizRows();
  const savedAnswers = [];
  let attemptStatus = "in_progress";
  let answerUpdateCount = 0;
  let attemptScore = null;

  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) return [[student], []];
    if (sql.includes("FROM course_enrollments ce")) return [[{ user_id: student.id }], []];
    if (sql.includes("FROM quizzes WHERE id = ? AND course_id = ?")) return [[quiz], []];
    if (sql.includes("FROM quiz_questions qq")) {
      assert.doesNotMatch(sql, /,\s*qo\.is_correct\b/);
      return [questions, []];
    }
    throw new Error(`Unexpected quiz detail query: ${sql}`);
  };

  try {
    const detailResponse = await fetch(`${baseUrl}/api/courses/2/quizzes/5`, { headers });
    assert.equal(detailResponse.status, 200);
    const detail = await detailResponse.json();
    assert.equal(detail.unsupported_reason, null);
    assert.equal(detail.questions.length, 2);
    assert.ok(detail.questions.every((question) => question.options.every((option) => !("is_correct" in option))));
    assert.doesNotMatch(JSON.stringify(detail), /correct_option_count|is_correct/);

    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
      execute: async (query, params = []) => {
        const sql = String(query);
        if (sql.includes("FROM course_enrollments ce")) return [[{ user_id: student.id }], []];
        if (sql.includes("SELECT q.id, q.attempts_allowed")) return [[quiz], []];
        if (sql.includes("FROM quiz_questions qq")) return [questions, []];
        if (sql.includes("WHERE quiz_id = ? AND user_id = ? AND status = 'in_progress'")) return [[], []];
        if (sql.includes("SELECT COUNT(*) AS total FROM quiz_attempts")) return [[{ total: 0 }], []];
        if (sql.includes("INSERT INTO quiz_attempts")) return [{ insertId: 55 }, []];
        if (sql.includes("SELECT question_id, selected_option_id FROM quiz_answers")) return [savedAnswers, []];
        if (sql.includes("SELECT started_at FROM quiz_attempts")) return [[{ started_at: new Date() }], []];
        if (sql.includes("SELECT q.time_limit_minutes")) return [[quiz], []];
        if (sql.includes("SELECT TIMESTAMPDIFF")) return [[{ elapsed_seconds: 1 }], []];
        if (sql.includes("SELECT id FROM quiz_questions")) return [[{ id: params[0] }], []];
        if (sql.includes("SELECT id FROM quiz_options")) return [[{ id: params[0] }], []];
        if (sql.includes("SELECT id FROM quiz_answers")) {
          return [savedAnswers.filter((answer) => answer.question_id === params[1]), []];
        }
        if (sql.includes("INSERT INTO quiz_answers")) {
          savedAnswers.push({
            id: savedAnswers.length + 1,
            attempt_id: params[0],
            question_id: params[1],
            selected_option_id: params[2],
          });
          return [{ insertId: savedAnswers.length }, []];
        }
        if (sql.includes("SELECT q.id, q.passing_score")) return [[quiz], []];
        if (sql.includes("WHERE id = ? AND quiz_id = ? AND user_id = ? AND status = 'in_progress'")) {
          return [attemptStatus === "in_progress" ? [{ id: 55 }] : [], []];
        }
        if (sql.includes("SELECT qa.question_id, qo.is_correct, qq.points")) {
          return [[
            { question_id: 11, is_correct: 1, points: 2 },
            { question_id: 12, is_correct: 0, points: 1 },
          ], []];
        }
        if (sql.includes("UPDATE quiz_answers SET is_correct")) {
          answerUpdateCount += 1;
          return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("UPDATE quiz_attempts")) {
          attemptScore = params[0];
          attemptStatus = "completed";
          return [{ affectedRows: 1 }, []];
        }
        throw new Error(`Unexpected quiz attempt query: ${sql}`);
      },
    });

    const startResponse = await fetch(`${baseUrl}/api/courses/2/quizzes/5/attempts`, {
      method: "POST",
      headers,
    });
    assert.equal(startResponse.status, 201);
    assert.equal((await startResponse.json()).attempt.id, 55);

    for (const [questionId, optionId] of [[11, 111], [12, 121]]) {
      const saveResponse = await fetch(`${baseUrl}/api/courses/2/quizzes/5/attempts/55/answers`, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ question_id: questionId, selected_option_id: optionId }),
      });
      assert.equal(saveResponse.status, 200);
    }

    const submitResponse = await fetch(`${baseUrl}/api/courses/2/quizzes/5/attempts/55/submit`, {
      method: "POST",
      headers,
    });
    assert.equal(submitResponse.status, 200);
    assert.deepEqual((await submitResponse.json()).result, {
      score: 2,
      total_points: 3,
      percentage: 66.67,
      passed: false,
      answers: [
        { question_id: 11, is_correct: true, points_earned: 2 },
        { question_id: 12, is_correct: false, points_earned: 0 },
      ],
    });
    assert.equal(attemptScore, 2);
    assert.equal(answerUpdateCount, 2);
    assert.equal(attemptStatus, "completed");
  } finally {
    restoreAuth();
    pool.getConnection = originalGetConnection;
  }
});

test("written-question quizzes cannot start an auto-graded attempt", async () => {
  const restoreAuth = installStudentAuth();
  const originalGetConnection = pool.getConnection;
  const token = createAccessToken({ id: student.id, token_version: student.token_version });
  let attemptCreated = false;

  pool.getConnection = async () => ({
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (query) => {
      const sql = String(query);
      if (sql.includes("FROM course_enrollments ce")) return [[{ user_id: student.id }], []];
      if (sql.includes("SELECT q.id, q.attempts_allowed")) {
        return [[{ id: 5, attempts_allowed: 1, time_limit_minutes: null }], []];
      }
      if (sql.includes("FROM quiz_questions qq")) {
        return [[{
          id: 20,
          question_text: "Explain your approach.",
          question_type: "essay",
          position: 0,
          points: 5,
          correct_option_count: 0,
          option_id: null,
          option_text: null,
          option_position: null,
        }], []];
      }
      if (sql.includes("INSERT INTO quiz_attempts")) {
        attemptCreated = true;
        return [{ insertId: 56 }, []];
      }
      throw new Error(`Unexpected written-quiz query: ${sql}`);
    },
  });

  try {
    const response = await fetch(`${baseUrl}/api/courses/2/quizzes/5/attempts`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /written questions/);
    assert.equal(attemptCreated, false);
  } finally {
    restoreAuth();
    pool.getConnection = originalGetConnection;
  }
});
