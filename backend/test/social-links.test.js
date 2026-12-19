import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";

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

test("social links are public when enabled and editable only by admins with platform-safe URLs", async () => {
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  const allLinks = [
    { platform: "telegram", url: "https://t.me/+community", enabled: 1 },
    { platform: "tiktok", url: "https://www.tiktok.com/@amazonbernice0?_r=1", enabled: 1 },
    { platform: "whatsapp", url: "https://wa.me/254783030414", enabled: 0 },
  ];
  const writes = [];
  let userRole = "admin";
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Social admin",
        email: "social-admin@example.com",
        role: userRole,
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM social_links")) {
      return [sql.includes("WHERE is_enabled = TRUE")
        ? allLinks.filter((link) => Boolean(link.enabled))
        : allLinks, []];
    }
    if (sql.includes("INSERT INTO admin_audit_log")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected social-links test query: ${sql}`);
  };
  pool.getConnection = async () => ({
    beginTransaction: async () => {},
    execute: async (query, params) => {
      writes.push({ query: String(query), params });
      return [{ affectedRows: 1 }, []];
    },
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  });

  const token = createAccessToken({ id: 42, token_version: 0 });
  const authHeaders = { authorization: `Bearer ${token}` };
  const validLinks = [
    { platform: "telegram", url: "https://t.me/+community", enabled: true },
    { platform: "tiktok", url: "https://www.tiktok.com/@amazonbernice0?_r=1", enabled: true },
    { platform: "whatsapp", url: "https://wa.me/254783030414", enabled: false },
  ];

  try {
    const publicResponse = await fetch(`${baseUrl}/api/social-links`);
    assert.equal(publicResponse.status, 200);
    const publicResult = await publicResponse.json();
    assert.deepEqual(publicResult.links.map(({ platform }) => platform), ["telegram", "tiktok"]);

    const anonymousAdminResponse = await fetch(`${baseUrl}/api/social-links/manage`);
    assert.equal(anonymousAdminResponse.status, 401);

    userRole = "member";
    const memberResponse = await fetch(`${baseUrl}/api/social-links/manage`, { headers: authHeaders });
    assert.equal(memberResponse.status, 403);

    userRole = "admin";
    const invalidResponse = await fetch(`${baseUrl}/api/social-links/manage`, {
      method: "PUT",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        links: validLinks.map((link) => link.platform === "telegram"
          ? { ...link, url: "https://t.me.attacker.example/+community" }
          : link),
      }),
    });
    assert.equal(invalidResponse.status, 400);
    assert.equal(writes.length, 0);

    const updateResponse = await fetch(`${baseUrl}/api/social-links/manage`, {
      method: "PUT",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({ links: validLinks }),
    });
    assert.equal(updateResponse.status, 200);
    assert.deepEqual((await updateResponse.json()).links, validLinks);
    assert.deepEqual(writes.map(({ params }) => params.slice(0, 3)), validLinks.map(
      ({ platform, url, enabled }) => [platform, url, enabled],
    ));
  } finally {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  }
});
