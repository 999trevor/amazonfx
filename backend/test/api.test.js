import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { io as createSocketClient } from "socket.io-client";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";
process.env.FRONTEND_ORIGIN ??= "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID ??= "test-google-client-id";

const { app } = await import("../src/app.js");
const { createAccessToken } = await import("../src/auth.js");
const { config } = await import("../src/config.js");
const { pool } = await import("../src/db.js");
const { attachCommunityChat, closeCommunityChat } = await import("../src/community-chat.js");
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
  await attachCommunityChat(server, { allowSingleInstance: true, useRedis: false });
});

after(async () => {
  await closeCommunityChat();
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await pool.end();
});

test("health endpoint responds without requiring a database", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-security-policy") ?? "", /frame-src 'self' https:\/\/www\.youtube-nocookie\.com https:\/\/player\.vimeo\.com/);
});

test("Community reads require an active session and continue to serve authenticated members", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  const memberId = 42;
  const memberPublicId = "FX-0123456789ABCDEF01234567";
  const token = createAccessToken({ id: memberId, token_version: 0 });
  let accountStatus = "active";
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]),
        public_id: memberPublicId,
        name: "Private Real Name",
        email: "private@example.com",
        role: "member",
        status: accountStatus,
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT COUNT(*) as count FROM discussion_threads dt")) {
      return [[{ count: 0 }], []];
    }
    if (sql.includes("FROM posts p")) return [[], []];
    if (sql.includes("FROM discussion_threads dt")) return [[], []];
    if (sql.includes("FROM users u")) {
      return [[{
        id: memberId,
        name: memberPublicId,
        avatar_url: null,
        post_count: 0,
        comment_count: 0,
        reaction_count: 0,
        follower_count: 0,
        following_count: 0,
        helpful_posts: 0,
        last_active_at: null,
        is_followed: 0,
      }], []];
    }
    throw new Error(`Unexpected authenticated Community query: ${sql}`);
  };
  pool.query = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM posts p")) {
      assert.match(sql, /LIMIT \? OFFSET \?/);
      assert.deepEqual(params, [21, 0]);
      return [[], []];
    }
    if (sql.includes("FROM discussion_threads dt") && sql.includes("activity_score")) {
      assert.match(sql, /LIMIT \?/);
      assert.deepEqual(params, [10]);
      return [[], []];
    }
    if (sql.includes("FROM discussion_threads dt") && sql.includes("GROUP BY dt.id")) {
      assert.match(sql, /LIMIT \? OFFSET \?/);
      assert.deepEqual(params, ["general_discussion", 30, 0]);
      return [[], []];
    }
    if (sql.includes("FROM message_conversations")) return [[], []];
    throw new Error(`Unexpected authenticated Community query: ${sql}`);
  };

  try {
    const protectedPaths = [
      "/api/community/posts",
      "/api/forums",
      "/api/users/42/profile",
      "/api/social/conversations",
    ];
    for (const path of protectedPaths) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 401, `${path} should require authentication`);
    }

    const headers = { authorization: `Bearer ${token}` };
    const feedResponse = await fetch(`${baseUrl}/api/community/posts`, { headers });
    assert.equal(feedResponse.status, 200);
    assert.deepEqual((await feedResponse.json()).posts, []);

    const forumsResponse = await fetch(`${baseUrl}/api/forums`, { headers });
    assert.equal(forumsResponse.status, 200);

    const trendingResponse = await fetch(`${baseUrl}/api/forums/trending`, { headers });
    assert.equal(trendingResponse.status, 200);
    assert.deepEqual((await trendingResponse.json()).threads, []);

    const threadsResponse = await fetch(`${baseUrl}/api/forums/general_discussion/threads?limit=30&offset=0`, { headers });
    assert.equal(threadsResponse.status, 200);
    assert.deepEqual((await threadsResponse.json()).threads, []);

    const profileResponse = await fetch(`${baseUrl}/api/users/42/profile`, { headers });
    assert.equal(profileResponse.status, 200);
    const profile = (await profileResponse.json()).user;
    assert.equal(profile.name, memberPublicId);
    assert.equal("email" in profile, false);

    const messagesResponse = await fetch(`${baseUrl}/api/social/conversations`, { headers });
    assert.equal(messagesResponse.status, 200);
    assert.deepEqual((await messagesResponse.json()).conversations, []);

    accountStatus = "suspended";
    const inactiveResponse = await fetch(`${baseUrl}/api/community/posts`, { headers });
    assert.equal(inactiveResponse.status, 401);
  } finally {
    pool.execute = originalExecute;
    pool.query = originalQuery;
  }
});

test("live Community chat authenticates sockets, persists messages, and exposes only public IDs", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  const originalGetConnection = pool.getConnection;
  const memberId = 84;
  const memberPublicId = "FX-0123456789ABCDEF01234568";
  const token = createAccessToken({ id: memberId, token_version: 0 });
  const messages = [];
  let accountStatus = "active";
  let postingBanned = false;
  let nextMessageId = 1;
  let insertedReportCount = 0;

  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      const id = Number(params[0]);
      const isAdmin = id === 99;
      return [[{
        id,
        public_id: isAdmin ? "FX-ADMIN-ANONYMOUS" : memberPublicId,
        name: isAdmin ? "Private Admin Name" : "Private Chat Name",
        email: isAdmin ? "private-admin@example.com" : "private-chat@example.com",
        role: isAdmin ? "admin" : "member",
        status: accountStatus,
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT role FROM users WHERE id = ?")) {
      return [[{ role: Number(params[0]) === 99 ? "admin" : "member" }], []];
    }
    if (sql.includes("SELECT id, sender_id FROM community_chat_messages")) {
      const id = String(params[0]);
      return [[{ id, sender_id: id === "1" ? memberId : 85 }], []];
    }
    if (sql.includes("SELECT id FROM moderation_reports")) return [[], []];
    if (sql.includes("INSERT INTO moderation_reports")) {
      insertedReportCount += 1;
      return [{ insertId: 500, affectedRows: 1 }, []];
    }
    if (sql.includes("FROM user_post_bans")) {
      return [postingBanned ? [{ id: 1 }] : [], []];
    }
    if (sql.includes("INSERT INTO community_chat_messages")) {
      const [roomId, senderId, content] = params;
      const message = {
        id: nextMessageId++,
        room_id: roomId,
        sender_id: senderId,
        content,
        moderation_status: "approved",
        created_at: new Date().toISOString(),
        sender_public_id: memberPublicId,
      };
      messages.push(message);
      return [{ insertId: message.id, affectedRows: 1 }, []];
    }
    if (sql.includes("FROM community_chat_messages cm") && sql.includes("WHERE cm.id = ?")) {
      const message = messages.find((candidate) => candidate.id === Number(params[0]));
      return [message ? [{
        id: message.id,
        room_id: message.room_id,
        content: message.content,
        created_at: message.created_at,
        sender_public_id: message.sender_public_id,
      }] : [], []];
    }
    throw new Error(`Unexpected Community chat query: ${sql}`);
  };
  pool.getConnection = async () => ({
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (query, params = []) => {
      const sql = String(query);
      if (sql.includes("SELECT id, reportable_type, reportable_id, reason, status")) {
        return [[{
          id: 500,
          reportable_type: "chat_message",
          reportable_id: 2,
          reason: "inappropriate",
          status: "pending",
        }], []];
      }
      if (sql.includes("SELECT id, sender_id AS target_user_id FROM community_chat_messages")) {
        return [[{ id: Number(params[0]), target_user_id: 85 }], []];
      }
      if (sql.includes("UPDATE community_chat_messages SET moderation_status = 'hidden'")) {
        const message = messages.find((candidate) => candidate.id === Number(params[0]));
        if (message) message.moderation_status = "hidden";
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("UPDATE moderation_reports")) return [{ affectedRows: 1 }, []];
      if (sql.includes("INSERT INTO moderation_audit_log")) return [{ affectedRows: 1 }, []];
      throw new Error(`Unexpected Community moderation transaction query: ${sql}`);
    },
  });
  pool.query = async (query, params = []) => {
    const sql = String(query);
    assert.match(sql, /cm\.moderation_status = 'approved'/);
    const roomId = params[0];
    const hasBeforeId = sql.includes("cm.id < ?");
    const beforeId = hasBeforeId ? Number(params[1]) : Number.MAX_SAFE_INTEGER;
    const limitIndex = hasBeforeId ? 2 : 1;
    const limit = Number(params[limitIndex]);
    const offset = Number(params[limitIndex + 1]);
    const rows = messages
      .filter((message) => message.room_id === roomId && message.id < beforeId)
      .filter((message) => message.moderation_status !== "hidden")
      .sort((first, second) => second.id - first.id)
      .slice(offset, offset + limit)
      .map(({ id, room_id, content, created_at, sender_public_id }) => ({
        id,
        room_id,
        content,
        created_at,
        sender_public_id,
      }));
    return [rows, []];
  };

  let socket;
  try {
    const anonymousHistory = await fetch(`${baseUrl}/api/community/chat/global/messages`);
    assert.equal(anonymousHistory.status, 401);
    const authHeaders = { authorization: `Bearer ${token}` };
    const statusResponse = await fetch(`${baseUrl}/api/community/chat/status`, { headers: authHeaders });
    assert.equal(statusResponse.status, 200);
    assert.deepEqual(await statusResponse.json(), { realtime_available: true });

    const roomsResponse = await fetch(`${baseUrl}/api/community/chat/rooms`, { headers: authHeaders });
    assert.equal(roomsResponse.status, 200);
    assert.equal((await roomsResponse.json()).rooms.length, 6);

    const invalidCursorResponse = await fetch(
      `${baseUrl}/api/community/chat/global/messages?before_id=0`,
      { headers: authHeaders },
    );
    assert.equal(invalidCursorResponse.status, 400);

    const anonymousSocket = createSocketClient(baseUrl, {
      path: "/api/community/socket.io",
      transports: ["websocket"],
      reconnection: false,
    });
    const connectionError = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Unauthenticated socket did not reject in time.")), 3000);
      anonymousSocket.once("connect_error", (error) => {
        clearTimeout(timeout);
        resolve(error);
      });
    });
    assert.equal(connectionError.data?.code, "AUTH_REQUIRED");
    anonymousSocket.close();

    socket = createSocketClient(baseUrl, {
      path: "/api/community/socket.io",
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    const presencePromise = new Promise((resolve) => socket.once("presence:update", resolve));
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    const presence = await presencePromise;
    assert.deepEqual(presence, { members: [memberPublicId], online_count: 1 });

    const join = await new Promise((resolve) => {
      socket.emit("chat:join", { roomId: "global" }, resolve);
    });
    assert.equal(join.ok, true);

    const broadcastPromise = new Promise((resolve) => socket.once("chat:message", resolve));
    const sent = await new Promise((resolve) => {
      socket.emit("chat:send", { roomId: "global", content: "  Anonymous room message  " }, resolve);
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.message.content, "Anonymous room message");
    assert.equal(sent.message.sender_public_id, memberPublicId);
    assert.equal("sender_id" in sent.message, false);
    assert.equal("name" in sent.message, false);
    assert.equal("email" in sent.message, false);
    assert.deepEqual(await broadcastPromise, sent.message);

    const historyResponse = await fetch(`${baseUrl}/api/community/chat/global/messages`, { headers: authHeaders });
    assert.equal(historyResponse.status, 200);
    const history = await historyResponse.json();
    assert.equal(history.messages.length, 1);
    assert.equal(history.messages[0].sender_public_id, memberPublicId);
    messages.push({
      id: 2,
      room_id: "global",
      sender_id: 85,
      content: "Message awaiting moderation.",
      moderation_status: "approved",
      created_at: new Date().toISOString(),
      sender_public_id: "FX-0123456789ABCDEF01234569",
    });
    nextMessageId = 3;

    const ownReportResponse = await fetch(`${baseUrl}/api/moderation/reports`, {
      method: "POST",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        reportable_type: "chat_message",
        reportable_id: 1,
        reason: "inappropriate",
      }),
    });
    assert.equal(ownReportResponse.status, 400);

    const reportResponse = await fetch(`${baseUrl}/api/moderation/reports`, {
      method: "POST",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        reportable_type: "chat_message",
        reportable_id: 2,
        reason: "inappropriate",
        description: "Please review this message.",
      }),
    });
    assert.equal(reportResponse.status, 200);
    assert.equal(insertedReportCount, 1);

    const removalEventPromise = new Promise((resolve) => socket.once("chat:message_removed", resolve));
    const reviewResponse = await fetch(`${baseUrl}/api/moderation/reports/500/review`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${createAccessToken({ id: 99, token_version: 0 })}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ action_taken: "hide" }),
    });
    assert.equal(reviewResponse.status, 200);
    assert.deepEqual(await removalEventPromise, { id: "2" });
    const hiddenHistoryResponse = await fetch(`${baseUrl}/api/community/chat/global/messages`, { headers: authHeaders });
    assert.deepEqual((await hiddenHistoryResponse.json()).messages.map((message) => message.id), [1]);

    postingBanned = true;
    const banned = await new Promise((resolve) => {
      socket.emit("chat:send", { roomId: "global", content: "Blocked message" }, resolve);
    });
    assert.equal(banned.code, "POSTING_BANNED");
    assert.equal(messages.length, 2);

    accountStatus = "suspended";
    const inactive = await new Promise((resolve) => {
      socket.emit("chat:send", { roomId: "global", content: "Inactive message" }, resolve);
    });
    assert.equal(inactive.code, "SESSION_INVALID");
    assert.equal(messages.length, 2);
  } finally {
    socket?.close();
    pool.execute = originalExecute;
    pool.query = originalQuery;
    pool.getConnection = originalGetConnection;
  }
});

