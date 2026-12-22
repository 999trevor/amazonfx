import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { createNotification, createNotificationForUsers } from "../utils/notifications.js";
import { findActivePostingBan } from "../utils/community-moderation.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();
const threadVisibility = (isAdmin) => isAdmin ? "TRUE" : `NOT EXISTS (
  SELECT 1 FROM moderation_reports mr
  WHERE mr.reportable_type = 'thread' AND mr.reportable_id = dt.id
    AND mr.status = 'resolved' AND mr.action_taken IN ('hide', 'delete')
)`;
const replyVisibility = (isAdmin) => isAdmin ? "TRUE" : `NOT EXISTS (
  SELECT 1 FROM moderation_reports mr
  WHERE mr.reportable_type = 'reply' AND mr.reportable_id = dr.id
    AND mr.status = 'resolved' AND mr.action_taken IN ('hide', 'delete')
)`;

// ============================================
// THREAD MANAGEMENT
// ============================================

// GET /api/forums - List all forum categories with thread counts
router.get("/", requireUser, async (req, res, next) => {
  try {
    const publicThreadVisibility = threadVisibility(req.user?.role === "admin");
    const [categories] = await pool.execute(
      `SELECT 
        'market_analysis' as category, '📊 Market Analysis' as label, COUNT(*) as thread_count
       FROM discussion_threads dt WHERE dt.category = 'market_analysis'
         AND ${publicThreadVisibility}
       UNION ALL
       SELECT 'trading_strategies', '💡 Trading Strategies', COUNT(*)
       FROM discussion_threads dt WHERE dt.category = 'trading_strategies'
         AND ${publicThreadVisibility}
       UNION ALL
       SELECT 'news_and_events', '📰 News & Events', COUNT(*)
       FROM discussion_threads dt WHERE dt.category = 'news_and_events'
         AND ${publicThreadVisibility}
       UNION ALL
       SELECT 'tools_and_resources', '🛠️ Tools & Resources', COUNT(*)
       FROM discussion_threads dt WHERE dt.category = 'tools_and_resources'
         AND ${publicThreadVisibility}
       UNION ALL
       SELECT 'general_discussion', '💬 General Discussion', COUNT(*)
       FROM discussion_threads dt WHERE dt.category = 'general_discussion'
         AND ${publicThreadVisibility}`
    );

    res.json({ categories });
  } catch (error) {
    next(error);
  }
});

