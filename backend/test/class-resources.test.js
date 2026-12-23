import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { access, unlink } from "node:fs/promises";
import path from "node:path";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { config } = await import("../src/config.js");
const { pool } = await import("../src/db.js");

let server;
let baseUrl;
let uploadedFileKey;

const users = {
  42: { id: 42, name: "Resource admin", email: "admin@example.com", role: "admin", status: "active", token_version: 0 },
  43: { id: 43, name: "Enrolled student", email: "enrolled@example.com", role: "user", status: "active", token_version: 0 },
  44: { id: 44, name: "Other student", email: "other@example.com", role: "user", status: "active", token_version: 0 },
};

function authHeaders(userId) {
  return { authorization: `Bearer ${createAccessToken({ id: userId, token_version: 0 })}` };
}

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
  if (uploadedFileKey) {
    await unlink(path.join(config.classResourceStorageDir, uploadedFileKey)).catch(() => {});
  }
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await pool.end();
});

test("resource listings only include private resources for enrolled users and admins", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[users[Number(params[0])]], []];
    }
    if (sql.includes("FROM class_resources") && sql.includes("ORDER BY created_at DESC")) {
      const resources = [
        { id: 1, title: "Public notes", is_public: 1 },
        { id: 2, title: "Enrolled notes", is_public: 0 },
      ];
      if (sql.includes("AND is_public = TRUE")) return [resources.filter((resource) => resource.is_public), []];
      if (!sql.includes("EXISTS")) return [resources, []];
      return [params[1] === 43 ? resources : resources.filter((resource) => resource.is_public), []];
    }
    throw new Error(`Unexpected resource listing query: ${sql}`);
  };

  try {
    const publicResponse = await fetch(`${baseUrl}/api/classes/7/resources`);
    assert.equal(publicResponse.status, 200);
    assert.deepEqual((await publicResponse.json()).resources.map((item) => item.id), [1]);

    const enrolledResponse = await fetch(`${baseUrl}/api/classes/7/resources`, { headers: authHeaders(43) });
    assert.equal(enrolledResponse.status, 200);
    assert.deepEqual((await enrolledResponse.json()).resources.map((item) => item.id), [1, 2]);

    const otherStudentResponse = await fetch(`${baseUrl}/api/classes/7/resources`, { headers: authHeaders(44) });
    assert.equal(otherStudentResponse.status, 200);
    assert.deepEqual((await otherStudentResponse.json()).resources.map((item) => item.id), [1]);

    const adminResponse = await fetch(`${baseUrl}/api/classes/7/resources`, { headers: authHeaders(42) });
    assert.equal(adminResponse.status, 200);
    assert.deepEqual((await adminResponse.json()).resources.map((item) => item.id), [1, 2]);
  } finally {
    pool.execute = originalExecute;
  }
});

test("livestream listings expose private sessions only to enrolled users and admins", async () => {
  const originalExecute = pool.execute;
  const streams = [
    { id: 1, title: "Public stream", is_public: 1 },
    { id: 2, title: "Enrolled stream", is_public: 0 },
  ];
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[users[Number(params[0])]], []];
    }
    if (sql.includes("FROM class_livestreams") && sql.includes("ORDER BY scheduled_start_at ASC")) {
      if (sql.includes("class_enrollments.user_id = ?")) {
        assert.deepEqual(params, [7, 43]);
        return [streams, []];
      }
      assert.match(sql, /AND is_public = TRUE/);
      assert.deepEqual(params, [7]);
      return [[streams[0]], []];
    }
    throw new Error(`Unexpected livestream listing query: ${sql}`);
  };

  try {
    const publicResponse = await fetch(`${baseUrl}/api/classes/7/livestreams`);
    assert.equal(publicResponse.status, 200);
    assert.deepEqual((await publicResponse.json()).livestreams.map((stream) => stream.id), [1]);

    const enrolledResponse = await fetch(`${baseUrl}/api/classes/7/livestreams`, { headers: authHeaders(43) });
    assert.equal(enrolledResponse.status, 200);
    assert.deepEqual((await enrolledResponse.json()).livestreams.map((stream) => stream.id), [1, 2]);
  } finally {
    pool.execute = originalExecute;
  }
});

