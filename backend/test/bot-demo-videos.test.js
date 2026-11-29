import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { pool } = await import("../src/db.js");

let server;
let baseUrl;
const admin = {
  id: 42,
  name: "Video admin",
  email: "video-admin@example.com",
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
  await pool.end();
});

test("admins can add, edit, list, and remove validated in-page bot videos", async () => {
  const originalExecute = pool.execute;
  const videos = [];
  let nextVideoId = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) return [[admin], []];
    if (sql === "SELECT id FROM bot_products WHERE id = ?") return [[{ id: Number(params[0]) }], []];
    if (sql.includes("SELECT COALESCE(MAX(position), 0) + 1 AS next_position")) {
      return [[{ next_position: videos.length + 1 }], []];
    }
    if (sql.includes("INSERT INTO bot_demo_videos")) {
      const video = {
        id: ++nextVideoId,
        bot_id: Number(params[0]),
        title: params[1],
        description: params[2],
        video_url: params[3],
        position: params[4],
      };
      videos.push(video);
      return [{ insertId: video.id }, []];
    }
    if (sql.includes("FROM bot_demo_videos WHERE bot_id = ? ORDER BY position, id")) {
      return [videos.filter((item) => item.bot_id === Number(params[0])), []];
    }
    if (sql.startsWith("UPDATE bot_demo_videos SET ")) {
      const videoId = Number(params.at(-2));
      const botId = Number(params.at(-1));
      const video = videos.find((item) => item.id === videoId && item.bot_id === botId);
      if (!video) return [{ affectedRows: 0 }, []];
      sql.match(/SET (.+) WHERE/)?.[1].split(", ").forEach((assignment, index) => {
        const field = assignment.split(" = ")[0];
        video[field] = params[index];
      });
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith("DELETE FROM bot_demo_videos")) {
      const index = videos.findIndex((item) => item.id === Number(params[0]) && item.bot_id === Number(params[1]));
      if (index < 0) return [{ affectedRows: 0 }, []];
      videos.splice(index, 1);
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("FROM bot_demo_videos WHERE id = ? AND bot_id = ?")) {
      const video = videos.find((item) => item.id === Number(params[0]) && item.bot_id === Number(params[1]));
      return [[video ?? null], []];
    }
    if (sql.includes("INSERT INTO admin_audit_log")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected bot demo video query: ${sql}`);
  };

  const collectionUrl = `${baseUrl}/api/admin/bots/7/videos`;
  try {
    const unauthorized = await fetch(collectionUrl);
    assert.equal(unauthorized.status, 401);

    const invalidUrl = await fetch(collectionUrl, {
      method: "POST",
      headers: { ...authHeaders(), "content-type": "application/json" },
      body: JSON.stringify({ title: "Bad embed", video_url: "https://evil.example/embed" }),
    });
    assert.equal(invalidUrl.status, 400);

    const addResponse = await fetch(collectionUrl, {
      method: "POST",
      headers: { ...authHeaders(), "content-type": "application/json" },
      body: JSON.stringify({
        title: "Entry signals",
        description: "How the bot identifies entries.",
        video_url: "https://youtu.be/dQw4w9WgXcQ",
      }),
    });
    assert.equal(addResponse.status, 201);
    const created = (await addResponse.json()).video;
    assert.equal(created.title, "Entry signals");

    const updateResponse = await fetch(`${collectionUrl}/${created.id}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "content-type": "application/json" },
      body: JSON.stringify({ title: "Entry and exit signals" }),
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).video.title, "Entry and exit signals");

    const listResponse = await fetch(collectionUrl, { headers: authHeaders() });
    assert.equal(listResponse.status, 200);
    assert.equal((await listResponse.json()).videos.length, 1);

    const deleteResponse = await fetch(`${collectionUrl}/${created.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    assert.equal(deleteResponse.status, 200, await deleteResponse.text());
    assert.equal(videos.length, 0);
  } finally {
    pool.execute = originalExecute;
  }
});

test("bot storefront responses include the bot's walkthrough video set", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) return [[admin], []];
    if (sql.includes("FROM bot_products b")) {
      return [[{
        id: 7,
        slug: "demo-bot",
        name: "Demo bot",
        package_file_key: null,
        demo_video_file_key: null,
        package_available: 0,
        purchase_available: 0,
        is_subscribed: 0,
      }], []];
    }
    if (sql.includes("FROM bot_demo_videos") && sql.includes("bot_id IN")) {
      assert.deepEqual(params, [7]);
      return [[{
        id: 1,
        bot_id: 7,
        title: "Trade management",
        description: "Review position management.",
        video_url: "https://vimeo.com/123456789",
        position: 1,
      }], []];
    }
    throw new Error(`Unexpected storefront video query: ${sql}`);
  };

  try {
    const response = await fetch(`${baseUrl}/api/bots`, { headers: authHeaders() });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.bots[0].demo_videos[0].title, "Trade management");
    assert.equal(result.bots[0].demo_videos[0].video_url, "https://vimeo.com/123456789");
  } finally {
    pool.execute = originalExecute;
  }
});
