import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();
const preferenceSchema = z.object({
  notify_comments: z.boolean().optional(),
  notify_reactions: z.boolean().optional(),
  notify_follows: z.boolean().optional(),
  notify_thread_replies: z.boolean().optional(),
  notify_mentions: z.boolean().optional(),
  notify_solutions: z.boolean().optional(),
  notify_messages: z.boolean().optional(),
  notify_announcements: z.boolean().optional(),
  notify_signals: z.boolean().optional(),
  notify_support: z.boolean().optional(),
  email_digest: z.enum(["realtime", "daily", "weekly", "never"]).optional(),
}).strict();

// ============================================
// NOTIFICATION MANAGEMENT
// ============================================

// GET /api/notifications - Get user notifications
router.get("/", requireUser, async (req, res, next) => {
  try {
    const pagination = parseLimitOffset(req.query, { defaultLimit: 20, maxLimit: 100 });
    const unreadOnly = req.query.unread_only ?? false;
    const userId = req.user.id;
    if ("error" in pagination || !["true", "false", true, false].includes(unreadOnly)) {
      res.status(400).json({ error: "Notification pagination or filter is invalid." });
      return;
    }

    let whereClause = "n.user_id = ?";
    const params = [userId];

    if (unreadOnly === "true" || unreadOnly === true) {
      whereClause += " AND n.is_read = FALSE";
    }

    const [notifications] = await pool.execute(
      `SELECT 
        n.id,
        n.user_id,
        n.actor_id,
        COALESCE(u.public_id, 'AmazonFX Community') as actor_name,
        NULL as actor_avatar,
        n.type,
        n.related_id,
        n.related_type,
        n.title,
        CASE WHEN u.id IS NULL THEN n.message
             ELSE REPLACE(n.message, u.name, u.public_id) END as message,
        n.is_read,
        n.created_at,
        n.read_at
       FROM notifications n
       LEFT JOIN users u ON n.actor_id = u.id
       WHERE ${whereClause}
       ORDER BY n.created_at DESC
       LIMIT ${pagination.limit} OFFSET ${pagination.offset}`,
      params
    );

    const [[countResult]] = await pool.execute(
      `SELECT COUNT(*) as count FROM notifications n WHERE ${whereClause}`,
      params
    );

    res.json({
      notifications,
      total: countResult.count,
      limit: pagination.limit,
      offset: pagination.offset
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/notifications/unread - Get unread notification count
router.get("/unread", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [[result]] = await pool.execute(
      `SELECT COUNT(*) as unread_count FROM notifications 
       WHERE user_id = ? AND is_read = FALSE`,
      [userId]
    );

    res.json({ unread_count: result.unread_count });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/:id/read - Mark notification as read
router.post("/:id/read", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Verify ownership
    const [notifs] = await pool.execute(
      "SELECT user_id FROM notifications WHERE id = ?",
      [id]
    );

    if (notifs.length === 0) {
      return res.status(404).json({ error: "Notification not found" });
    }

    if (notifs[0].user_id !== userId) {
      return res.status(403).json({ error: "Cannot mark other user's notifications" });
    }

    await pool.execute(
      "UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE id = ?",
      [id]
    );

    res.json({ success: true, message: "Notification marked as read" });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/read-all - Mark all notifications as read
router.post("/read-all", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    await pool.execute(
      "UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE user_id = ? AND is_read = FALSE",
      [userId]
    );

    res.json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/notifications/:id - Delete notification
router.delete("/:id", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Verify ownership
    const [notifs] = await pool.execute(
      "SELECT user_id FROM notifications WHERE id = ?",
      [id]
    );

    if (notifs.length === 0) {
      return res.status(404).json({ error: "Notification not found" });
    }

    if (notifs[0].user_id !== userId) {
      return res.status(403).json({ error: "Cannot delete other user's notifications" });
    }

    await pool.execute(
      "DELETE FROM notifications WHERE id = ?",
      [id]
    );

    res.json({ success: true, message: "Notification deleted" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// PREFERENCES
// ============================================

// GET /api/notifications/preferences - Get user preferences
router.get("/preferences", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    let [prefs] = await pool.execute(
      "SELECT * FROM user_notification_preferences WHERE user_id = ?",
      [userId]
    );

    if (prefs.length === 0) {
      // Create default preferences
      await pool.execute(
        `INSERT INTO user_notification_preferences (user_id) VALUES (?)`,
        [userId]
      );
      [prefs] = await pool.execute(
        "SELECT * FROM user_notification_preferences WHERE user_id = ?",
        [userId]
      );
    }

    res.json({ preferences: prefs[0] });
  } catch (error) {
    next(error);
  }
});

// PUT /api/notifications/preferences - Update user preferences
router.put("/preferences", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const parsed = preferenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Notification preferences are invalid." });
      return;
    }
    const preferences = parsed.data;

    const updates = [];
    const values = [];

    for (const [field, value] of Object.entries(preferences)) {
      if (value !== undefined) {
        updates.push(`${field} = ?`);
        values.push(value);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No preferences to update" });
    }

    values.push(userId);

    // Ensure preferences exist first
    await pool.execute(
      `INSERT IGNORE INTO user_notification_preferences (user_id) VALUES (?)`,
      [userId]
    );

    await pool.execute(
      `UPDATE user_notification_preferences SET ${updates.join(", ")} WHERE user_id = ?`,
      values
    );

    res.json({ success: true, message: "Preferences updated" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// NOTIFICATION STATISTICS
// ============================================

// GET /api/notifications/stats - Get notification statistics
router.get("/stats", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Unread count
    const [[unreadResult]] = await pool.execute(
      "SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = FALSE",
      [userId]
    );

    // Count by type (last 30 days)
    const [typeStats] = await pool.execute(
      `SELECT type, COUNT(*) as count FROM notifications 
       WHERE user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
       GROUP BY type
       ORDER BY count DESC`,
      [userId]
    );

    // Today's notifications
    const [[todayResult]] = await pool.execute(
      `SELECT COUNT(*) as count FROM notifications 
       WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
      [userId]
    );

    res.json({
      unread_count: unreadResult.count,
      today_count: todayResult.count,
      by_type: typeStats
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// NOTIFICATION HISTORY
// ============================================

// GET /api/notifications/history - Get notification history by type
router.get("/history/:type", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { type } = req.params;
    const pagination = parseLimitOffset(req.query, { defaultLimit: 10, maxLimit: 100 });
    if ("error" in pagination) {
      res.status(400).json({ error: pagination.error });
      return;
    }

    const [notifications] = await pool.execute(
      `SELECT 
        n.id,
        n.actor_id,
        COALESCE(u.public_id, 'AmazonFX Community') as actor_name,
        NULL as actor_avatar,
        n.type,
        n.related_id,
        n.related_type,
        n.title,
        CASE WHEN u.id IS NULL THEN n.message
             ELSE REPLACE(n.message, u.name, u.public_id) END as message,
        n.is_read,
        n.created_at
       FROM notifications n
       LEFT JOIN users u ON n.actor_id = u.id
       WHERE n.user_id = ? AND n.type = ?
       ORDER BY n.created_at DESC
       LIMIT ${pagination.limit}`,
      [userId, type]
    );

    res.json({ notifications });
  } catch (error) {
    next(error);
  }
});

export default router;