test("private livestream joins require enrollment and the matching class", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[users[Number(params[0])]], []];
    }
    if (sql.includes("SELECT cl.id FROM class_livestreams cl")) {
      assert.match(sql, /cl\.class_id = \?/);
      assert.match(sql, /class_enrollments\.user_id = \?/);
      return [params[2] === 43 && params[1] === 7 ? [{ id: 2 }] : [], []];
    }
    if (sql.includes("FROM livestream_viewers")) return [[], []];
    if (sql.includes("INSERT INTO livestream_viewers")) return [{ insertId: 99 }, []];
    throw new Error(`Unexpected livestream join query: ${sql}`);
  };

  try {
    const enrolledResponse = await fetch(`${baseUrl}/api/classes/7/livestreams/2/join`, {
      method: "POST",
      headers: authHeaders(43),
    });
    assert.equal(enrolledResponse.status, 201);

    const otherClassResponse = await fetch(`${baseUrl}/api/classes/8/livestreams/2/join`, {
      method: "POST",
      headers: authHeaders(43),
    });
    assert.equal(otherClassResponse.status, 404);

    const otherStudentResponse = await fetch(`${baseUrl}/api/classes/7/livestreams/2/join`, {
      method: "POST",
      headers: authHeaders(44),
    });
    assert.equal(otherStudentResponse.status, 404);
  } finally {
    pool.execute = originalExecute;
  }
});