test("admin student listings return user and enrollment data", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  const adminToken = createAccessToken({ id: 42, token_version: 0 });
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Test admin",
        email: "admin@example.com",
        role: "admin",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT COUNT(*) as total FROM users WHERE 1=1")) {
      return [[{ total: 1 }], []];
    }
    throw new Error(`Unexpected admin student query: ${sql}`);
  };
  pool.query = async (query, params = []) => {
    const sql = String(query);
    assert.match(sql, /LEFT JOIN \(/);
    assert.doesNotMatch(sql, /GROUP BY u\.id/);
    assert.match(sql, /LIMIT \? OFFSET \?/);
    assert.deepEqual(params, [100, 0]);
    return [[{
      id: 7,
      name: "Test member",
      email: "member@example.com",
      role: "member",
      status: "active",
      created_at: "2026-12-01 00:00:00",
      last_login_at: null,
      enrolled_courses: 2,
      completed_courses: 1,
    }], []];
  };

  try {
    const response = await fetch(`${baseUrl}/api/admin-students?page=1&limit=100`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.students[0].id, 7);
    assert.equal(result.students[0].enrolled_courses, 2);
    assert.equal(result.students[0].completed_courses, 1);
    assert.deepEqual(result.pagination, { page: 1, limit: 100, total: 1, pages: 1 });
  } finally {
    pool.execute = originalExecute;
    pool.query = originalQuery;
  }
});

test("admin-uploaded bot demo videos support authenticated native playback and byte ranges", async () => {
  const originalExecute = pool.execute;
  const videoBytes = Buffer.alloc(12);
  videoBytes.write("ftyp", 4, "ascii");
  let videoKey = null;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        name: "Video admin",
        email: "video-admin@example.com",
        role: "admin",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT id, demo_video_file_key FROM bot_products")) {
      return [[{ id: 1, demo_video_file_key: videoKey }], []];
    }
    if (sql.includes("UPDATE bot_products SET demo_video_file_key = ?, demo_video_file_name = ?")) {
      videoKey = params[0];
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("UPDATE bot_products SET demo_video_file_key = NULL")) {
      videoKey = null;
      return [{ affectedRows: 1 }, []];
    }
    if (sql.includes("INSERT INTO admin_audit_log")) return [{ affectedRows: 1 }, []];
    if (sql.includes("SELECT b.demo_video_file_key")) {
      return [[{ demo_video_file_key: videoKey }], []];
    }
    throw new Error(`Unexpected demo-video test query: ${sql}`);
  };

  await mkdir(config.botDemoVideoStorageDir, { recursive: true });
  const token = createAccessToken({ id: 42, token_version: 0 });
  const authHeaders = { authorization: `Bearer ${token}` };
  try {
    const uploadResponse = await fetch(`${baseUrl}/api/admin/bots/1/demo-video?filename=setup.mp4`, {
      method: "PUT",
      headers: { ...authHeaders, "content-type": "video/mp4" },
      body: videoBytes,
    });
    assert.equal(uploadResponse.status, 200);
    assert.equal((await uploadResponse.json()).demo_video_file_name, "setup.mp4");
    assert.ok(videoKey);

    const playbackResponse = await fetch(`${baseUrl}/api/bots/ema-scalper/demo-video`, {
      headers: { ...authHeaders, range: "bytes=0-3" },
    });
    assert.equal(playbackResponse.status, 206);
    assert.match(playbackResponse.headers.get("content-type") ?? "", /video\/mp4/);
    assert.equal(playbackResponse.headers.get("content-range"), "bytes 0-3/12");
    assert.deepEqual(Buffer.from(await playbackResponse.arrayBuffer()), videoBytes.subarray(0, 4));

    const removeResponse = await fetch(`${baseUrl}/api/admin/bots/1/demo-video`, {
      method: "DELETE",
      headers: authHeaders,
    });
    assert.equal(removeResponse.status, 200);
    assert.equal(videoKey, null);
  } finally {
    pool.execute = originalExecute;
    if (videoKey) await unlink(path.join(config.botDemoVideoStorageDir, videoKey)).catch(() => {});
  }
});

test("readiness requires the complete migrated feature schema", async () => {
  const response = await fetch(`${baseUrl}/api/ready`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ready" });
});

test("public class resources use the migrated resource schema", async () => {
  const response = await fetch(`${baseUrl}/api/classes/1/resources`);
  assert.equal(response.status, 200);
  assert.ok(Array.isArray((await response.json()).resources));
});

test("public class listing includes live classes and public content counts", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query) => {
    const sql = String(query);
    assert.match(sql, /c\.status = 'in_progress'/);
    assert.match(sql, /FROM class_resources cr/);
    assert.match(sql, /FROM class_livestreams cl/);
    return [[{
      id: 8,
      title: "Live market session",
      description: "Live class description",
      starts_at: "2026-11-09 12:00:00",
      duration_minutes: 60,
      status: "in_progress",
      instructor_name: "Test instructor",
      enrolled_count: 2,
      resource_count: 1,
      livestream_count: 1,
    }], []];
  };

  try {
    const response = await fetch(`${baseUrl}/api/classes`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.classes[0].status, "in_progress");
    assert.equal(data.classes[0].resource_count, 1);
    assert.equal(data.classes[0].livestream_count, 1);
  } finally {
    pool.execute = originalExecute;
  }
});

