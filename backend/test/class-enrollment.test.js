import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-class-enrollment-secret";

const [{ app }, { createAccessToken }, { pool }] = await Promise.all([
  import("../src/app.js"),
  import("../src/auth.js"),
  import("../src/db.js"),
]);

const originalExecute = pool.execute;
const originalGetConnection = pool.getConnection;
const originalEnd = pool.end;
let server;
let baseUrl;
let capacity = 1;
let enrollments = [];
let nextEnrollmentId = 1;
let lockQueue = Promise.resolve();

function resetState(nextCapacity = 1) {
  capacity = nextCapacity;
  enrollments = [];
  nextEnrollmentId = 1;
  lockQueue = Promise.resolve();
}

function createConnection() {
  let releaseRowLock = null;
  let insertedEnrollment = null;

  return {
    async beginTransaction() {},
    async execute(query, params = []) {
      const sql = String(query);
      if (sql.includes("FROM classes WHERE id = ? AND status = 'scheduled' FOR UPDATE")) {
        let release;
        const previousLock = lockQueue;
        lockQueue = new Promise((resolve) => {
          release = resolve;
        });
        await previousLock;
        releaseRowLock = release;
        return [[{ id: Number(params[0]), max_capacity: capacity, enrollment_open: 1 }], []];
      }
      if (sql.includes("SELECT id FROM class_enrollments WHERE user_id = ? AND class_id = ?")) {
        const enrollment = enrollments.find(
          (entry) => entry.userId === Number(params[0]) && entry.classId === Number(params[1]),
        );
        return [enrollment ? [{ id: enrollment.id }] : [], []];
      }
      if (sql.includes("SELECT COUNT(*) as enrolled FROM class_enrollments WHERE class_id = ?")) {
        return [[{ enrolled: enrollments.filter((entry) => entry.classId === Number(params[0])).length }], []];
      }
      if (sql.includes("INSERT INTO class_enrollments")) {
        insertedEnrollment = {
          id: nextEnrollmentId++,
          userId: Number(params[0]),
          classId: Number(params[1]),
        };
        enrollments.push(insertedEnrollment);
        return [{ insertId: insertedEnrollment.id }, []];
      }
      throw new Error(`Unexpected enrollment query: ${sql}`);
    },
    async commit() {
      releaseRowLock?.();
      releaseRowLock = null;
    },
    async rollback() {
      if (insertedEnrollment) {
        enrollments = enrollments.filter((entry) => entry !== insertedEnrollment);
      }
      releaseRowLock?.();
      releaseRowLock = null;
    },
    release() {
      releaseRowLock?.();
      releaseRowLock = null;
    },
  };
}

function tokenFor(userId) {
  return createAccessToken({ id: userId, token_version: 0 });
}

async function enroll(userId) {
  return fetch(`${baseUrl}/api/classes/1/enroll`, {
    method: "POST",
    headers: { cookie: `afx_session=${tokenFor(userId)}` },
  });
}

before(async () => {
  pool.execute = async (query, params = []) => {
    if (String(query).includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]),
        name: `Test user ${params[0]}`,
        email: `test-${params[0]}@example.com`,
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    throw new Error(`Unexpected pool query: ${String(query)}`);
  };
  pool.getConnection = async () => createConnection();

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
  pool.execute = originalExecute;
  pool.getConnection = originalGetConnection;
  await originalEnd.call(pool);
});

test("only one user receives the final class seat", async () => {
  resetState(1);
  const responses = await Promise.all([enroll(1), enroll(2)]);

  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal(enrollments.length, 1);
});

test("repeated simultaneous enrollment requests create one enrollment", async () => {
  resetState(5);
  const responses = await Promise.all([enroll(7), enroll(7)]);

  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 400]);
  assert.equal(enrollments.length, 1);

  const retryResponse = await enroll(7);
  assert.equal(retryResponse.status, 400);
  assert.equal(enrollments.length, 1);
});