test("managed resource uploads validate admins, file contents, and enrollment-based downloads", async () => {
  const originalExecute = pool.execute;
  let resource = null;
  let nextResourceId = 50;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[users[Number(params[0])]], []];
    }
    if (sql.includes("SELECT id FROM classes WHERE id = ?")) return [[{ id: params[0] }], []];
    if (sql.includes("INSERT INTO class_resources")) {
      resource = {
        id: ++nextResourceId,
        file_key: params[4],
        file_name: params[5],
        is_public: params[7],
        file_url: null,
      };
      uploadedFileKey = resource.file_key;
      return [{ insertId: resource.id }, []];
    }
    if (sql.includes("UPDATE class_resources SET title = ?, description = ?, is_public = ?")) {
      if (!resource || Number(params[3]) !== resource.id) return [{ affectedRows: 0 }, []];
      resource.title = params[0];
      resource.description = params[1];
      resource.is_public = params[2];
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("SELECT file_key FROM class_resources WHERE id = ? AND class_id = ?")) {
      return [[resource && Number(params[0]) === resource.id ? { file_key: resource.file_key } : null], []];
    }
    if (sql.includes("SET file_url = NULL, file_key = ?, file_name = ?, file_type = ?, file_size_mb = ?")) {
      if (!resource || Number(params[4]) !== resource.id) return [{ affectedRows: 0 }, []];
      resource.file_key = params[0];
      resource.file_name = params[1];
      resource.file_type = params[2];
      resource.file_size_mb = params[3];
      uploadedFileKey = params[0];
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("SELECT file_url, file_key, file_name, is_public FROM class_resources")) {
      return [[resource && Number(params[0]) === resource.id ? resource : null], []];
    }
    if (sql.includes("SELECT id FROM class_enrollments WHERE class_id = ? AND user_id = ? LIMIT 1")) {
      return [params[1] === 43 ? [{ id: 1 }] : [], []];
    }
    if (sql.includes("UPDATE class_resources SET download_count = download_count + 1")) {
      return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected resource upload/download query: ${sql}`);
  };

  try {
    const file = Buffer.from("%PDF-1.7\nmanaged class notes\n");
    const query = new URLSearchParams({
      title: "Private class notes",
      description: "For enrolled students",
      file_type: "pdf",
      filename: "class-notes.pdf",
      is_public: "false",
    });
    const endpoint = `${baseUrl}/api/classes/7/resources/upload?${query}`;

    const unauthorizedUpload = await fetch(endpoint, {
      method: "PUT",
      headers: { "content-type": "application/pdf" },
      body: file,
    });
    assert.equal(unauthorizedUpload.status, 401);

    const studentUpload = await fetch(endpoint, {
      method: "PUT",
      headers: { ...authHeaders(43), "content-type": "application/pdf" },
      body: file,
    });
    assert.equal(studentUpload.status, 403);

    const invalidUpload = await fetch(endpoint, {
      method: "PUT",
      headers: { ...authHeaders(42), "content-type": "application/pdf" },
      body: Buffer.from("not actually a PDF"),
    });
    assert.equal(invalidUpload.status, 400);

    const uploadResponse = await fetch(endpoint, {
      method: "PUT",
      headers: { ...authHeaders(42), "content-type": "application/pdf" },
      body: file,
    });
    assert.equal(uploadResponse.status, 201);
    assert.equal((await uploadResponse.json()).file_name, "class-notes.pdf");
    assert.ok(uploadedFileKey);
    const originalFileKey = uploadedFileKey;

    const updateResponse = await fetch(`${baseUrl}/api/classes/7/resources/${resource.id}`, {
      method: "PATCH",
      headers: { ...authHeaders(42), "content-type": "application/json" },
      body: JSON.stringify({ title: "Updated class notes", description: "Updated description", is_public: false }),
    });
    assert.equal(updateResponse.status, 200);
    assert.equal(resource.title, "Updated class notes");
    assert.equal(resource.is_public, false);

    const replacedFile = Buffer.from("%PDF-1.7\nreplacement class notes\n");
    const replaceUrl = `${baseUrl}/api/classes/7/resources/${resource.id}/file?filename=updated-notes.pdf`;
    const deniedReplaceResponse = await fetch(replaceUrl, {
      method: "PUT",
      headers: { ...authHeaders(43), "content-type": "application/pdf" },
      body: replacedFile,
    });
    assert.equal(deniedReplaceResponse.status, 403);

    const invalidReplaceResponse = await fetch(replaceUrl, {
      method: "PUT",
      headers: { ...authHeaders(42), "content-type": "application/pdf" },
      body: Buffer.from("not actually a PDF"),
    });
    assert.equal(invalidReplaceResponse.status, 400);
    assert.equal(resource.file_key, originalFileKey);

    const replaceResponse = await fetch(replaceUrl, {
      method: "PUT",
      headers: { ...authHeaders(42), "content-type": "application/pdf" },
      body: replacedFile,
    });
    assert.equal(replaceResponse.status, 200);
    assert.equal(resource.file_name, "updated-notes.pdf");
    const replacementKey = uploadedFileKey;
    await assert.rejects(access(path.join(config.classResourceStorageDir, originalFileKey)));

    const blockedDownload = await fetch(`${baseUrl}/api/classes/7/resources/${resource.id}/download`, {
      method: "POST",
      headers: authHeaders(44),
    });
    assert.equal(blockedDownload.status, 403);

    const studentDownload = await fetch(`${baseUrl}/api/classes/7/resources/${resource.id}/download`, {
      method: "POST",
      headers: authHeaders(43),
    });
    assert.equal(studentDownload.status, 200);
    assert.match(studentDownload.headers.get("content-disposition") ?? "", /updated-notes\.pdf/);
    assert.deepEqual(Buffer.from(await studentDownload.arrayBuffer()), replacedFile);

    const adminDownload = await fetch(`${baseUrl}/api/classes/7/resources/${resource.id}/download`, {
      method: "POST",
      headers: authHeaders(42),
    });
    assert.equal(adminDownload.status, 200);
    assert.deepEqual(Buffer.from(await adminDownload.arrayBuffer()), replacedFile);

    await unlink(path.join(config.classResourceStorageDir, replacementKey));
    const missingFileDownload = await fetch(`${baseUrl}/api/classes/7/resources/${resource.id}/download`, {
      method: "POST",
      headers: authHeaders(43),
    });
    assert.equal(missingFileDownload.status, 404);
  } finally {
    pool.execute = originalExecute;
    if (uploadedFileKey) {
      await unlink(path.join(config.classResourceStorageDir, uploadedFileKey)).catch(() => {});
      uploadedFileKey = null;
    }
  }
});