test("enrolled class listing groups instructor data for strict SQL modes", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 42,
        public_id: "FX-0123456789ABCDEF01234567",
        name: "Test student",
        email: "student@example.com",
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM class_enrollments ce")) {
      assert.match(sql, /GROUP BY c\.id,\s*ce\.id,\s*u\.id,\s*u\.name/);
      assert.match(sql, /FROM class_resources cr/);
      assert.match(sql, /FROM class_livestreams cl/);
      assert.deepEqual(params, [42]);
      return [[{
        id: 8,
        title: "Enrolled class",
        status: "scheduled",
        resource_count: 2,
        livestream_count: 1,
      }], []];
    }
    throw new Error(`Unexpected enrolled class query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 42, token_version: 0 });
    const response = await fetch(`${baseUrl}/api/classes/user/enrolled`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.classes[0].resource_count, 2);
    assert.equal(data.classes[0].livestream_count, 1);
  } finally {
    pool.execute = originalExecute;
  }
});

test("class meeting and recording links are limited to enrolled users", async () => {
  const originalExecute = pool.execute;
  let enrolledUserId = null;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM classes c")) {
      assert.match(sql, /GROUP BY c\.id,\s*u\.id,\s*u\.name/);
      assert.doesNotMatch(sql, /c\.\*|meeting_url|zoom_link|instructor_email/);
      return [[{
        id: 1,
        title: "Test class",
        description: "Test class description",
        starts_at: "2026-11-09 12:00:00",
        duration_minutes: 60,
        status: "scheduled",
        instructor_id: null,
        max_capacity: 20,
        difficulty_level: "beginner",
        tags: null,
        instructor_name: "Test instructor",
        enrolled_count: 1,
      }], []];
    }
    if (sql.includes("FROM class_resources")) return [[], []];
    if (sql.includes("FROM users WHERE id")) {
      return [[{
        id: 42,
        name: "Test user",
        email: "test@example.com",
        role: "user",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM class_enrollments")) {
      return [enrolledUserId === params[1] ? [{ id: 1 }] : [], []];
    }
    if (sql.includes("SELECT meeting_url, zoom_link")) {
      return [[{ meeting_url: "https://example.com/meeting", zoom_link: "https://example.com/zoom" }], []];
    }
    if (sql.includes("FROM class_recordings")) {
      return [[{ id: 1, video_url: "https://example.com/recording" }], []];
    }
    if (sql.includes("FROM class_ratings")) {
      return [[{ avg_rating: 5, total_ratings: 1 }], []];
    }
    throw new Error(`Unexpected class detail query: ${sql}`);
  };

  try {
    const publicResponse = await fetch(`${baseUrl}/api/classes/1`);
    assert.equal(publicResponse.status, 200);
    const publicData = await publicResponse.json();
    assert.equal("meeting_url" in publicData.class, false);
    assert.equal("zoom_link" in publicData.class, false);
    assert.deepEqual(publicData.recordings, []);

    const token = createAccessToken({ id: 42, token_version: 0 });
    const unenrolledResponse = await fetch(`${baseUrl}/api/classes/1`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(unenrolledResponse.status, 200);
    const unenrolledData = await unenrolledResponse.json();
    assert.equal("meeting_url" in unenrolledData.class, false);
    assert.deepEqual(unenrolledData.recordings, []);

    enrolledUserId = 42;
    const enrolledResponse = await fetch(`${baseUrl}/api/classes/1`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(enrolledResponse.status, 200);
    const enrolledData = await enrolledResponse.json();
    assert.equal(enrolledData.class.meeting_url, "https://example.com/meeting");
    assert.equal(enrolledData.class.zoom_link, "https://example.com/zoom");
    assert.equal(enrolledData.recordings.length, 1);
  } finally {
    pool.execute = originalExecute;
  }
});

test("public community endpoints hide rejected and unapproved posts while preserving approved legacy content", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  const storedPosts = new Map([
    [1, { id: 1, user_id: 8, content: "Approved post", is_reported: 0, is_approved: 1, moderation_status: "approved" }],
    [2, { id: 2, user_id: 8, content: "Rejected post", is_reported: 0, is_approved: 0, moderation_status: "rejected" }],
    [3, { id: 3, user_id: 8, content: "Pending post", is_reported: 0, is_approved: 0, moderation_status: "pending" }],
    [4, { id: 4, user_id: 8, content: "Legacy approved post", is_reported: 0, is_approved: null, moderation_status: null }],
  ]);
  const isPubliclyVisible = (post) =>
    Boolean(post) &&
    post.is_reported !== 1 &&
    post.is_approved !== 0 &&
    (post.moderation_status === null || post.moderation_status === "approved");

  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("SELECT COUNT(*) as total FROM posts p")) return [[{ total: 4 }], []];
    if (sql.includes("FROM posts p")) {
      assert.match(sql, /COALESCE\(p\.is_reported, FALSE\) = FALSE/);
      assert.match(sql, /COALESCE\(p\.is_approved, TRUE\) = TRUE/);
      assert.match(sql, /COALESCE\(p\.moderation_status, 'approved'\) = 'approved'/);

      if (sql.includes("p.user_id = ?")) {
        if (sql.includes("GROUP BY p.id")) {
          return [[...storedPosts.values()]
            .filter((post) => post.user_id === Number(params[0]) && isPubliclyVisible(post)), []];
        }
        return [isPubliclyVisible(storedPosts.get(Number(params[0])))
          ? [{ ...storedPosts.get(Number(params[0])), user_id: params[0], user_name: "Author" }]
          : [], []];
      }
      if (sql.includes("p.id = ?")) {
        const post = storedPosts.get(Number(params[0]));
        return [isPubliclyVisible(post) ? [{ ...post, user_id: 8, user_name: "Author" }] : [], []];
      }
      return [[...storedPosts.values()]
        .filter(isPubliclyVisible)
        .map((post) => ({ ...post, user_id: 8, user_name: "Author", reaction_count: 0, comment_count: 0 })), []];
    }
    if (sql.includes("FROM post_comments")) return [[{ id: 90, content: "Visible comment" }], []];
    if (sql.includes("FROM user_post_bans")) return [[], []];
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]),
        public_id: "FX-0123456789ABCDEF01234567",
        name: "Private Real Name",
        email: "private@example.com",
        role: Number(params[0]) === 90 ? "admin" : "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("FROM post_moderation_log")) return [[], []];
    if (sql.includes("INSERT INTO post_moderation_log")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected visibility test query: ${sql}`);
  };
  pool.query = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM posts p") && !sql.includes("p.moderation_notes")) {
      assert.match(sql, /COALESCE\(p\.is_reported, FALSE\) = FALSE/);
      assert.match(sql, /COALESCE\(p\.is_approved, TRUE\) = TRUE/);
      assert.match(sql, /COALESCE\(p\.moderation_status, 'approved'\) = 'approved'/);
      assert.match(sql, /LIMIT \? OFFSET \?/);
      assert.deepEqual(params, [21, 0]);
      return [[...storedPosts.values()]
        .filter(isPubliclyVisible)
        .map((post) => ({ ...post, user_id: 8, user_name: "Author", reaction_count: 0, comment_count: 0 })), []];
    }
    if (sql.includes("FROM posts p") && sql.includes("p.moderation_notes")) {
      assert.deepEqual(params, [20, 0]);
      return [[...storedPosts.values()], []];
    }
    throw new Error(`Unexpected visibility test query: ${sql}`);
  };

  try {
    const memberToken = createAccessToken({ id: 91, token_version: 0 });
    const memberHeaders = { authorization: `Bearer ${memberToken}` };
    const feedResponse = await fetch(`${baseUrl}/api/community/posts`, { headers: memberHeaders });
    assert.equal(feedResponse.status, 200);
    const feed = await feedResponse.json();
    assert.deepEqual(feed.posts.map(({ id }) => id), [1, 4]);

    for (const id of [2, 3]) {
      for (const path of [
        `/api/community/posts/${id}`,
        `/api/community/posts/${id}/comments`,
        `/api/users/8/posts?limit=20`,
      ]) {
        const response = await fetch(`${baseUrl}${path}`, { headers: memberHeaders });
        if (path.includes("/users/")) {
          assert.equal(response.status, 200);
          assert.deepEqual((await response.json()).posts.map(({ id }) => id), [1, 4]);
        } else {
          assert.equal(response.status, 404);
        }
      }
    }

    for (const id of [1, 4]) {
      assert.equal((await fetch(`${baseUrl}/api/community/posts/${id}`, { headers: memberHeaders })).status, 200);
      const commentsResponse = await fetch(`${baseUrl}/api/community/posts/${id}/comments`, { headers: memberHeaders });
      assert.equal(commentsResponse.status, 200);
      assert.deepEqual((await commentsResponse.json()).comments, [{ id: 90, content: "Visible comment" }]);
      const profileResponse = await fetch(`${baseUrl}/api/users/8/posts?limit=20`, { headers: memberHeaders });
      assert.equal(profileResponse.status, 200);
      assert.deepEqual((await profileResponse.json()).posts.map(({ id }) => id), [1, 4]);
    }

    const adminToken = createAccessToken({ id: 90, token_version: 0 });
    const adminResponse = await fetch(`${baseUrl}/api/admin/community/posts?status=all`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminResponse.status, 200);
    assert.equal((await adminResponse.json()).posts.length, 4);
  } finally {
    pool.execute = originalExecute;
    pool.query = originalQuery;
  }
});

test("active posting bans block posts and comments while expired or removed bans allow posts", async () => {
  const originalExecute = pool.execute;
  let banState = "active";
  let postInserts = 0;
  let commentInserts = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 91, name: "Member", email: "member@example.com", role: "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("FROM user_post_bans")) {
      assert.match(sql, /expires_at IS NULL OR expires_at > NOW\(\)/);
      return [banState === "active" ? [{ id: 1 }] : [], []];
    }
    if (sql.includes("FROM posts p")) {
      assert.match(sql, /COALESCE\(p\.is_approved, TRUE\) = TRUE/);
      return [[{ id: Number(params[0]), user_id: 92 }], []];
    }
    if (sql.includes("INSERT INTO posts")) {
      postInserts += 1;
      return [{ insertId: 101, affectedRows: 1 }, []];
    }
    if (sql.includes("INSERT INTO post_comments")) {
      commentInserts += 1;
      return [{ insertId: 102, affectedRows: 1 }, []];
    }
    if (sql.includes("FROM posts WHERE id = ?")) return [[{ user_id: 92 }], []];
    if (sql.includes("INSERT INTO notifications")) return [{ insertId: 1, affectedRows: 1 }, []];
    throw new Error(`Unexpected posting-ban test query: ${sql}`);
  };
  const token = createAccessToken({ id: 91, token_version: 0 });
  const postRequest = () => fetch(`${baseUrl}/api/community/posts`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ content: "A test post" }),
  });
  const commentRequest = () => fetch(`${baseUrl}/api/community/posts/1/comments`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ content: "A test comment" }),
  });

  try {
    assert.equal((await postRequest()).status, 403);
    assert.equal((await commentRequest()).status, 403);
    assert.equal(postInserts, 0);
    assert.equal(commentInserts, 0);

    banState = "expired";
    assert.equal((await postRequest()).status, 200);
    assert.equal(postInserts, 1);

    banState = "unbanned";
    assert.equal((await postRequest()).status, 200);
    assert.equal(postInserts, 2);
  } finally {
    pool.execute = originalExecute;
  }
});

