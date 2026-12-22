import jwt from "jsonwebtoken";
import { createAdapter } from "@socket.io/redis-adapter";
import { Server } from "socket.io";
import { createClient } from "redis";
import { getActiveSessionUser } from "./auth.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { findActivePostingBan } from "./utils/community-moderation.js";

export const CHAT_ROOMS = [
  { id: "global", label: "Global Chat" },
  { id: "general_discussion", label: "General Discussion" },
  { id: "market_analysis", label: "Market Analysis" },
  { id: "trading_strategies", label: "Trading Strategies" },
  { id: "news_and_events", label: "News & Events" },
  { id: "tools_and_resources", label: "Tools & Resources" },
];

const roomsById = new Map(CHAT_ROOMS.map((room) => [room.id, room]));
const chatChannel = (roomId) => `community-chat:${roomId}`;
const presenceChannel = "community-chat:presence";
const MESSAGE_WINDOW_MS = 10_000;
const MAX_MESSAGES_PER_WINDOW = 6;
const SESSION_REVALIDATION_INTERVAL_MS = 60_000;

let ioServer = null;
let redisClients = [];

function getSessionToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.length <= 4096) return authToken;

  const cookieHeader = socket.handshake.headers.cookie;
  if (typeof cookieHeader !== "string") return null;
  const sessionCookie = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith("afx_session="));
  if (!sessionCookie) return null;
  try {
    return decodeURIComponent(sessionCookie.slice("afx_session=".length));
  } catch {
    return null;
  }
}

async function getSocketUser(token) {
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) return null;
  try {
    const user = await getActiveSessionUser(token);
    if (!user) return null;
    return { id: user.id, public_id: user.public_id, role: user.role };
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null;
    throw error;
  }
}

function socketError(message, code) {
  const error = new Error(message);
  error.data = { code };
  return error;
}

function acknowledge(callback, result) {
  if (typeof callback === "function") callback(result);
}

function validateRoomId(roomId) {
  return typeof roomId === "string" && roomsById.has(roomId);
}

function consumeMessageAllowance(socket) {
  const now = Date.now();
  const window = socket.data.messageWindow;
  if (!window || now - window.startedAt >= MESSAGE_WINDOW_MS) {
    socket.data.messageWindow = { startedAt: now, count: 1 };
    return true;
  }
  if (window.count >= MAX_MESSAGES_PER_WINDOW) return false;
  window.count += 1;
  return true;
}

function announceRealtimeStatus() {
  if (!ioServer) return;
  try {
    const available = isCommunityChatRealtimeAvailable();
    ioServer.emit("chat:service_status", { available });
    if (available) void broadcastPresence(ioServer);
  } catch (error) {
    console.error("Could not publish Community chat service status:", error);
  }
}

async function broadcastPresence(io) {
  try {
    const sockets = await io.in(presenceChannel).fetchSockets();
    const memberIds = [...new Set(sockets
      .map((socket) => socket.data.user?.public_id)
      .filter((publicId) => typeof publicId === "string"))].sort();
    io.to(presenceChannel).emit("presence:update", {
      members: memberIds.slice(0, 100),
      online_count: memberIds.length,
    });
  } catch (error) {
    console.error("Community chat presence update failed:", error);
  }
}

export function isCommunityChatRealtimeAvailable() {
  if (!ioServer) return false;
  return redisClients.length === 0 || redisClients.every((client) => client.isReady);
}

export function publishChatMessageRemoval(messageId) {
  if (!isCommunityChatRealtimeAvailable()) return;
  try {
    ioServer.emit("chat:message_removed", { id: String(messageId) });
  } catch (error) {
    console.error("Could not publish the hidden Community chat message:", error);
  }
}