// GET /api/forums/:category/threads - List threads in category
router.get("/:category/threads", requireUser, async (req, res, next) => {
  try {
    const { category } = req.params;
    const { sort = "recent" } = req.query;
    const publicThreadVisibility = threadVisibility(req.user?.role === "admin");
    const pagination = parseLimitOffset(req.query, { defaultLimit: 20, maxLimit: 100 });
    if ("error" in pagination) {
      return res.status(400).json({ error: pagination.error });
    }

    // Validate category
    const validCategories = ['market_analysis', 'trading_strategies', 'news_and_events', 'tools_and_resources', 'general_discussion'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ error: "Invalid category" });
    }

    let orderBy = "dt.created_at DESC";
    if (sort === "popular") orderBy = "dt.reply_count DESC";
    if (sort === "active") orderBy = "dt.last_reply_at DESC";
    if (sort === "pinned") orderBy = "dt.is_pinned DESC, dt.created_at DESC";

    const [threads] = await pool.query(
      `SELECT 
        dt.id,
        dt.title,
        dt.description,
        dt.category,
        dt.created_by,
        u.public_id as creator_name,
        NULL as avatar_url,
        dt.created_at,
        COALESCE(COUNT(DISTINCT tv.user_id), 0) as view_count,
        dt.reply_count,
        dt.last_reply_at,
        dt.is_pinned,
        dt.is_locked
       FROM discussion_threads dt
       JOIN users u ON dt.created_by = u.id
       LEFT JOIN thread_views tv ON dt.id = tv.thread_id
       WHERE dt.category = ? AND ${publicThreadVisibility}
       GROUP BY dt.id, dt.title, dt.description, dt.category, dt.created_by,
                u.public_id, dt.created_at, dt.reply_count, dt.last_reply_at,
                dt.is_pinned, dt.is_locked
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [category, pagination.limit, pagination.offset]
    );

    const [[countResult]] = await pool.execute(
      `SELECT COUNT(*) as count FROM discussion_threads dt
       WHERE dt.category = ? AND ${publicThreadVisibility}`,
      [category]
    );

    res.json({
      threads,
      total: countResult.count,
      limit: pagination.limit,
      offset: pagination.offset
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/forums/:category/threads - Create new thread
router.post("/:category/threads", requireUser, async (req, res, next) => {
  try {
    const { category } = req.params;
    const { title, description } = req.body;

    // Validate category
    const validCategories = ['market_analysis', 'trading_strategies', 'news_and_events', 'tools_and_resources', 'general_discussion'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ error: "Invalid category" });
    }

    // Validate input
    if (!title || title.trim().length === 0) {
      return res.status(400).json({ error: "Thread title is required" });
    }

    if (title.length > 255) {
      return res.status(400).json({ error: "Title must be 255 characters or less" });
    }

    if (await findActivePostingBan(req.user.id)) {
      return res.status(403).json({ error: "You are currently banned from posting." });
    }

    const [result] = await pool.execute(
      `INSERT INTO discussion_threads (title, description, category, created_by) 
       VALUES (?, ?, ?, ?)`,
      [title.trim(), description || null, category, req.user.id]
    );

    // Auto-subscribe creator to their thread
    await pool.execute(
      `INSERT INTO thread_subscriptions (thread_id, user_id) VALUES (?, ?)`,
      [result.insertId, req.user.id]
    );

    res.json({
      success: true,
      threadId: result.insertId,
      message: "Thread created successfully"
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/forums/threads/:threadId - Get thread detail with replies
router.get("/threads/:threadId", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;
    const currentUserId = req.user?.id;
    const isAdmin = req.user?.role === "admin";
    const publicThreadVisibility = threadVisibility(isAdmin);
    const publicReplyVisibility = replyVisibility(isAdmin);

    // Get thread
    const [threads] = await pool.execute(
      `SELECT 
        dt.id,
        dt.title,
        dt.description,
        dt.category,
        dt.created_by,
        u.public_id as creator_name,
        NULL as creator_avatar,
        NULL as experience_level,
        dt.created_at,
        dt.updated_at,
        dt.view_count,
        dt.reply_count,
        dt.last_reply_at,
        dt.is_pinned,
        dt.is_locked,
        IF(ts.id IS NOT NULL, TRUE, FALSE) as is_subscribed
       FROM discussion_threads dt
       JOIN users u ON dt.created_by = u.id
       LEFT JOIN thread_subscriptions ts ON dt.id = ts.thread_id AND ts.user_id = ?
       WHERE dt.id = ? AND ${publicThreadVisibility}`,
      [currentUserId || 0, threadId]
    );

    if (threads.length === 0) {
      return res.status(404).json({ error: "Thread not found" });
    }

    // Track unique view (only if user is logged in)
    if (currentUserId) {
      await pool.execute(
        `INSERT INTO thread_views (thread_id, user_id, viewed_at) 
         VALUES (?, ?, NOW())
         ON DUPLICATE KEY UPDATE viewed_at = NOW()`,
        [threadId, currentUserId]
      );
    }

    // Get accurate view count from thread_views table
    const [[viewStats]] = await pool.execute(
      `SELECT COUNT(DISTINCT user_id) as unique_views FROM thread_views WHERE thread_id = ?`,
      [threadId]
    );

    const thread = threads[0];
    thread.view_count = viewStats.unique_views || 0;

    // Get replies (top-level only, nested will be fetched separately)
    const [replies] = await pool.execute(
      `SELECT 
        dr.id,
        dr.thread_id,
        dr.user_id,
        u.public_id as user_name,
        NULL as user_avatar,
        NULL as experience_level,
        dr.content,
        dr.reply_to_id,
        dr.created_at,
        dr.updated_at,
        dr.is_solution,
        COUNT(DISTINCT rhv.id) as helpful_count
       FROM discussion_replies dr
       JOIN users u ON dr.user_id = u.id
       LEFT JOIN reply_helpful_votes rhv ON dr.id = rhv.reply_id
       WHERE dr.thread_id = ? AND dr.reply_to_id IS NULL
         AND ${publicReplyVisibility}
       GROUP BY dr.id, dr.thread_id, dr.user_id, u.id, u.public_id,
                dr.content, dr.reply_to_id, dr.created_at, dr.updated_at, dr.is_solution
       ORDER BY dr.is_solution DESC, dr.helpful_count DESC, dr.created_at ASC`,
      [threadId]
    );

    res.json({
      thread,
      replies
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/forums/threads/:threadId - Update thread (owner only)
router.put("/threads/:threadId", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;
    const { title, description } = req.body;

    // Get thread to check ownership
    const [threads] = await pool.execute(
      "SELECT created_by FROM discussion_threads WHERE id = ?",
      [threadId]
    );

    if (threads.length === 0) {
      return res.status(404).json({ error: "Thread not found" });
    }

    if (threads[0].created_by !== req.user.id) {
      return res.status(403).json({ error: "Only thread creator can edit" });
    }

    const updates = [];
    const values = [];

    if (title !== undefined) {
      updates.push("title = ?");
      values.push(title);
    }
    if (description !== undefined) {
      updates.push("description = ?");
      values.push(description);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    values.push(threadId);

    await pool.execute(
      `UPDATE discussion_threads SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    res.json({ success: true, message: "Thread updated" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// REPLY MANAGEMENT
// ============================================

// POST /api/forums/threads/:threadId/replies - Add reply to thread
router.post("/threads/:threadId/replies", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;
    const { content, reply_to_id } = req.body;
    const publicThreadVisibility = threadVisibility(req.user?.role === "admin");

    // Validate thread exists
    const [threads] = await pool.execute(
      `SELECT dt.id, dt.title, dt.created_by, dt.is_locked
       FROM discussion_threads dt
       WHERE dt.id = ? AND ${publicThreadVisibility}`,
      [threadId]
    );

    if (threads.length === 0) {
      return res.status(404).json({ error: "Thread not found" });
    }

    if (threads[0].is_locked) {
      return res.status(403).json({ error: "Thread is locked" });
    }

    if (await findActivePostingBan(req.user.id)) {
      return res.status(403).json({ error: "You are currently banned from posting." });
    }

    // Validate content
    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: "Reply content is required" });
    }

    const [result] = await pool.execute(
      `INSERT INTO discussion_replies (thread_id, user_id, content, reply_to_id) 
       VALUES (?, ?, ?, ?)`,
      [threadId, req.user.id, content.trim(), reply_to_id || null]
    );

    // Update thread stats
    await pool.execute(
      `UPDATE discussion_threads 
       SET reply_count = reply_count + 1, last_reply_at = NOW() 
       WHERE id = ?`,
      [threadId]
    );
    const [subscribers] = await pool.execute(
      "SELECT user_id FROM thread_subscriptions WHERE thread_id = ? AND user_id <> ? AND user_id <> ?",
      [threadId, req.user.id, threads[0].created_by],
    );
    const summary = `${req.user.public_id}: ${content.trim().slice(0, 240)}`;
    if (Number(threads[0].created_by) !== Number(req.user.id)) {
      await createNotification(
        threads[0].created_by,
        "thread_reply",
        threadId,
        "thread",
        "New reply to your discussion",
        summary,
        req.user.id,
      );
    }
    await createNotificationForUsers(
      subscribers.map(({ user_id }) => user_id),
      "thread_reply",
      threadId,
      "thread",
      `New reply in ${threads[0].title}`,
      summary,
      req.user.id,
    );
    if (reply_to_id) {
      const [[parentReply]] = await pool.execute(
        "SELECT user_id FROM discussion_replies WHERE id = ? AND thread_id = ?",
        [reply_to_id, threadId],
      );
      if (parentReply) {
        await createNotification(
          parentReply.user_id,
          "reply",
          result.insertId,
          "reply",
          "Someone replied to your comment",
          summary,
          req.user.id,
        );
      }
    }

    res.json({
      success: true,
      replyId: result.insertId,
      message: "Reply added successfully"
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/forums/replies/:replyId/nested - Get nested replies
router.get("/replies/:replyId/nested", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;
    const publicReplyVisibility = replyVisibility(req.user?.role === "admin");
    const publicParentVisibility = req.user?.role === "admin" ? "TRUE" : `NOT EXISTS (
      SELECT 1 FROM moderation_reports mr
      WHERE mr.reportable_type = 'reply' AND mr.reportable_id = parent.id
        AND mr.status = 'resolved' AND mr.action_taken IN ('hide', 'delete')
    )`;

    const [replies] = await pool.execute(
      `SELECT 
        dr.id,
        dr.thread_id,
        dr.user_id,
        u.public_id as user_name,
        NULL as user_avatar,
        NULL as experience_level,
        dr.content,
        dr.created_at,
        dr.is_solution,
        COUNT(DISTINCT rhv.id) as helpful_count
       FROM discussion_replies dr
       JOIN users u ON dr.user_id = u.id
       LEFT JOIN reply_helpful_votes rhv ON dr.id = rhv.reply_id
       WHERE dr.reply_to_id = ? AND ${publicReplyVisibility}
         AND EXISTS (
           SELECT 1 FROM discussion_replies parent
           WHERE parent.id = dr.reply_to_id AND ${publicParentVisibility}
         )
       GROUP BY dr.id
       ORDER BY dr.is_solution DESC, dr.helpful_count DESC, dr.created_at ASC`,
      [replyId]
    );

    res.json({ replies });
  } catch (error) {
    next(error);
  }
});

// PUT /api/forums/replies/:replyId - Update reply (owner only)
router.put("/replies/:replyId", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;
    const { content } = req.body;

    // Check ownership
    const [replies] = await pool.execute(
      "SELECT user_id FROM discussion_replies WHERE id = ?",
      [replyId]
    );

    if (replies.length === 0) {
      return res.status(404).json({ error: "Reply not found" });
    }

    if (replies[0].user_id !== req.user.id) {
      return res.status(403).json({ error: "Only reply author can edit" });
    }

    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: "Content is required" });
    }

    await pool.execute(
      "UPDATE discussion_replies SET content = ?, updated_at = NOW() WHERE id = ?",
      [content.trim(), replyId]
    );

    res.json({ success: true, message: "Reply updated" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/forums/replies/:replyId - Delete reply
router.delete("/replies/:replyId", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;

    // Check ownership
    const [replies] = await pool.execute(
      "SELECT user_id, thread_id FROM discussion_replies WHERE id = ?",
      [replyId]
    );

    if (replies.length === 0) {
      return res.status(404).json({ error: "Reply not found" });
    }

    if (replies[0].user_id !== req.user.id) {
      return res.status(403).json({ error: "Only reply author can delete" });
    }

    await pool.execute(
      "DELETE FROM discussion_replies WHERE id = ?",
      [replyId]
    );

    // Update thread reply count
    await pool.execute(
      "UPDATE discussion_threads SET reply_count = GREATEST(reply_count - 1, 0) WHERE id = ?",
      [replies[0].thread_id]
    );

    res.json({ success: true, message: "Reply deleted" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// HELPFUL VOTES
// ============================================

// POST /api/forums/replies/:replyId/helpful - Mark reply as helpful
router.post("/replies/:replyId/helpful", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;

    // Check if already voted
    const [existing] = await pool.execute(
      "SELECT id FROM reply_helpful_votes WHERE reply_id = ? AND user_id = ?",
      [replyId, req.user.id]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Already voted on this reply" });
    }

    await pool.execute(
      "INSERT INTO reply_helpful_votes (reply_id, user_id) VALUES (?, ?)",
      [replyId, req.user.id]
    );

    // Update helpful count
    await pool.execute(
      "UPDATE discussion_replies SET helpful_count = helpful_count + 1 WHERE id = ?",
      [replyId]
    );

    res.json({ success: true, message: "Vote recorded" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/forums/replies/:replyId/helpful - Remove helpful vote
router.delete("/replies/:replyId/helpful", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;

    await pool.execute(
      "DELETE FROM reply_helpful_votes WHERE reply_id = ? AND user_id = ?",
      [replyId, req.user.id]
    );

    // Update helpful count
    await pool.execute(
      "UPDATE discussion_replies SET helpful_count = GREATEST(helpful_count - 1, 0) WHERE id = ?",
      [replyId]
    );

    res.json({ success: true, message: "Vote removed" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// SOLUTION MARKING
// ============================================

// POST /api/forums/replies/:replyId/mark-solution - Mark reply as solution
router.post("/replies/:replyId/mark-solution", requireUser, async (req, res, next) => {
  try {
    const { replyId } = req.params;

    // Get reply to find thread
    const [replies] = await pool.execute(
      "SELECT thread_id, user_id, is_solution FROM discussion_replies WHERE id = ?",
      [replyId]
    );

    if (replies.length === 0) {
      return res.status(404).json({ error: "Reply not found" });
    }

    // Check thread ownership
    const [threads] = await pool.execute(
      "SELECT created_by FROM discussion_threads WHERE id = ?",
      [replies[0].thread_id]
    );

    if (threads[0].created_by !== req.user.id) {
      return res.status(403).json({ error: "Only thread creator can mark solution" });
    }

    // Unmark any existing solution first
    await pool.execute(
      "UPDATE discussion_replies SET is_solution = FALSE WHERE thread_id = ? AND is_solution = TRUE",
      [replies[0].thread_id]
    );

    // Mark new solution
    await pool.execute(
      "UPDATE discussion_replies SET is_solution = TRUE WHERE id = ?",
      [replyId]
    );
    if (!replies[0].is_solution) {
      const [[thread]] = await pool.execute(
        "SELECT title FROM discussion_threads WHERE id = ?",
        [replies[0].thread_id],
      );
      await createNotification(
        replies[0].user_id,
        "solution",
        replyId,
        "reply",
        "Your reply was marked as the solution",
        thread ? `Your reply in “${thread.title}” was selected as the solution.` : "Your reply was selected as the solution.",
        req.user.id,
      );
    }

    res.json({ success: true, message: "Reply marked as solution" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// SUBSCRIPTIONS
// ============================================

// POST /api/forums/threads/:threadId/subscribe - Subscribe to thread
router.post("/threads/:threadId/subscribe", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;

    // Check if already subscribed
    const [existing] = await pool.execute(
      "SELECT id FROM thread_subscriptions WHERE thread_id = ? AND user_id = ?",
      [threadId, req.user.id]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Already subscribed" });
    }

    await pool.execute(
      "INSERT INTO thread_subscriptions (thread_id, user_id) VALUES (?, ?)",
      [threadId, req.user.id]
    );

    res.json({ success: true, message: "Subscribed to thread" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/forums/threads/:threadId/subscribe - Unsubscribe from thread
router.delete("/threads/:threadId/subscribe", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;

    await pool.execute(
      "DELETE FROM thread_subscriptions WHERE thread_id = ? AND user_id = ?",
      [threadId, req.user.id]
    );

    res.json({ success: true, message: "Unsubscribed from thread" });
  } catch (error) {
    next(error);
  }
});

// GET /api/forums/threads/:threadId/subscribers - Get subscriber count
router.get("/threads/:threadId/subscribers", requireUser, async (req, res, next) => {
  try {
    const { threadId } = req.params;

    const [[result]] = await pool.execute(
      "SELECT COUNT(*) as count FROM thread_subscriptions WHERE thread_id = ?",
      [threadId]
    );

    res.json({ subscriber_count: result.count });
  } catch (error) {
    next(error);
  }
});

// ============================================
// SEARCH & DISCOVERY
// ============================================

// GET /api/forums/search - Search threads
router.get("/search", requireUser, async (req, res, next) => {
  try {
    const { query } = req.query;
    const publicThreadVisibility = threadVisibility(req.user?.role === "admin");

    if (!query || query.length < 2) {
      return res.status(400).json({ error: "Search query must be at least 2 characters" });
    }
    const pagination = parseLimitOffset(req.query, { defaultLimit: 10, maxLimit: 50, maxOffset: 0 });
    if ("error" in pagination) {
      return res.status(400).json({ error: pagination.error });
    }

    const searchTerm = `%${query}%`;

    const [results] = await pool.query(
      `SELECT 
        dt.id,
        dt.title,
        dt.description,
        dt.category,
        dt.created_by,
        u.public_id as creator_name,
        dt.created_at,
        dt.reply_count,
        dt.view_count
       FROM discussion_threads dt
       JOIN users u ON dt.created_by = u.id
       WHERE (dt.title LIKE ? OR dt.description LIKE ?)
         AND ${publicThreadVisibility}
       ORDER BY dt.created_at DESC
       LIMIT ?`,
      [searchTerm, searchTerm, pagination.limit]
    );

    res.json({ results });
  } catch (error) {
    next(error);
  }
});

// GET /api/forums/trending - Get trending threads
router.get("/trending", requireUser, async (req, res, next) => {
  try {
    const pagination = parseLimitOffset(req.query, { defaultLimit: 10, maxLimit: 50, maxOffset: 0 });
    if ("error" in pagination) {
      return res.status(400).json({ error: pagination.error });
    }
    const publicThreadVisibility = threadVisibility(req.user?.role === "admin");

    const [threads] = await pool.query(
      `SELECT 
        dt.id,
        dt.title,
        dt.category,
        dt.created_by,
        u.public_id as creator_name,
        NULL as avatar_url,
        dt.created_at,
        dt.reply_count,
        dt.view_count,
        (dt.reply_count + dt.view_count / 10) as activity_score
       FROM discussion_threads dt
       JOIN users u ON dt.created_by = u.id
       WHERE dt.created_at > DATE_SUB(NOW(), INTERVAL 7 DAY)
         AND ${publicThreadVisibility}
       ORDER BY activity_score DESC
       LIMIT ?`,
      [pagination.limit]
    );

    res.json({ threads });
  } catch (error) {
    next(error);
  }
});

export default router;