test("bookmarks reject hidden posts and do not return previously hidden bookmarks", async () => {
  const originalExecute = pool.execute;
  let visible = false;
  let bookmarkInserts = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 91, name: "Member", email: "member@example.com", role: "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT p.id FROM posts p")) {
      assert.match(sql, /COALESCE\(p\.is_reported, FALSE\) = FALSE/);
      assert.match(sql, /COALESCE\(p\.is_approved, TRUE\) = TRUE/);
      assert.match(sql, /COALESCE\(p\.moderation_status, 'approved'\) = 'approved'/);
      return [visible ? [{ id: Number(params[0]) }] : [], []];
    }
    if (sql.includes("SELECT id FROM post_bookmarks")) return [[], []];
    if (sql.includes("INSERT INTO post_bookmarks")) {
      bookmarkInserts += 1;
      return [{ insertId: 1, affectedRows: 1 }, []];
    }
    if (sql.includes("FROM post_bookmarks b")) {
      assert.match(sql, /COALESCE\(p\.is_reported, FALSE\) = FALSE/);
      return [visible ? [{ id: 1, content: "Visible bookmark" }] : [], []];
    }
    throw new Error(`Unexpected bookmark test query: ${sql}`);
  };
  const token = createAccessToken({ id: 91, token_version: 0 });
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

  try {
    const hiddenResponse = await fetch(`${baseUrl}/api/community/posts/1/bookmark`, {
      method: "POST",
      headers,
    });
    assert.equal(hiddenResponse.status, 404);
    assert.equal(bookmarkInserts, 0);

    visible = true;
    const createResponse = await fetch(`${baseUrl}/api/community/posts/1/bookmark`, {
      method: "POST",
      headers,
    });
    assert.equal(createResponse.status, 200);
    assert.equal(bookmarkInserts, 1);

    visible = false;
    const listResponse = await fetch(`${baseUrl}/api/community/bookmarks`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(listResponse.status, 200);
    assert.deepEqual((await listResponse.json()).posts, []);
  } finally {
    pool.execute = originalExecute;
  }
});

test("forum thread and reply creation reject active bans and allow expired bans", async () => {
  const originalExecute = pool.execute;
  let banActive = true;
  let threadInserts = 0;
  let replyInserts = 0;
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 91, name: "Member", email: "member@example.com", role: "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("FROM user_post_bans")) {
      assert.match(sql, /expires_at IS NULL OR expires_at > NOW\(\)/);
      return [banActive ? [{ id: 1 }] : [], []];
    }
    if (sql.includes("FROM discussion_threads dt") && sql.includes("dt.is_locked")) {
      assert.match(sql, /NOT EXISTS/);
      return [[{ id: 20, title: "Test", created_by: 91, is_locked: 0 }], []];
    }
    if (sql.includes("INSERT INTO discussion_threads")) {
      threadInserts += 1;
      return [{ insertId: 20, affectedRows: 1 }, []];
    }
    if (sql.includes("INSERT INTO thread_subscriptions")) return [{ insertId: 1, affectedRows: 1 }, []];
    if (sql.includes("INSERT INTO discussion_replies")) {
      replyInserts += 1;
      return [{ insertId: 30, affectedRows: 1 }, []];
    }
    if (sql.includes("UPDATE discussion_threads")) return [{ affectedRows: 1 }, []];
    if (sql.includes("FROM thread_subscriptions")) return [[], []];
    throw new Error(`Unexpected forum-ban test query: ${sql}`);
  };
  const token = createAccessToken({ id: 91, token_version: 0 });
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const createThread = () => fetch(`${baseUrl}/api/forums/general_discussion/threads`, {
    method: "POST",
    headers,
    body: JSON.stringify({ title: "Test thread", description: "Test" }),
  });
  const createReply = () => fetch(`${baseUrl}/api/forums/threads/20/replies`, {
    method: "POST",
    headers,
    body: JSON.stringify({ content: "Test reply" }),
  });

  try {
    assert.equal((await createThread()).status, 403);
    assert.equal((await createReply()).status, 403);
    assert.equal(threadInserts, 0);
    assert.equal(replyInserts, 0);

    banActive = false;
    assert.equal((await createThread()).status, 200);
    assert.equal((await createReply()).status, 200);
    assert.equal(threadInserts, 1);
    assert.equal(replyInserts, 1);
  } finally {
    pool.execute = originalExecute;
  }
});

test("moderation review applies hide, delete, and ban actions before resolving reports", async () => {
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  const reports = new Map([
    [1, { id: 1, reportable_type: "post", reportable_id: 50, reason: "spam", status: "pending" }],
    [2, { id: 2, reportable_type: "comment", reportable_id: 60, reason: "spam", status: "pending" }],
    [3, { id: 3, reportable_type: "thread", reportable_id: 70, reason: "spam", status: "pending" }],
  ]);
  const targets = {
    "posts:50": { id: 50, target_user_id: 91, is_reported: false },
    "post_comments:60": { id: 60, target_user_id: 92 },
    "discussion_threads:70": { id: 70, target_user_id: 93 },
  };
  let auditEvents = 0;
  let rollbackCount = 0;
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() { rollbackCount += 1; },
    release() {},
    async execute(query, params = []) {
      const sql = String(query);
      if (sql.includes("FROM moderation_reports WHERE id = ? FOR UPDATE")) {
        return [[reports.get(Number(params[0]))].filter(Boolean), []];
      }
      const targetMatch = sql.match(/FROM (posts|post_comments|discussion_threads) WHERE id = \? FOR UPDATE/);
      if (targetMatch) {
        const key = `${targetMatch[1]}:${params[0]}`;
        return [[targets[key]].filter(Boolean), []];
      }
      if (sql.includes("UPDATE posts SET is_reported = TRUE")) {
        targets[`posts:${params[0]}`].is_reported = true;
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("DELETE FROM post_comments WHERE id = ?")) {
        delete targets[`post_comments:${params[0]}`];
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("INSERT INTO user_post_bans")) {
        targets.postingBan = { userId: params[0], reason: params[2] };
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("UPDATE moderation_reports")) {
        const report = reports.get(Number(params[4]));
        if (params[1] === "hide") assert.equal(targets["posts:50"].is_reported, true);
        if (params[1] === "delete") assert.equal(targets["post_comments:60"], undefined);
        if (params[1] === "ban") assert.ok(targets.postingBan);
        report.status = "resolved";
        report.action_taken = params[1];
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("INSERT INTO moderation_audit_log")) {
        auditEvents += 1;
        return [{ insertId: auditEvents, affectedRows: 1 }, []];
      }
      throw new Error(`Unexpected moderation transaction query: ${sql}`);
    },
  };
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("SELECT role FROM users WHERE id = ?")) return [[{ role: "admin" }], []];
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]), name: "Admin", email: "admin@example.com", role: "admin",
        status: "active", token_version: 0,
      }], []];
    }
    throw new Error(`Unexpected moderation auth query: ${sql}`);
  };
  pool.getConnection = async () => connection;
  const token = createAccessToken({ id: 90, token_version: 0 });
  const review = (id, action_taken) => fetch(`${baseUrl}/api/moderation/reports/${id}/review`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ action_taken }),
  });

  try {
    for (const [id, action] of [[1, "hide"], [2, "delete"], [3, "ban"]]) {
      const response = await review(id, action);
      assert.equal(response.status, 200);
      assert.equal(reports.get(id).status, "resolved");
    }
    assert.equal(targets["posts:50"].is_reported, true);
    assert.equal(targets["post_comments:60"], undefined);
    assert.deepEqual(targets.postingBan, { userId: 93, reason: "spam" });
    assert.equal(auditEvents, 3);

    const invalidReport = await review(999, "hide");
    assert.equal(invalidReport.status, 404);
    assert.equal(rollbackCount, 1);
  } finally {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  }
});

test("moderation-hidden comments and forum content are excluded from public reads", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 91, name: "Member", email: "member@example.com", role: "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT p.id FROM posts p")) return [[{ id: 1 }], []];
    if (sql.includes("FROM post_comments c")) {
      assert.match(sql, /mr\.reportable_type = 'comment'/);
      assert.match(sql, /mr\.action_taken IN \('hide', 'delete'\)/);
      return [[], []];
    }
    if (sql.includes("FROM discussion_threads dt")) {
      assert.match(sql, /mr\.reportable_type = 'thread'/);
      assert.match(sql, /mr\.action_taken IN \('hide', 'delete'\)/);
      return [[], []];
    }
    if (sql.includes("FROM discussion_replies dr")) {
      assert.match(sql, /mr\.reportable_type = 'reply'/);
      assert.match(sql, /mr\.action_taken IN \('hide', 'delete'\)/);
      return [[], []];
    }
    throw new Error(`Unexpected moderation-visibility query: ${sql}`);
  };

  try {
    const token = createAccessToken({ id: 91, token_version: 0 });
    const headers = { authorization: `Bearer ${token}` };
    const commentsResponse = await fetch(`${baseUrl}/api/community/posts/1/comments`, { headers });
    assert.equal(commentsResponse.status, 200);
    assert.deepEqual((await commentsResponse.json()).comments, []);

    const threadResponse = await fetch(`${baseUrl}/api/forums/threads/70`, { headers });
    assert.equal(threadResponse.status, 404);

    const hiddenThreadReply = await fetch(`${baseUrl}/api/forums/threads/70/replies`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ content: "Reply to a hidden thread" }),
    });
    assert.equal(hiddenThreadReply.status, 404);

    const nestedRepliesResponse = await fetch(`${baseUrl}/api/forums/replies/60/nested`, { headers });
    assert.equal(nestedRepliesResponse.status, 200);
    assert.deepEqual((await nestedRepliesResponse.json()).replies, []);
  } finally {
    pool.execute = originalExecute;
  }
});

