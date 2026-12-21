import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, unlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";
const packageDirectory = await mkdtemp(path.join(os.tmpdir(), "amazonfx-test-bot-packages-"));
process.env.BOT_PACKAGE_STORAGE_DIR = packageDirectory;

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { pool } = await import("../src/db.js");

let server;
let baseUrl;
const admin = {
  id: 42,
  name: "Package admin",
  email: "package-admin@example.com",
  role: "admin",
  status: "active",
  token_version: 0,
};

function authHeaders() {
  return { authorization: `Bearer ${createAccessToken({ id: admin.id, token_version: 0 })}` };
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
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await rm(packageDirectory, { recursive: true, force: true });
  await pool.end();
});

test("admins can upload packages for free authenticated member downloads", async () => {
  const originalExecute = pool.execute;
  let savedPackageKey;
  let savedFileName;
  let listingPublished = true;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) return [[admin], []];
    if (sql === "SELECT id, package_file_key FROM bot_products WHERE id = ?") {
      return [[{ id: Number(params[0]), package_file_key: null }], []];
    }
    if (sql.includes("UPDATE bot_products SET package_file_key = ?, package_file_name = ?")) {
      [savedPackageKey, savedFileName] = params;
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("FROM bot_products") && sql.includes("WHERE slug = ? AND listing_status = 'published'")) {
      return [listingPublished ? [{
        name: "Android bot",
        package_file_key: savedPackageKey,
        package_file_name: savedFileName,
      }] : [], []];
    }
    if (sql.includes("INSERT INTO admin_audit_log")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected bot package query: ${sql}`);
  };

  const apk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02]);
  try {
    const invalid = await fetch(`${baseUrl}/api/admin/bots/7/package?filename=invalid.apk`, {
      method: "PUT",
      headers: { ...authHeaders(), "content-type": "application/octet-stream" },
      body: Buffer.from([0x00, 0x01, 0x02, 0x03]),
    });
    assert.equal(invalid.status, 400);

    const response = await fetch(`${baseUrl}/api/admin/bots/7/package?filename=android-bot.apk`, {
      method: "PUT",
      headers: { ...authHeaders(), "content-type": "application/octet-stream" },
      body: apk,
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).package_file_name, "android-bot.apk");
    assert.match(savedPackageKey, /^[a-f0-9]{48}\.apk$/);
    assert.equal(savedFileName, "android-bot.apk");
    assert.deepEqual(await readFile(path.join(packageDirectory, savedPackageKey)), apk);

    const anonymousDownload = await fetch(`${baseUrl}/api/bots/android-bot/download`);
    assert.equal(anonymousDownload.status, 401);

    const download = await fetch(`${baseUrl}/api/bots/android-bot/download`, { headers: authHeaders() });
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition") ?? "", /android-bot\.apk/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), apk);

    const checkout = await fetch(`${baseUrl}/api/bots/android-bot/checkout`, {
      method: "POST",
      headers: authHeaders(),
    });
    assert.equal(checkout.status, 410);

    listingPublished = false;
    const unpublishedDownload = await fetch(`${baseUrl}/api/bots/android-bot/download`, { headers: authHeaders() });
    assert.equal(unpublishedDownload.status, 404);
  } finally {
    pool.execute = originalExecute;
    if (savedPackageKey) await unlink(path.join(packageDirectory, savedPackageKey));
  }
});

test("completed payment verification returns package details for the direct download action", async () => {
  const originalExecute = pool.execute;
  const reference = `afx-${"a".repeat(32)}`;
  const payment = {
    id: 8,
    user_id: admin.id,
    bot_id: 7,
    provider_reference: reference,
    status: "completed",
    bot_name: "Android bot",
    bot_slug: "android-bot",
    package_file_name: "android-bot.apk",
  };
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) return [[admin], []];
    if (sql.includes("FROM bot_payments bp")) return [[payment], []];
    if (sql.includes("FROM bot_subscriptions")) return [[{ ends_at: "2030-01-01 00:00:00" }], []];
    throw new Error(`Unexpected payment verification query: ${sql}`);
  };

  try {
    const response = await fetch(`${baseUrl}/api/bots/payments/${reference}/verify`, {
      headers: authHeaders(),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.payment.status, "completed");
    assert.equal(result.payment.bot_slug, "android-bot");
    assert.equal(result.payment.package_file_name, "android-bot.apk");
  } finally {
    pool.execute = originalExecute;
  }
});
