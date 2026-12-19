import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID ??= "test-google-client-id";

const { app } = await import("../src/app.js");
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

test("admins can use either login pathway while the admin portal rejects members", async () => {
  const originalExecute = pool.execute;
  const originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;
  const passwordHash = await bcrypt.hash("valid-password-123", 4);
  const accounts = [
    {
      id: 42,
      name: "Site Admin",
      email: "trovenopige@gmail.com",
      role: "admin",
      status: "active",
      token_version: 0,
      password_hash: passwordHash,
      totp_secret: null,
      totp_enabled: false,
    },
    {
      id: 43,
      name: "Site Member",
      email: "member@example.com",
      role: "member",
      status: "active",
      token_version: 0,
      password_hash: passwordHash,
      totp_secret: null,
      totp_enabled: false,
    },
  ];

  pool.execute = async (query, params = []) => {
    if (String(query).includes("FROM users WHERE email = ?")) {
      const account = accounts.find(({ email }) => email === params[0]);
      return [account ? [{ ...account }] : [], []];
    }
    throw new Error(`Unexpected admin-login test query: ${query}`);
  };
  OAuth2Client.prototype.verifyIdToken = async () => ({
    getPayload: () => ({
      sub: "google-admin-account",
      email: "trovenopige@gmail.com",
      email_verified: true,
      name: "Site Admin",
    }),
  });

  try {
    const mainLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "trovenopige@gmail.com", password: "valid-password-123" }),
    });
    assert.equal(mainLogin.status, 200);
    assert.equal((await mainLogin.json()).user.role, "admin");

    const adminPortalLogin = await fetch(`${baseUrl}/api/auth/admin-login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "trovenopige@gmail.com", password: "valid-password-123" }),
    });
    assert.equal(adminPortalLogin.status, 200);
    assert.equal((await adminPortalLogin.json()).user.role, "admin");

    const memberPortalLogin = await fetch(`${baseUrl}/api/auth/admin-login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "member@example.com", password: "valid-password-123" }),
    });
    assert.equal(memberPortalLogin.status, 403);

    const googleLogin = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ credential: "verified-google-admin" }),
    });
    assert.equal(googleLogin.status, 200);
    assert.equal((await googleLogin.json()).user.role, "admin");
  } finally {
    pool.execute = originalExecute;
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  }
});