test("moderation action failures roll back without resolving the report", async () => {
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  const report = { id: 4, reportable_type: "post", reportable_id: 80, reason: "spam", status: "pending" };
  let postHidden = false;
  let rollbackCount = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("SELECT role FROM users WHERE id = ?")) return [[{ role: "admin" }], []];
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]), name: "Admin", email: "admin@example.com", role: "admin",
        status: "active", token_version: 0,
      }], []];
    }
    throw new Error(`Unexpected moderation-failure auth query: ${sql}`);
  };
  pool.getConnection = async () => ({
    async beginTransaction() {},
    async commit() {},
    async rollback() {
      rollbackCount += 1;
      report.status = "pending";
      postHidden = false;
    },
    release() {},
    async execute(query) {
      const sql = String(query);
      if (sql.includes("FROM moderation_reports WHERE id = ? FOR UPDATE")) return [[report], []];
      if (sql.includes("FROM posts WHERE id = ? FOR UPDATE")) {
        return [[{ id: 80, target_user_id: 91 }], []];
      }
      if (sql.includes("UPDATE posts SET is_reported = TRUE")) {
        postHidden = true;
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("UPDATE moderation_reports")) {
        report.status = "resolved";
        return [{ affectedRows: 1 }, []];
      }
      if (sql.includes("INSERT INTO moderation_audit_log")) {
        throw new Error("audit storage unavailable");
      }
      throw new Error(`Unexpected moderation-failure transaction query: ${sql}`);
    },
  });
  const token = createAccessToken({ id: 90, token_version: 0 });

  try {
    const response = await fetch(`${baseUrl}/api/moderation/reports/4/review`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ action_taken: "hide" }),
    });
    assert.equal(response.status, 500);
    assert.equal(rollbackCount, 1);
    assert.equal(report.status, "pending");
    assert.equal(postHidden, false);
  } finally {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  }
});

test("administrators can still inspect moderation-hidden comments and forum content", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]), name: "Admin", email: "admin@example.com", role: "admin",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT p.id FROM posts p")) {
      assert.match(sql, /AND TRUE/);
      return [[{ id: 1 }], []];
    }
    if (sql.includes("FROM post_comments c")) {
      assert.match(sql, /AND \(TRUE\)/);
      return [[{ id: 60, content: "Hidden comment" }], []];
    }
    if (sql.includes("FROM discussion_threads dt")) {
      assert.match(sql, /AND TRUE/);
      return [[{
        id: 70, title: "Hidden thread", description: "", category: "general_discussion",
        created_by: 92, creator_name: "Member", created_at: "2026-11-09",
        view_count: 0, reply_count: 1, last_reply_at: null, is_pinned: 0,
        is_locked: 0, is_subscribed: 0,
      }], []];
    }
    if (sql.includes("INSERT INTO thread_views")) return [{ affectedRows: 1 }, []];
    if (sql.includes("SELECT COUNT(DISTINCT user_id) as unique_views")) return [[{ unique_views: 1 }], []];
    if (sql.includes("FROM discussion_replies dr")) {
      assert.match(sql, /AND TRUE/);
      return [[{ id: 61, content: "Hidden reply" }], []];
    }
    throw new Error(`Unexpected admin visibility query: ${sql}`);
  };
  const token = createAccessToken({ id: 90, token_version: 0 });
  const headers = { authorization: `Bearer ${token}` };

  try {
    const commentsResponse = await fetch(`${baseUrl}/api/community/posts/1/comments`, { headers });
    assert.equal(commentsResponse.status, 200);
    assert.equal((await commentsResponse.json()).comments[0].id, 60);

    const threadResponse = await fetch(`${baseUrl}/api/forums/threads/70`, { headers });
    assert.equal(threadResponse.status, 200);
    const data = await threadResponse.json();
    assert.equal(data.thread.id, 70);
    assert.equal(data.replies[0].id, 61);
  } finally {
    pool.execute = originalExecute;
  }
});

test("social unread-message statistics include only messages in the user's conversations", async () => {
  const originalExecute = pool.execute;
  let unreadQueryParams;
  let unreadQuerySql;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 91, name: "Member", email: "member@example.com", role: "member",
        status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("FROM post_mentions")) return [[{ count: 0 }], []];
    if (sql.includes("FROM active_conversations")) return [[{ count: 1 }], []];
    if (sql.includes("FROM direct_messages dm")) {
      unreadQuerySql = sql;
      unreadQueryParams = params;
      return [[{ count: 2 }], []];
    }
    if (sql.includes("FROM user_badges")) return [[{ count: 0 }], []];
    throw new Error(`Unexpected social-stats test query: ${sql}`);
  };
  const token = createAccessToken({ id: 91, token_version: 0 });

  try {
    const response = await fetch(`${baseUrl}/api/social/stats`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      unread_mentions: 0,
      active_conversations: 1,
      unread_messages: 2,
      badges_earned: 0,
    });
    assert.match(unreadQuerySql, /JOIN message_conversations mc ON mc\.id = dm\.conversation_id/);
    assert.match(unreadQuerySql, /mc\.user_1_id = \? OR mc\.user_2_id = \?/);
    assert.deepEqual(unreadQueryParams, [91, 91, 91]);
    assert.match(unreadQuerySql, /dm\.sender_id <> \?/);
  } finally {
    pool.execute = originalExecute;
  }
});

