import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { parseLimitOffset } from "../utils/pagination.js";
import { createNotification } from "../utils/notifications.js";

const router = Router();
const mentionableContentTypes = new Set(["thread", "reply", "message"]);

function containsMention(content, name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}_])@${escapedName}(?![\\p{L}\\p{N}_])`, "iu").test(content);
}

// ============================================
// MENTIONS
// ============================================

// POST /api/social/mentions - Create mention (internal, called by thread/reply creation)
router.post("/mentions", requireUser, async (req, res, next) => {
  try {
    const { post_type, post_id, mentioned_user_ids } = req.body;

    if (
      !mentionableContentTypes.has(post_type) ||
      typeof post_id !== "string" && typeof post_id !== "number" ||
      !/^\d{1,20}$/.test(String(post_id)) ||
      !Array.isArray(mentioned_user_ids) ||
      mentioned_user_ids.length === 0 ||
      mentioned_user_ids.length > 50
    ) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const recipientIds = mentioned_user_ids.map(String);
    if (recipientIds.some((id) => !/^\d{1,20}$/.test(id) || /^0+$/.test(id))) {
      return res.status(400).json({ error: "Mention recipients must be valid user IDs." });
    }
    const uniqueRecipientIds = [...new Set(recipientIds)];
    if (uniqueRecipientIds.length !== recipientIds.length) {
      return res.status(400).json({ error: "Duplicate mention recipients are not allowed." });
    }
    if (uniqueRecipientIds.includes(String(req.user.id))) {
      return res.status(400).json({ error: "You cannot mention yourself." });
    }

    let content;
    let allowedRecipientId = null;
    if (post_type === "thread") {
      const [[thread]] = await pool.execute(
        "SELECT title, description, created_by FROM discussion_threads WHERE id = ?",
        [post_id],
      );
      if (!thread) return res.status(404).json({ error: "Mentioned content not found." });
      if (String(thread.created_by) !== String(req.user.id)) {
        return res.status(403).json({ error: "You can only mention users in your own content." });
      }
      content = `${thread.title ?? ""}\n${thread.description ?? ""}`;
    } else if (post_type === "reply") {
      const [[reply]] = await pool.execute(
        "SELECT content, user_id FROM discussion_replies WHERE id = ?",
        [post_id],
      );
      if (!reply) return res.status(404).json({ error: "Mentioned content not found." });
      if (String(reply.user_id) !== String(req.user.id)) {
        return res.status(403).json({ error: "You can only mention users in your own content." });
      }
      content = reply.content;
    } else {
      const [[message]] = await pool.execute(
        `SELECT dm.content, dm.sender_id, mc.user_1_id, mc.user_2_id
         FROM direct_messages dm
         JOIN message_conversations mc ON mc.id = dm.conversation_id
         WHERE dm.id = ?`,
        [post_id],
      );
      if (!message) return res.status(404).json({ error: "Mentioned content not found." });
      if (String(message.sender_id) !== String(req.user.id)) {
        return res.status(403).json({ error: "You can only mention users in messages you sent." });
      }
      const user1Id = String(message.user_1_id);
      const user2Id = String(message.user_2_id);
      if (String(req.user.id) !== user1Id && String(req.user.id) !== user2Id) {
        return res.status(403).json({ error: "You are not a participant in the conversation." });
      }
      allowedRecipientId = String(req.user.id) === user1Id ? user2Id : user1Id;
      if (uniqueRecipientIds.some((id) => id !== allowedRecipientId)) {
        return res.status(403).json({ error: "You can only mention the other conversation participant." });
      }
      content = message.content;
    }

    const recipientPlaceholders = uniqueRecipientIds.map(() => "?").join(", ");
    const [recipients] = await pool.execute(
      `SELECT id, public_id FROM users
       WHERE status = 'active' AND id IN (${recipientPlaceholders})`,
      uniqueRecipientIds,
    );
    const recipientById = new Map(recipients.map((recipient) => [String(recipient.id), recipient]));
    if (uniqueRecipientIds.some((id) => !recipientById.has(id))) {
      return res.status(400).json({ error: "Mention recipients must be active users." });
    }
    if (uniqueRecipientIds.some((id) => !containsMention(content, recipientById.get(id).public_id))) {
      return res.status(400).json({ error: "Each recipient must be mentioned in the stored content." });
    }

    const results = [];
    for (const userId of uniqueRecipientIds) {
      try {
        const [insertResult] = await pool.execute(
          `INSERT INTO post_mentions (post_type, post_id, mentioned_user_id, mentioned_by)
           VALUES (?, ?, ?, ?)`,
          [post_type, post_id, userId, req.user.id],
        );
        if (!insertResult.affectedRows) continue;
        await createNotification(
          userId,
          "mention",
          post_id,
          post_type === "thread" ? "thread" : post_type === "message" ? "message" : "reply",
          "You were mentioned",
          `${req.user.public_id} mentioned you in a ${post_type}.`,
          req.user.id,
        );
        results.push(userId);
      } catch (error) {
        if (error.code !== "ER_DUP_ENTRY") throw error;
      }
    }

    res.json({ success: true, mentions_created: results.length });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/mentions - Get user's mentions
router.get("/mentions", requireUser, async (req, res, next) => {
  try {
    const { limit = 20, offset = 0, unread_only = false } = req.query;

    let query = `SELECT pm.*, u.public_id as mentioned_by_name
                FROM post_mentions pm
                JOIN users u ON pm.mentioned_by = u.id
                WHERE pm.mentioned_user_id = ?`;

    if (unread_only === 'true') {
      query += ` AND pm.is_read = FALSE`;
    }

    query += ` ORDER BY pm.created_at DESC LIMIT ? OFFSET ?`;

    const [mentions] = await pool.execute(query, [req.user.id, parseInt(limit), parseInt(offset)]);

    res.json({ mentions });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/mentions/:id/read - Mark mention as read
router.post("/mentions/:id/read", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const [mentions] = await pool.execute(
      "SELECT mentioned_user_id FROM post_mentions WHERE id = ?",
      [id]
    );

    if (mentions.length === 0 || mentions[0].mentioned_user_id !== req.user.id) {
      return res.status(403).json({ error: "Not authorized" });
    }

    await pool.execute(
      "UPDATE post_mentions SET is_read = TRUE WHERE id = ?",
      [id]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/mentions/autocomplete/:query - Search users for mention autocomplete
router.get("/mentions/autocomplete/:query", requireUser, async (req, res, next) => {
  try {
    const { query } = req.params;
    const searchTerm = `${query}%`;

    const [users] = await pool.execute(
      `SELECT id, public_id as name FROM users
       WHERE public_id LIKE ? AND id != ?
       LIMIT 10`,
      [searchTerm, req.user.id]
    );

    res.json({ suggestions: users });
  } catch (error) {
    next(error);
  }
});

// ============================================
// HASHTAGS
// ============================================

// POST /api/social/hashtags - Add hashtags to content
router.post("/hashtags", requireUser, async (req, res, next) => {
  try {
    const { post_type, post_id, hashtags } = req.body;

    if (!['thread', 'reply', 'message'].includes(post_type) || !Array.isArray(hashtags)) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const results = [];
    for (const tag of hashtags) {
      const normalized = tag.toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (normalized.length > 2 && normalized.length <= 100) {
        try {
          await pool.execute(
            `INSERT INTO post_hashtags (post_type, post_id, hashtag)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE id = id`,
            [post_type, post_id, normalized]
          );
          results.push(normalized);
        } catch (err) {
          // Skip duplicates
        }
      }
    }

    res.json({ success: true, hashtags_added: results });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/hashtags/trending - Get trending hashtags
router.get("/hashtags/trending", requireUser, async (req, res, next) => {
  try {
    const { limit = 20 } = req.query;

    const [hashtags] = await pool.execute(
      `SELECT hashtag, usage_count, usage_24h FROM trending_hashtags LIMIT ?`,
      [parseInt(limit)]
    );

    res.json({ trending_hashtags: hashtags });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/hashtags/:tag - Get posts with hashtag
router.get("/hashtags/:tag", requireUser, async (req, res, next) => {
  try {
    const { tag } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const [posts] = await pool.execute(
      `SELECT DISTINCT post_type, post_id FROM post_hashtags
       WHERE hashtag = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [tag.toLowerCase(), parseInt(limit), parseInt(offset)]
    );

    res.json({ posts });
  } catch (error) {
    next(error);
  }
});

