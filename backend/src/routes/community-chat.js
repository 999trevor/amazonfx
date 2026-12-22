import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import {
  CHAT_ROOMS,
  isCommunityChatRealtimeAvailable,
} from "../community-chat.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();
const validRoomIds = new Set(CHAT_ROOMS.map(({ id }) => id));
const MAX_MESSAGE_ID = 18_446_744_073_709_551_615n;

router.use(requireUser);

router.get("/status", (_req, res) => {
  res.json({ realtime_available: isCommunityChatRealtimeAvailable() });
});

router.get("/rooms", (_req, res) => {
  res.json({ rooms: CHAT_ROOMS });
});

router.get("/:roomId/messages", async (req, res, next) => {
  const { roomId } = req.params;
  if (!validRoomIds.has(roomId)) {
    res.status(404).json({ error: "Community chat room not found." });
    return;
  }

  const pagination = parseLimitOffset(req.query, { defaultLimit: 50, maxLimit: 100 });
  if ("error" in pagination) {
    res.status(400).json({ error: pagination.error });
    return;
  }

  const beforeId = req.query.before_id;
  if (beforeId !== undefined) {
    if (
      typeof beforeId !== "string" ||
      !/^[1-9]\d{0,19}$/.test(beforeId) ||
      BigInt(beforeId) > MAX_MESSAGE_ID
    ) {
      res.status(400).json({ error: "before_id must be a valid message ID." });
      return;
    }
  }

  try {
    const conditions = [
      "cm.room_id = ?",
      "cm.moderation_status = 'approved'",
    ];
    const params = [roomId];
    if (beforeId !== undefined) {
      conditions.push("cm.id < ?");
      params.push(beforeId);
    }

    const [rows] = await pool.query(
      `SELECT cm.id, cm.room_id, cm.content, cm.created_at,
              u.public_id AS sender_public_id
       FROM community_chat_messages cm
       JOIN users u ON u.id = cm.sender_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY cm.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pagination.limit + 1, pagination.offset],
    );
    const hasMore = rows.length > pagination.limit;
    const page = hasMore ? rows.slice(0, pagination.limit) : rows;
    const nextBeforeId = hasMore ? page.at(-1)?.id ?? null : null;
    res.json({
      messages: page.reverse(),
      pagination: {
        limit: pagination.limit,
        has_more: hasMore,
        next_before_id: nextBeforeId,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