test("mention creation validates stored authorship, recipients, and actual text before writing", async () => {
  const originalExecute = pool.execute;
  let contentOwnerId = 71;
  let contentText = "Hello @FX-BBBBBBBBBBBBBBBBBBBBBBBB";
  let requestedRecipientStatus = "active";
  let messageParticipants = [71, 72];
  let messageSenderId = 71;
  let mentionInserts = 0;
  let notificationInserts = 0;
  const existingMentions = new Set();
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      const id = Number(params[0]);
      return [[{
        id,
        public_id: id === 71 ? "FX-AAAAAAAAAAAAAAAAAAAAAAAA" : "FX-BBBBBBBBBBBBBBBBBBBBBBBB",
        name: id === 71 ? "Author" : "Target Member",
        email: "test@example.com",
        role: "member", status: "active", token_version: 0,
      }], []];
    }
    if (sql.includes("FROM discussion_threads")) {
      return [[{ title: contentText, description: "", created_by: contentOwnerId }], []];
    }
    if (sql.includes("FROM discussion_replies")) {
      return [[{ content: contentText, user_id: contentOwnerId }], []];
    }
    if (sql.includes("FROM direct_messages dm")) {
      return [[{
        content: contentText, sender_id: messageSenderId,
        user_1_id: messageParticipants[0], user_2_id: messageParticipants[1],
      }], []];
    }
    if (sql.includes("SELECT id, public_id FROM users")) {
      return [params.map((id) => ({
        id: Number(id),
        public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB",
        status: requestedRecipientStatus,
      })).filter(({ status }) => status === "active"), []];
    }
    if (sql.includes("INSERT INTO post_mentions")) {
      const key = params.slice(0, 3).join(":");
      if (existingMentions.has(key)) {
        const error = new Error("duplicate mention");
        error.code = "ER_DUP_ENTRY";
        throw error;
      }
      existingMentions.add(key);
      mentionInserts += 1;
      return [{ insertId: mentionInserts, affectedRows: 1 }, []];
    }
    if (sql.includes("INSERT INTO notifications")) {
      notificationInserts += 1;
      return [{ insertId: notificationInserts, affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected mention test query: ${sql}`);
  };
  const token = createAccessToken({ id: 71, token_version: 0 });
  const mention = (post_type, post_id, recipientId = 72) => fetch(`${baseUrl}/api/social/mentions`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ post_type, post_id, mentioned_user_ids: [recipientId] }),
  });

  try {
    contentOwnerId = 99;
    assert.equal((await mention("thread", 12)).status, 403);
    assert.equal(mentionInserts, 0);
    assert.equal(notificationInserts, 0);

    contentOwnerId = 71;
    contentText = "Hello @Someone Else";
    assert.equal((await mention("reply", 13)).status, 400);
    assert.equal(mentionInserts, 0);
    assert.equal(notificationInserts, 0);

    contentText = "Hello @Target Member";
    requestedRecipientStatus = "suspended";
    assert.equal((await mention("thread", 12)).status, 400);
    assert.equal(mentionInserts, 0);
    assert.equal(notificationInserts, 0);
    requestedRecipientStatus = "active";

    messageParticipants = [71, 72];
    messageSenderId = 99;
    assert.equal((await mention("message", 14)).status, 403);
    assert.equal(mentionInserts, 0);
    assert.equal(notificationInserts, 0);

    messageSenderId = 71;
    contentText = "Hello @FX-BBBBBBBBBBBBBBBBBBBBBBBB";
    assert.equal((await mention("message", 14, 73)).status, 403);
    assert.equal(mentionInserts, 0);
    assert.equal(notificationInserts, 0);

    assert.equal((await mention("thread", 12)).status, 200);
    assert.equal(mentionInserts, 1);
    assert.equal(notificationInserts, 1);
    const duplicateResponse = await mention("thread", 12);
    assert.equal(duplicateResponse.status, 200);
    assert.deepEqual(await duplicateResponse.json(), { success: true, mentions_created: 0 });
    assert.equal(mentionInserts, 1);
    assert.equal(notificationInserts, 1);

    assert.equal((await mention("reply", 13)).status, 200);
    assert.equal((await mention("message", 14)).status, 200);
    assert.equal(mentionInserts, 3);
    assert.equal(notificationInserts, 3);
  } finally {
    pool.execute = originalExecute;
  }
});

test("user analytics and insights require owner or administrator access", async () => {
  const originalExecute = pool.execute;
  const accounts = new Map([
    [51, { id: 51, name: "Owner", email: "owner@example.com", role: "member", status: "active", token_version: 0 }],
    [52, { id: 52, name: "Other", email: "other@example.com", role: "member", status: "active", token_version: 0 }],
    [53, { id: 53, name: "Admin", email: "admin@example.com", role: "admin", status: "active", token_version: 0 }],
  ]);
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      const account = accounts.get(Number(params[0]));
      return [account ? [{ ...account }] : [], []];
    }
    if (sql.includes("FROM user_engagement")) return [[], []];
    if (sql.includes("FROM discussion_threads") || sql.includes("FROM discussion_replies") || sql.includes("FROM user_follows")) {
      return [[{ count: 2 }], []];
    }
    if (sql.includes("FROM user_stats")) return [[], []];
    throw new Error(`Unexpected analytics query: ${sql}`);
  };
  const ownerToken = createAccessToken({ id: 51, token_version: 0 });
  const otherToken = createAccessToken({ id: 52, token_version: 0 });
  const adminToken = createAccessToken({ id: 53, token_version: 0 });

  try {
    for (const path of ["/api/analytics/users/51", "/api/users/51/insights"]) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 401);
    }

    for (const path of ["/api/analytics/users/51", "/api/users/51/insights"]) {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { authorization: `Bearer ${otherToken}` },
      });
      assert.equal(response.status, 403);
    }

    for (const [path, token] of [
      ["/api/analytics/users/51", ownerToken],
      ["/api/users/51/insights", ownerToken],
      ["/api/analytics/users/51", adminToken],
      ["/api/users/51/insights", adminToken],
    ]) {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(response.status, 200);
    }
  } finally {
    pool.execute = originalExecute;
  }
});

test("public active-user analytics expose aggregate counts only", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]),
        public_id: "FX-AAAAAAAAAAAAAAAAAAAAAAAA",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    assert.match(sql, /COUNT\(\*\).*SUM\(threads_created\)/s);
    assert.doesNotMatch(sql, /SELECT \*|u\.name|user_id/i);
    return [[{
      active_users: 3,
      threads_created: 4,
      replies_created: 5,
      messages_sent: 6,
    }], []];
  };

  try {
    const token = createAccessToken({ id: 61, token_version: 0 });
    const response = await fetch(`${baseUrl}/api/analytics/active-users`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      active_users: 3,
      activity: {
        active_users: 3,
        threads_created: 4,
        replies_created: 5,
        messages_sent: 6,
      },
    });
  } finally {
    pool.execute = originalExecute;
  }
});

test("profile post pagination is strictly validated and rate limited", async () => {
  const originalExecute = pool.execute;
  let postQueryCount = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: Number(params[0]),
        public_id: "FX-AAAAAAAAAAAAAAAAAAAAAAAA",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    assert.match(sql, /FROM posts p/);
    postQueryCount += 1;
    return [[], []];
  };
  const token = createAccessToken({ id: 42, token_version: 0 });
  const headers = { authorization: `Bearer ${token}` };

  try {
    for (const query of [
      "limit=0",
      "limit=-1",
      "limit=51",
      "limit=2.5",
      "limit=2abc",
      "limit=9007199254740992",
      "offset=-1",
      "offset=10001",
      "offset=1.5",
      "limit=1&limit=2",
    ]) {
      const response = await fetch(`${baseUrl}/api/users/42/posts?${query}`, { headers });
      assert.equal(response.status, 400, query);
    }
    assert.equal(postQueryCount, 0);

    const validResponse = await fetch(`${baseUrl}/api/users/42/posts`, { headers });
    assert.equal(validResponse.status, 200);
    assert.deepEqual(await validResponse.json(), { posts: [] });
    assert.equal(postQueryCount, 1);

    let rateLimited = false;
    for (let request = 0; request < 70; request += 1) {
      const response = await fetch(`${baseUrl}/api/users/42/posts?limit=20`, {
        headers: { ...headers, "x-forwarded-for": `198.51.100.${request + 1}` },
      });
      if (response.status === 429) {
        rateLimited = true;
        break;
      }
      assert.equal(response.status, 200);
    }
    assert.equal(rateLimited, true);
  } finally {
    pool.execute = originalExecute;
  }
});

test("conversation read receipts require membership and update only the other participant's messages", async () => {
  const originalExecute = pool.execute;
  let updateCount = 0;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      const id = Number(params[0]);
      return [[{
        id,
        name: "Conversation member",
        email: "member@example.com",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM message_conversations WHERE id = ?")) {
      return [[{ user_1_id: 61, user_2_id: 62 }], []];
    }
    if (sql.includes("UPDATE direct_messages dm")) {
      updateCount += 1;
      assert.match(sql, /JOIN message_conversations mc/);
      assert.match(sql, /mc\.id = \?/);
      assert.match(sql, /mc\.user_1_id = \? OR mc\.user_2_id = \?/);
      assert.match(sql, /dm\.sender_id = \?/);
      assert.deepEqual(params, ["7", params[1], params[1], params[1] === 61 ? 62 : 61]);
      return [{ affectedRows: 2 }, []];
    }
    throw new Error(`Unexpected conversation query: ${sql}`);
  };
  const token = createAccessToken({ id: 61, token_version: 0 });

  try {
    const memberResponse = await fetch(`${baseUrl}/api/social/conversations/7/read`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(memberResponse.status, 200);
    assert.equal(updateCount, 1);

    const secondParticipantToken = createAccessToken({ id: 62, token_version: 0 });
    const secondParticipantResponse = await fetch(`${baseUrl}/api/social/conversations/7/read`, {
      method: "POST",
      headers: { authorization: `Bearer ${secondParticipantToken}` },
    });
    assert.equal(secondParticipantResponse.status, 200);
    assert.equal(updateCount, 2);

    pool.execute = async (query, params = []) => {
      if (String(query).includes("FROM users WHERE id = ? LIMIT 1")) {
        return [[{
          id: 63,
          name: "Nonparticipant",
          email: "nonparticipant@example.com",
          role: "member",
          status: "active",
          token_version: 0,
        }], []];
      }
      if (String(query).includes("FROM message_conversations WHERE id = ?")) {
        return [[{ user_1_id: 61, user_2_id: 62 }], []];
      }
      throw new Error(`Nonparticipant must not update receipt: ${query}`);
    };
    const nonparticipantToken = createAccessToken({ id: 63, token_version: 0 });
    const nonparticipantResponse = await fetch(`${baseUrl}/api/social/conversations/7/read`, {
      method: "POST",
      headers: { authorization: `Bearer ${nonparticipantToken}` },
    });
    assert.equal(nonparticipantResponse.status, 403);
    assert.equal(updateCount, 2);
  } finally {
    pool.execute = originalExecute;
  }
});

test("unknown API routes return a JSON 404", async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "API endpoint not found." });
});

test("market data endpoint validates intervals and watchlist symbols", async () => {
  const intervalResponse = await fetch(`${baseUrl}/api/markets?interval=10min`);
  assert.equal(intervalResponse.status, 400);
  assert.match((await intervalResponse.json()).error, /interval must be one of/);

  const symbolResponse = await fetch(`${baseUrl}/api/markets?symbols=invalid`);
  assert.equal(symbolResponse.status, 400);
  assert.match((await symbolResponse.json()).error, /valid symbols/);

  const countResponse = await fetch(`${baseUrl}/api/markets?count=61`);
  assert.equal(countResponse.status, 400);
  assert.match((await countResponse.json()).error, /count must be one of/);
});

test("market search validates short queries before provider access", async () => {
  const response = await fetch(`${baseUrl}/api/markets/search?q=x`);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /between 2 and 30 characters/);
});

test("registration rejects weak passwords before accessing MySQL", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: "test@example.com",
      password: "short",
    }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /at least 8 characters/);
});

test("login accepts an eight-character password for validation", async () => {
  const originalExecute = pool.execute;
  pool.execute = async () => [[], []];
  try {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "unknown-test-user@example.com",
        password: "pass1234",
      }),
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Email or password is incorrect." });
  } finally {
    pool.execute = originalExecute;
  }
});

test("active accounts can log in and inactive accounts cannot", async () => {
  const originalExecute = pool.execute;
  const passwordHash = await bcrypt.hash("valid-password-123", 4);
  const accounts = new Map([
    [42, { id: 42, public_id: "FX-0123456789ABCDEF01234567", name: "Active Member", email: "active@example.com", role: "member", status: "active", token_version: 0, password_hash: passwordHash }],
    [43, { id: 43, public_id: "FX-1123456789ABCDEF01234567", name: "Suspended Member", email: "suspended@example.com", role: "member", status: "suspended", token_version: 0, password_hash: passwordHash }],
    [44, { id: 44, public_id: "FX-2123456789ABCDEF01234567", name: "Deleted Member", email: "deleted@example.com", role: "member", status: "deleted", token_version: 0, password_hash: passwordHash }],
    [45, { id: 45, public_id: "FX-3123456789ABCDEF01234567", name: "Suspended Admin", email: "suspended-admin@example.com", role: "admin", status: "suspended", token_version: 0, password_hash: passwordHash }],
  ]);
  pool.execute = async (query, params = []) => {
    if (String(query).includes("FROM users WHERE email = ?")) {
      const account = [...accounts.values()].find((item) => item.email === params[0]);
      return [account ? [{ ...account }] : [], []];
    }
    throw new Error(`Unexpected authentication query: ${query}`);
  };

  try {
    const activeResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "active@example.com", password: "valid-password-123" }),
    });
    assert.equal(activeResponse.status, 200);
    const activeData = await activeResponse.json();
    assert.equal(activeData.user.id, 42);
    assert.equal(activeData.user.public_id, "FX-0123456789ABCDEF01234567");
    assert.equal("status" in activeData.user, false);
    assert.equal("token_version" in activeData.user, false);

    for (const [path, email] of [
      ["/api/auth/login", "suspended@example.com"],
      ["/api/auth/login", "deleted@example.com"],
      ["/api/auth/login", "suspended-admin@example.com"],
    ]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password: "valid-password-123" }),
      });
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("set-cookie"), null);
    }
  } finally {
    pool.execute = originalExecute;
  }
});

test("Google sign-in provisions a member account from a verified Google identity", async () => {
  const originalExecute = pool.execute;
  const originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;
  let inserted;
  pool.execute = async (query, params = []) => {
    if (String(query).includes("FROM users WHERE email = ?")) return [[], []];
    if (String(query).includes("INSERT INTO users")) {
      inserted = params;
      return [{ insertId: 123 }, []];
    }
    throw new Error(`Unexpected Google sign-in query: ${query}`);
  };
  OAuth2Client.prototype.verifyIdToken = async ({ idToken, audience }) => {
    assert.equal(idToken, "verified-google-credential");
    assert.equal(audience, config.googleClientId);
    return {
      getPayload: () => ({
        sub: "google-account-123",
        email: "New.Member@example.com",
        email_verified: true,
        name: "New Member",
      }),
    };
  };

  try {
    const response = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ credential: "verified-google-credential" }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.user, {
      id: 123,
      public_id: inserted[0],
      name: "New Member",
      email: "new.member@example.com",
      role: "member",
    });
    assert.equal(typeof result.token, "string");
    assert.match(response.headers.get("set-cookie") ?? "", /afx_session=/);
    assert.match(inserted[0], /^FX-[A-F0-9]{24}$/);
    assert.equal(inserted[1], "New Member");
    assert.equal(inserted[2], "new.member@example.com");
    assert.equal(typeof inserted[3], "string");
    assert.ok(inserted[3].length > 0);
  } finally {
    pool.execute = originalExecute;
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  }
});

test("community lookup and conversation creation expose only exact public IDs", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 61,
        public_id: "FX-AAAAAAAAAAAAAAAAAAAAAAAA",
        name: "Private Account Name",
        email: "private@example.com",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("SELECT public_id FROM users WHERE id = ?")) {
      return [[{ public_id: "FX-AAAAAAAAAAAAAAAAAAAAAAAA" }], []];
    }
    if (sql.includes("FROM users WHERE public_id = ?")) {
      assert.equal(params[0], "FX-BBBBBBBBBBBBBBBBBBBBBBBB");
      return [[{ id: 62, public_id: params[0] }], []];
    }
    if (sql.includes("INSERT INTO message_conversations")) {
      assert.deepEqual(params, ["61", "62"]);
      return [{ insertId: 7 }, []];
    }
    if (sql.includes("UPDATE message_conversations")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected community lookup query: ${sql}`);
  };
  const token = createAccessToken({ id: 61, token_version: 0 });

  try {
    const lookupResponse = await fetch(
      `${baseUrl}/api/social/members/lookup?public_id=fx-bbbbbbbbbbbbbbbbbbbbbbbb`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    assert.equal(lookupResponse.status, 200);
    assert.deepEqual(await lookupResponse.json(), {
      member: { public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB" },
    });

    const invalidLookup = await fetch(
      `${baseUrl}/api/social/members/lookup?public_id=62`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    assert.equal(invalidLookup.status, 400);

    const conversationResponse = await fetch(`${baseUrl}/api/social/conversations`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB" }),
    });
    assert.equal(conversationResponse.status, 200);
    assert.deepEqual(await conversationResponse.json(), {
      conversation_id: 7,
      other_public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB",
    });
  } finally {
    pool.execute = originalExecute;
    pool.query = originalQuery;
  }
});

test("community message responses contain member IDs but never account names or email", async () => {
  const originalExecute = pool.execute;
  const originalQuery = pool.query;
  pool.execute = async (query) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: 61,
        public_id: "FX-AAAAAAAAAAAAAAAAAAAAAAAA",
        name: "Private Account Name",
        email: "private@example.com",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM message_conversations WHERE id = ?")) {
      return [[{ user_1_id: 61, user_2_id: 62 }], []];
    }
    throw new Error(`Unexpected private-message query: ${sql}`);
  };
  pool.query = async (query, params = []) => {
    const sql = String(query);
    assert.match(sql, /u\.public_id AS sender_public_id/);
    assert.doesNotMatch(sql, /u\.name|u\.email/);
    assert.deepEqual(params, [61, "7", 100, 0]);
    return [[{
      id: 9,
      content: "Hello",
      is_read: false,
      created_at: "2026-12-22 10:00:00",
      is_mine: 0,
      sender_public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB",
    }], []];
  };
  const token = createAccessToken({ id: 61, token_version: 0 });

  try {
    const response = await fetch(`${baseUrl}/api/social/conversations/7/messages`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.messages[0], {
      id: 9,
      content: "Hello",
      is_read: false,
      created_at: "2026-12-22 10:00:00",
      is_mine: 0,
      sender_public_id: "FX-BBBBBBBBBBBBBBBBBBBBBBBB",
    });
    assert.doesNotMatch(JSON.stringify(body), /Private Account Name|private@example\.com|sender_name/);
  } finally {
    pool.execute = originalExecute;
    pool.query = originalQuery;
  }
});