// ============================================
// DIRECT MESSAGES
// ============================================

// GET /api/social/member-id - Get the signed-in user's private-chat ID
router.get("/member-id", requireUser, async (req, res, next) => {
  try {
    const [users] = await pool.execute(
      "SELECT public_id FROM users WHERE id = ? AND status = 'active' LIMIT 1",
      [req.user.id],
    );
    if (!users[0]?.public_id) {
      return res.status(404).json({ error: "Member ID is not available." });
    }
    res.json({ public_id: users[0].public_id });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/members/lookup?public_id=FX-... - Exact-ID lookup only
router.get("/members/lookup", requireUser, async (req, res, next) => {
  try {
    const publicId = typeof req.query.public_id === "string"
      ? req.query.public_id.trim().toUpperCase()
      : "";
    if (!/^FX-[A-F0-9]{24}$/.test(publicId)) {
      return res.status(400).json({ error: "Enter a valid member ID." });
    }

    const [members] = await pool.execute(
      "SELECT public_id FROM users WHERE public_id = ? AND role = 'member' AND status = 'active' LIMIT 1",
      [publicId],
    );
    if (!members.length) {
      return res.status(404).json({ error: "No active member was found with that ID." });
    }
    res.json({ member: { public_id: members[0].public_id } });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/conversations - List user's conversations
router.get("/conversations", requireUser, async (req, res, next) => {
  try {
    const pagination = parseLimitOffset(req.query, { defaultLimit: 50, maxLimit: 100 });
    if ("error" in pagination) {
      return res.status(400).json({ error: "Conversation pagination is invalid." });
    }
    const userId = req.user.id;

    const [conversations] = await pool.query(
      `SELECT
         mc.id,
         CASE WHEN mc.user_1_id = ? THEN u2.public_id ELSE u1.public_id END AS other_public_id,
         mc.last_message_at,
         (SELECT dm.content FROM direct_messages dm
          WHERE dm.conversation_id = mc.id
          ORDER BY dm.id DESC LIMIT 1) AS last_message,
         (SELECT COUNT(*) FROM direct_messages dm
          WHERE dm.conversation_id = mc.id
            AND dm.is_read = FALSE AND dm.sender_id <> ?) AS unread_count
       FROM message_conversations mc
       JOIN users u1 ON u1.id = mc.user_1_id
       JOIN users u2 ON u2.id = mc.user_2_id
       WHERE (mc.user_1_id = ? AND mc.user_1_archived = FALSE)
          OR (mc.user_2_id = ? AND mc.user_2_archived = FALSE)
       ORDER BY COALESCE(mc.last_message_at, mc.created_at) DESC
       LIMIT ? OFFSET ?`,
      [userId, userId, userId, userId, pagination.limit, pagination.offset]
    );

    res.json({ conversations });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/conversations - Start new conversation
router.post("/conversations", requireUser, async (req, res, next) => {
  try {
    const publicId = typeof req.body?.public_id === "string"
      ? req.body.public_id.trim().toUpperCase()
      : "";
    if (!/^FX-[A-F0-9]{24}$/.test(publicId)) {
      return res.status(400).json({ error: "Enter a valid member ID." });
    }

    const [otherUser] = await pool.execute(
      "SELECT id, public_id FROM users WHERE public_id = ? AND role = 'member' AND status = 'active' LIMIT 1",
      [publicId]
    );
    if (!otherUser.length) {
      return res.status(404).json({ error: "No active member was found with that ID." });
    }
    if (String(otherUser[0].id) === String(req.user.id)) {
      return res.status(400).json({ error: "You cannot start a conversation with your own ID." });
    }

    const participants = [String(req.user.id), String(otherUser[0].id)]
      .sort((left, right) => BigInt(left) < BigInt(right) ? -1 : 1);

    const [result] = await pool.execute(
      `INSERT INTO message_conversations (user_1_id, user_2_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      participants
    );

    await pool.execute(
      `UPDATE message_conversations
       SET user_1_archived = IF(user_1_id = ?, FALSE, user_1_archived),
           user_2_archived = IF(user_2_id = ?, FALSE, user_2_archived)
       WHERE id = ?`,
      [req.user.id, req.user.id, result.insertId],
    );
    res.json({ conversation_id: result.insertId, other_public_id: otherUser[0].public_id });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/conversations/:id/messages - Get messages in conversation
router.get("/conversations/:id/messages", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!/^\d{1,20}$/.test(id)) {
      return res.status(400).json({ error: "A valid conversation ID is required." });
    }
    const pagination = parseLimitOffset(req.query, { defaultLimit: 100, maxLimit: 200 });
    if ("error" in pagination) {
      return res.status(400).json({ error: "Message pagination is invalid." });
    }

    // Verify user is participant
    const [conversations] = await pool.execute(
      `SELECT user_1_id, user_2_id FROM message_conversations WHERE id = ?`,
      [id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    const { user_1_id, user_2_id } = conversations[0];
    if (String(req.user.id) !== String(user_1_id) && String(req.user.id) !== String(user_2_id)) {
      return res.status(403).json({ error: "Not a participant" });
    }

    const [messages] = await pool.query(
      `SELECT dm.id, dm.content, dm.is_read, dm.created_at,
              (dm.sender_id = ?) AS is_mine, u.public_id AS sender_public_id
       FROM direct_messages dm
       JOIN users u ON dm.sender_id = u.id
       WHERE dm.conversation_id = ?
       ORDER BY dm.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, id, pagination.limit, pagination.offset]
    );

    res.json({ messages: messages.reverse() });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/conversations/:id/messages - Send message
router.post("/conversations/:id/messages", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (typeof content !== "string" || content.trim().length === 0 || content.length > 4000) {
      return res.status(400).json({ error: "Message must contain between 1 and 4000 characters." });
    }

    // Verify user is participant
    const [conversations] = await pool.execute(
      `SELECT user_1_id, user_2_id FROM message_conversations WHERE id = ?`,
      [id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    const { user_1_id, user_2_id } = conversations[0];
    if (String(req.user.id) !== String(user_1_id) && String(req.user.id) !== String(user_2_id)) {
      return res.status(403).json({ error: "Not a participant" });
    }

    const [result] = await pool.execute(
      `INSERT INTO direct_messages (conversation_id, sender_id, content)
       VALUES (?, ?, ?)`,
      [id, req.user.id, content]
    );

    // Update conversation last_message_at
    await pool.execute(
      `UPDATE message_conversations SET last_message_at = NOW() WHERE id = ?`,
      [id]
    );
    const recipientId = Number(user_1_id) === Number(req.user.id) ? user_2_id : user_1_id;
    await createNotification(
      recipientId,
      "message",
      result.insertId,
      "message",
      "New direct message",
      `${req.user.public_id}: ${content.trim().slice(0, 240)}`,
      req.user.id,
    );

    res.json({ success: true, message_id: result.insertId });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/conversations/:id/read - Mark messages as read
router.post("/conversations/:id/read", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!/^\d{1,20}$/.test(id)) {
      return res.status(400).json({ error: "A valid conversation ID is required." });
    }

    const [[conversation]] = await pool.execute(
      "SELECT user_1_id, user_2_id FROM message_conversations WHERE id = ?",
      [id],
    );
    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    const userId = String(req.user.id);
    const user1Id = String(conversation.user_1_id);
    const user2Id = String(conversation.user_2_id);
    if (userId !== user1Id && userId !== user2Id) {
      return res.status(403).json({ error: "Not a participant in this conversation." });
    }
    const otherParticipantId = userId === user1Id ? conversation.user_2_id : conversation.user_1_id;

    await pool.execute(
      `UPDATE direct_messages dm
       JOIN message_conversations mc ON mc.id = dm.conversation_id
       SET dm.is_read = TRUE, dm.read_at = NOW()
       WHERE mc.id = ?
         AND (mc.user_1_id = ? OR mc.user_2_id = ?)
         AND dm.sender_id = ?`,
      [id, req.user.id, req.user.id, otherParticipantId],
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/conversations/:id/archive - Archive conversation
router.post("/conversations/:id/archive", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;

    const [conversations] = await pool.execute(
      `SELECT user_1_id, user_2_id FROM message_conversations WHERE id = ?`,
      [id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    const { user_1_id, user_2_id } = conversations[0];

    if (req.user.id === user_1_id) {
      await pool.execute(
        `UPDATE message_conversations SET user_1_archived = TRUE WHERE id = ?`,
        [id]
      );
    } else if (req.user.id === user_2_id) {
      await pool.execute(
        `UPDATE message_conversations SET user_2_archived = TRUE WHERE id = ?`,
        [id]
      );
    } else {
      return res.status(403).json({ error: "Not a participant" });
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// ============================================
// BADGES
// ============================================

// GET /api/social/badges/:userId - Get user's badges
router.get("/badges/:userId", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const [badges] = await pool.execute(
      `SELECT badge_type, badge_name, badge_description, earned_at FROM user_badges
       WHERE user_id = ?
       ORDER BY earned_at DESC`,
      [userId]
    );

    res.json({ badges });
  } catch (error) {
    next(error);
  }
});

// POST /api/social/badges - Award badge (admin only)
router.post("/badges", requireUser, async (req, res, next) => {
  try {
    // Check admin
    const [users] = await pool.execute(
      "SELECT role FROM users WHERE id = ?",
      [req.user.id]
    );

    if (users.length === 0 || users[0].role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { user_id, badge_type, badge_name, badge_description } = req.body;

    const validTypes = ['helpfulness', 'participation', 'knowledge', 'community', 'moderator'];
    if (!validTypes.includes(badge_type)) {
      return res.status(400).json({ error: "Invalid badge_type" });
    }

    const [result] = await pool.execute(
      `INSERT INTO user_badges (user_id, badge_type, badge_name, badge_description)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE earned_at = NOW()`,
      [user_id, badge_type, badge_name, badge_description || null]
    );

    res.json({ success: true, badge_id: result.insertId });
  } catch (error) {
    next(error);
  }
});

// GET /api/social/stats - Get social stats
router.get("/stats", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Unread mentions
    const [[unreadMentions]] = await pool.execute(
      `SELECT COUNT(*) as count FROM post_mentions WHERE mentioned_user_id = ? AND is_read = FALSE`,
      [userId]
    );

    // Active conversations
    const [[activeConvs]] = await pool.execute(
      `SELECT COUNT(*) as count FROM active_conversations WHERE user_1_id = ? OR user_2_id = ?`,
      [userId, userId]
    );

    // Unread messages
    const [[unreadMsgs]] = await pool.execute(
      `SELECT COUNT(*) as count
       FROM direct_messages dm
       JOIN message_conversations mc ON mc.id = dm.conversation_id
       WHERE dm.is_read = FALSE AND dm.sender_id <> ?
         AND (mc.user_1_id = ? OR mc.user_2_id = ?)`,
      [userId, userId, userId]
    );

    // Badges earned
    const [[badgeCount]] = await pool.execute(
      `SELECT COUNT(*) as count FROM user_badges WHERE user_id = ?`,
      [userId]
    );

    res.json({
      unread_mentions: unreadMentions.count,
      active_conversations: activeConvs.count,
      unread_messages: unreadMsgs.count,
      badges_earned: badgeCount.count
    });
  } catch (error) {
    next(error);
  }
});

export default router;