export async function attachCommunityChat(
  httpServer,
  { allowSingleInstance = false, useRedis = Boolean(config.redisUrl) } = {},
) {
  if (ioServer) return ioServer;
  if (config.nodeEnv === "production" && !config.redisUrl && !allowSingleInstance) {
    console.warn("Community real-time chat is disabled: configure REDIS_URL for hosted instances.");
    return null;
  }

  let publisher = null;
  let subscriber = null;
  if (config.redisUrl && useRedis) {
    publisher = createClient({
      url: config.redisUrl,
      socket: {
        reconnectStrategy(retries) {
          if (retries > 5) return new Error("Redis connection retries exhausted.");
          return Math.min(retries * 200, 1000);
        },
      },
    });
    subscriber = publisher.duplicate();
    publisher.on("error", (error) => console.error("Community chat Redis publisher error:", error.message));
    subscriber.on("error", (error) => console.error("Community chat Redis subscriber error:", error.message));
    for (const client of [publisher, subscriber]) {
      client.on("ready", announceRealtimeStatus);
      client.on("reconnecting", announceRealtimeStatus);
      client.on("end", announceRealtimeStatus);
    }
    try {
      await Promise.all([publisher.connect(), subscriber.connect()]);
    } catch (error) {
      await Promise.allSettled([publisher.quit(), subscriber.quit()]);
      throw error;
    }
  }

  const io = new Server(httpServer, {
    path: "/api/community/socket.io",
    serveClient: false,
    maxHttpBufferSize: 16_384,
    allowRequest(request, callback) {
      const origin = request.headers.origin;
      const allowedOrigins = config.frontendOrigin.split(",").map((value) => value.trim());
      callback(null, !origin || allowedOrigins.includes(origin));
    },
    cors: {
      origin: config.frontendOrigin.split(",").map((origin) => origin.trim()),
      credentials: true,
      methods: ["GET", "POST"],
    },
  });
  if (publisher && subscriber) {
    io.adapter(createAdapter(publisher, subscriber));
  }

  io.use(async (socket, next) => {
    try {
      const token = getSessionToken(socket);
      const user = await getSocketUser(token);
      if (!user) {
        next(socketError("An active AmazonFX session is required.", "AUTH_REQUIRED"));
        return;
      }
      socket.data.sessionToken = token;
      socket.data.user = user;
      next();
    } catch (error) {
      next(error);
    }
  });

  io.on("connection", (socket) => {
    void Promise.resolve(socket.join(presenceChannel)).then(() => broadcastPresence(io)).catch((error) => {
      console.error("Community chat presence join failed:", error);
    });
    const sessionTimer = setInterval(() => {
      void getSocketUser(socket.data.sessionToken).then((user) => {
        if (!user) {
          socket.emit("chat:session_expired");
          socket.disconnect(true);
          return;
        }
        socket.data.user = user;
      }).catch((error) => {
        console.error("Community chat session revalidation failed:", error);
        socket.emit("chat:session_expired");
        socket.disconnect(true);
      });
    }, SESSION_REVALIDATION_INTERVAL_MS);
    sessionTimer.unref();
    socket.on("disconnect", () => {
      clearInterval(sessionTimer);
      void broadcastPresence(io);
    });

    socket.on("chat:join", async (payload, callback) => {
      try {
        if (!validateRoomId(payload?.roomId)) {
          acknowledge(callback, { ok: false, error: "Choose a valid Community room." });
          return;
        }
        const user = await getSocketUser(socket.data.sessionToken);
        if (!user) {
          acknowledge(callback, { ok: false, code: "SESSION_INVALID", error: "Your session has expired." });
          socket.disconnect(true);
          return;
        }
        if (socket.data.chatRoom) socket.leave(chatChannel(socket.data.chatRoom));
        socket.data.user = user;
        socket.data.chatRoom = payload.roomId;
        await socket.join(chatChannel(payload.roomId));
        acknowledge(callback, { ok: true, roomId: payload.roomId });
      } catch (error) {
        console.error("Community chat room join failed:", error);
        acknowledge(callback, { ok: false, error: "Could not join this room." });
      }
    });

    socket.on("chat:send", async (payload, callback) => {
      try {
        if (!isCommunityChatRealtimeAvailable()) {
          acknowledge(callback, {
            ok: false,
            code: "CHAT_UNAVAILABLE",
            error: "Live chat is temporarily unavailable.",
          });
          return;
        }
        const roomId = payload?.roomId;
        const content = typeof payload?.content === "string" ? payload.content.trim() : "";
        if (!validateRoomId(roomId) || roomId !== socket.data.chatRoom) {
          acknowledge(callback, { ok: false, error: "Join this Community room before sending a message." });
          return;
        }
        if (!content || content.length > 2000) {
          acknowledge(callback, { ok: false, error: "Messages must contain 1 to 2000 characters." });
          return;
        }
        if (!consumeMessageAllowance(socket)) {
          acknowledge(callback, { ok: false, error: "You’re sending messages too quickly. Try again shortly." });
          return;
        }

        const user = await getSocketUser(socket.data.sessionToken);
        if (!user) {
          acknowledge(callback, { ok: false, code: "SESSION_INVALID", error: "Your session has expired." });
          socket.disconnect(true);
          return;
        }
        if (await findActivePostingBan(user.id)) {
          acknowledge(callback, { ok: false, code: "POSTING_BANNED", error: "You are currently banned from posting." });
          return;
        }

        const [result] = await pool.execute(
          `INSERT INTO community_chat_messages (room_id, sender_id, content)
           VALUES (?, ?, ?)`,
          [roomId, user.id, content],
        );
        const [[message]] = await pool.execute(
          `SELECT cm.id, cm.room_id, cm.content, cm.created_at,
                  u.public_id AS sender_public_id
           FROM community_chat_messages cm
           JOIN users u ON u.id = cm.sender_id
           WHERE cm.id = ? AND cm.moderation_status = 'approved'`,
          [result.insertId],
        );
        if (!message) {
          acknowledge(callback, { ok: false, error: "The message could not be loaded after sending." });
          return;
        }

        io.to(chatChannel(roomId)).emit("chat:message", message);
        acknowledge(callback, { ok: true, message });
      } catch (error) {
        console.error("Community chat message send failed:", error);
        acknowledge(callback, { ok: false, error: "Could not send this message." });
      }
    });
  });

  ioServer = io;
  redisClients = [publisher, subscriber].filter(Boolean);
  return io;
}

export async function closeCommunityChat() {
  ioServer?.disconnectSockets(true);
  ioServer = null;
  const clients = redisClients;
  redisClients = [];
  await Promise.all(clients.map((client) => client.quit()));
}