test("status changes permanently revoke member and administrator sessions", async () => {
  const originalExecute = pool.execute;
  const passwordHash = await bcrypt.hash("valid-password-123", 4);
  const accounts = new Map([
    [42, { id: 42, name: "Member", email: "member@example.com", role: "member", status: "active", token_version: 0, password_hash: passwordHash }],
    [99, { id: 99, name: "Admin to suspend", email: "old-admin@example.com", role: "admin", status: "active", token_version: 0, password_hash: passwordHash }],
    [100, { id: 100, name: "Active Admin", email: "active-admin@example.com", role: "admin", status: "active", token_version: 0, password_hash: passwordHash }],
  ]);

  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      const account = accounts.get(Number(params[0]));
      return [account ? [{ ...account }] : [], []];
    }
    if (sql.includes("FROM users WHERE email = ?")) {
      const account = [...accounts.values()].find((item) => item.email === params[0]);
      return [account ? [{ ...account }] : [], []];
    }
    if (sql.includes("UPDATE users") && sql.includes("token_version = token_version + IF")) {
      const [nextStatus, , ...ids] = params;
      let affectedRows = 0;
      for (const id of ids) {
        const account = accounts.get(Number(id));
        if (!account) continue;
        if (account.status !== nextStatus) account.token_version += 1;
        account.status = nextStatus;
        affectedRows += 1;
      }
      return [{ affectedRows }, []];
    }
    if (sql.includes("INSERT INTO admin_audit_log")) return [{ affectedRows: 1 }, []];
    throw new Error(`Unexpected authentication query: ${sql}`);
  };

  const adminToken = createAccessToken({ id: 100, token_version: 0 });
  const memberToken = createAccessToken({ id: 42, token_version: 0 });
  const changingStatus = async (id, status) => fetch(`${baseUrl}/api/admin-students/${id}/status`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${adminToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ status }),
  });
  const bearerMe = (token) => fetch(`${baseUrl}/api/auth/me`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const cookieMe = (token) => fetch(`${baseUrl}/api/auth/me`, {
    headers: { cookie: `afx_session=${token}` },
  });
  const bulkStatus = (status) => fetch(`${baseUrl}/api/admin/users/bulk-status`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${adminToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ userIds: [42], status }),
  });

  try {
    const activeCheckAuth = await fetch(`${baseUrl}/api/auth/check-auth`, {
      headers: { authorization: `Bearer ${memberToken}` },
    });
    assert.equal(activeCheckAuth.status, 200);
    assert.deepEqual(await activeCheckAuth.json(), { authenticated: true, userId: "42" });

    assert.equal((await changingStatus(42, "suspended")).status, 200);
    assert.equal((await bearerMe(memberToken)).status, 401);
    assert.equal((await cookieMe(memberToken)).status, 401);
    const checkAuthWhileSuspended = await fetch(`${baseUrl}/api/auth/check-auth`, {
      headers: { authorization: `Bearer ${memberToken}` },
    });
    assert.equal(checkAuthWhileSuspended.status, 401);
    assert.deepEqual(await checkAuthWhileSuspended.json(), { authenticated: false });

    assert.equal((await changingStatus(42, "active")).status, 200);
    assert.equal((await bearerMe(memberToken)).status, 401);
    assert.equal((await cookieMe(memberToken)).status, 401);

    const reactivatedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "member@example.com", password: "valid-password-123" }),
    });
    assert.equal(reactivatedLogin.status, 200);
    const reactivatedData = await reactivatedLogin.json();
    assert.equal((await bearerMe(reactivatedData.token)).status, 200);

    assert.equal((await bulkStatus("suspended")).status, 200);
    assert.equal((await bearerMe(reactivatedData.token)).status, 401);

    const oldAdminToken = createAccessToken({ id: 99, token_version: 0 });
    assert.equal((await changingStatus(99, "suspended")).status, 200);
    const protectedAdminResponse = await fetch(`${baseUrl}/api/admin/users/bulk-status`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${oldAdminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ userIds: [42], status: "deleted" }),
    });
    assert.equal(protectedAdminResponse.status, 401);

    const suspendedAdminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "old-admin@example.com", password: "valid-password-123" }),
    });
    assert.equal(suspendedAdminLogin.status, 401);
  } finally {
    pool.execute = originalExecute;
  }
});

test("authentication database errors fail closed", async () => {
  const originalExecute = pool.execute;
  pool.execute = async () => {
    throw new Error("simulated database outage");
  };
  const token = createAccessToken({ id: 42, token_version: 0 });

  try {
    const protectedResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(protectedResponse.status, 500);

    const checkAuthResponse = await fetch(`${baseUrl}/api/auth/check-auth`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(checkAuthResponse.status, 500);
  } finally {
    pool.execute = originalExecute;
  }
});

test("a valid bearer token takes precedence over a stale session cookie", async () => {
  const originalExecute = pool.execute;
  pool.execute = async (query, params = []) => {
    assert.match(String(query), /FROM users WHERE id = \? LIMIT 1/);
    assert.equal(params[0], "42");
    return [[{
      id: 42,
      public_id: "FX-0123456789ABCDEF01234567",
      name: "Active Member",
      email: "active@example.com",
      role: "member",
      status: "active",
      token_version: 0,
    }], []];
  };
  const token = createAccessToken({ id: 42, token_version: 0 });

  try {
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        authorization: `Bearer ${token}`,
        cookie: "afx_session=stale-invalid-token",
      },
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.id, 42);
  } finally {
    pool.execute = originalExecute;
  }
});

test("registration rejects passwords beyond bcrypt's supported byte length", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: "test@example.com",
      password: "a".repeat(73),
    }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /72 UTF-8 bytes/);
});

test("logout clears the HTTP-only session cookie", async () => {
  const response = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST" });
  assert.equal(response.status, 204);
  assert.match(response.headers.get("set-cookie") ?? "", /afx_session=/);
  assert.match(response.headers.get("set-cookie") ?? "", /HttpOnly/i);
});

test("profile endpoints require authentication", async () => {
  const getResponse = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(getResponse.status, 401);

  const updateResponse = await fetch(`${baseUrl}/api/auth/me`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Updated User", email: "updated@example.com" }),
  });
  assert.equal(updateResponse.status, 401);
});

test("member bot storefront loads published listings and their walkthrough videos", async () => {
  const originalExecute = pool.execute;
  const memberId = 56;
  const token = createAccessToken({ id: memberId, token_version: 0 });
  const botId = 713;
  const walkthrough = {
    id: 8,
    bot_id: botId,
    title: "Setup walkthrough",
    description: "Installation steps.",
    video_url: "https://youtu.be/dQw4w9WgXcQ",
    position: 0,
  };

  pool.execute = async (query, params = []) => {
    const sql = String(query);
    if (sql.includes("FROM users WHERE id = ? LIMIT 1")) {
      return [[{
        id: memberId,
        public_id: "FX-0123456789ABCDEF01234570",
        name: "Private Member",
        email: "private-member@example.com",
        role: "member",
        status: "active",
        token_version: 0,
      }], []];
    }
    if (sql.includes("FROM bot_products b")) {
      assert.match(sql, /SELECT b\.id,/);
      return [[{
        id: botId,
        slug: "ema-scalper",
        name: "EMA Scalper",
        description: "Trading bot listing.",
        monthly_price: 0,
        currency: "USD",
        platform_compatibility: "MT5",
        setup_information: "Setup details.",
        specifications: "Specifications pending review.",
        test_type: "not_provided",
        test_period: "Not provided",
        test_methodology: "",
        test_data_source: "Not provided",
        cost_assumptions: "Not provided",
        risk_disclosure: "",
        demo_video_url: null,
        performance_report_url: null,
        package_file_name: null,
        package_file_key: null,
        demo_video_file_key: null,
        package_available: 0,
        purchase_available: 0,
        subscription_ends_at: null,
        is_subscribed: 0,
      }], []];
    }
    if (sql.includes("FROM bot_demo_videos")) {
      assert.deepEqual(params, [botId]);
      return [[walkthrough], []];
    }
    throw new Error(`Unexpected member bot storefront query: ${sql}`);
  };

  try {
    const response = await fetch(`${baseUrl}/api/bots`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.bots.length, 1);
    assert.equal(data.bots[0].slug, "ema-scalper");
    assert.equal(data.bots[0].demo_videos[0].title, "Setup walkthrough");
    assert.equal("id" in data.bots[0], false);
  } finally {
    pool.execute = originalExecute;
  }
});

test("journal and administrator endpoints require authentication", async () => {
  const journalResponse = await fetch(`${baseUrl}/api/journal`);
  assert.equal(journalResponse.status, 401);

  const adminResponse = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(adminResponse.status, 401);

  const signalsResponse = await fetch(`${baseUrl}/api/signals`);
  assert.equal(signalsResponse.status, 401);

  const botsResponse = await fetch(`${baseUrl}/api/bots`);
  assert.equal(botsResponse.status, 401);

  const adminBotsResponse = await fetch(`${baseUrl}/api/admin/bots`);
  assert.equal(adminBotsResponse.status, 401);

  const supportTicketsResponse = await fetch(`${baseUrl}/api/support/tickets`);
  assert.equal(supportTicketsResponse.status, 401);

  const adminSupportTicketsResponse = await fetch(`${baseUrl}/api/admin/support/tickets`);
  assert.equal(adminSupportTicketsResponse.status, 401);

  const adminNotificationOverviewResponse = await fetch(`${baseUrl}/api/admin/notifications/overview`);
  assert.equal(adminNotificationOverviewResponse.status, 401);

  const adminAnnouncementResponse = await fetch(`${baseUrl}/api/admin/notifications/announcements`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Test update", message: "This is a test platform update." }),
  });
  assert.equal(adminAnnouncementResponse.status, 401);

  const botSalesResponse = await fetch(`${baseUrl}/api/admin/bots/sales`);
  assert.equal(botSalesResponse.status, 401);

  const botCheckoutResponse = await fetch(`${baseUrl}/api/bots/ema-scalper/checkout`, { method: "POST" });
  assert.equal(botCheckoutResponse.status, 401);

  const botPaymentVerificationResponse = await fetch(`${baseUrl}/api/bots/payments/afx-00000000000000000000000000000000/verify`);
  assert.equal(botPaymentVerificationResponse.status, 401);

  const botDownloadResponse = await fetch(`${baseUrl}/api/bots/ema-scalper/download`);
  assert.equal(botDownloadResponse.status, 401);

  const botDemoVideoResponse = await fetch(`${baseUrl}/api/bots/ema-scalper/demo-video`);
  assert.equal(botDemoVideoResponse.status, 401);

  const botVideoSetResponse = await fetch(`${baseUrl}/api/admin/bots/1/videos`);
  assert.equal(botVideoSetResponse.status, 401);

  const addBotVideoResponse = await fetch(`${baseUrl}/api/admin/bots/1/videos`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Setup walkthrough",
      description: "How the bot works",
      video_url: "https://youtu.be/dQw4w9WgXcQ",
    }),
  });
  assert.equal(addBotVideoResponse.status, 401);

  const createBotResponse = await fetch(`${baseUrl}/api/admin/bots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(createBotResponse.status, 401);

  const updateBotResponse = await fetch(`${baseUrl}/api/admin/bots/1`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(updateBotResponse.status, 401);

  const uploadBotPackageResponse = await fetch(`${baseUrl}/api/admin/bots/1/package?filename=bot.ex5`, {
    method: "PUT",
    headers: { "content-type": "application/octet-stream" },
    body: new Uint8Array([1, 2, 3]),
  });
  assert.equal(uploadBotPackageResponse.status, 401);

  const uploadBotDemoVideoResponse = await fetch(`${baseUrl}/api/admin/bots/1/demo-video?filename=setup.mp4`, {
    method: "PUT",
    headers: { "content-type": "video/mp4" },
    body: new Uint8Array([0, 0, 0, 0, 102, 116, 121, 112, 0, 0, 0, 0]),
  });
  assert.equal(uploadBotDemoVideoResponse.status, 401);

  const publishSignalResponse = await fetch(`${baseUrl}/api/signals`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(publishSignalResponse.status, 401);

  const updateSignalResponse = await fetch(`${baseUrl}/api/signals/1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "closed" }),
  });
  assert.equal(updateSignalResponse.status, 401);

  const editSignalResponse = await fetch(`${baseUrl}/api/signals/1`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(editSignalResponse.status, 401);

  const checkoutResponse = await fetch(`${baseUrl}/api/payments/courses/1/checkout`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "paystack" }),
  });
  assert.equal(checkoutResponse.status, 401);

  const paymentVerificationResponse = await fetch(
    `${baseUrl}/api/payments/afx-0123456789abcdef0123456789abcdef/verify`,
  );
  assert.equal(paymentVerificationResponse.status, 401);
});

test("payment methods prioritize Paystack and reject unsupported currencies", async () => {
  const kesResponse = await fetch(`${baseUrl}/api/payments/methods?currency=KES`);
  assert.equal(kesResponse.status, 200);
  const { methods } = await kesResponse.json();
  assert.deepEqual(methods.map((method) => method.provider), ["paystack", "mpesa"]);
  assert.equal(methods[0].primary, true);
  assert.equal(methods[1].primary, false);
  assert.equal(
    methods[0].available,
    Boolean(config.paystackSecretKey && config.paystackSupportedCurrencies.includes("KES")),
  );
  if (!config.paystackSupportedCurrencies.includes("KES")) {
    assert.match(methods[0].reason ?? "", /not enabled for KES/);
  }

  const usdResponse = await fetch(`${baseUrl}/api/payments/methods?currency=USD`);
  assert.equal(usdResponse.status, 200);
  const { methods: usdMethods } = await usdResponse.json();
  assert.equal(usdMethods[0].provider, "paystack");
  assert.equal(usdMethods[0].primary, true);
  assert.equal(
    usdMethods[0].available,
    Boolean(config.paystackSecretKey && config.paystackSupportedCurrencies.includes("KES")),
  );
  assert.equal(usdMethods.find((method) => method.provider === "mpesa")?.available, false);

  const fractionalKesResponse = await fetch(`${baseUrl}/api/payments/methods?currency=KES&amount=12.50`);
  assert.equal(fractionalKesResponse.status, 200);
  const { methods: fractionalKesMethods } = await fractionalKesResponse.json();
  assert.equal(fractionalKesMethods.find((method) => method.provider === "mpesa")?.available, false);
  assert.match(fractionalKesMethods.find((method) => method.provider === "mpesa")?.reason ?? "", /whole-number KES/);

  const unsupportedResponse = await fetch(`${baseUrl}/api/payments/methods?currency=EUR`);
  assert.equal(unsupportedResponse.status, 400);
});

test("admin mutation methods are allowed by CORS preflight", async () => {
  for (const method of ["PATCH", "PUT"]) {
    const response = await fetch(`${baseUrl}/api/admin/users/1/role`, {
      method: "OPTIONS",
      headers: {
        origin: "http://localhost:5173",
        "access-control-request-method": method,
        "access-control-request-headers": "content-type",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.match(response.headers.get("access-control-allow-methods") ?? "", new RegExp(method));
  }
});

test("API does not disclose its Express fingerprint", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.headers.get("x-powered-by"), null);
});
