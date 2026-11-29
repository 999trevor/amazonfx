import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";

const router = Router();

// Middleware to check if user is admin
async function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Administrator access is required." });
  }
  next();
}

// ============================================
// ADMIN COMMUNITY FEED MANAGEMENT
// ============================================

// GET /api/admin/community/posts - View all posts (including unapproved)
router.get("/posts", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { limit = 20, offset = 0, status = "all" } = req.query;

    let statusFilter = "";
    if (status === "pending") statusFilter = "AND p.moderation_status = 'pending'";
    if (status === "approved") statusFilter = "AND p.moderation_status = 'approved'";
    if (status === "rejected") statusFilter = "AND p.moderation_status = 'rejected'";
    if (status === "reported") statusFilter = "AND p.is_reported = TRUE";

    const [posts] = await pool.execute(
      `SELECT 
        p.id, p.user_id, p.content, p.post_type, p.image_url,
        p.is_approved, p.is_pinned, p.is_reported, p.report_count,
        p.moderation_status, p.moderation_notes,
        p.created_at, p.edited_at, p.original_content,
        u.name as user_name, u.email as user_email,
        COUNT(DISTINCT pr.id) as reaction_count,
        COUNT(DISTINCT pc.id) as comment_count
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN post_reactions pr ON p.id = pr.post_id
       LEFT JOIN post_comments pc ON p.id = pc.post_id
       WHERE 1=1 ${statusFilter}
       GROUP BY p.id, u.id, u.name, u.email
       ORDER BY p.is_pinned DESC, p.created_at DESC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), parseInt(offset)]
    );

    const [[countResult]] = await pool.execute(
      `SELECT COUNT(*) as total FROM posts p WHERE 1=1 ${statusFilter}`
    );

    res.json({
      posts,
      total: countResult.total,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/community/posts/:postId - Delete a post
router.delete("/posts/:postId", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { reason } = req.body;

    // Get post details
    const [posts] = await pool.execute(
      "SELECT id FROM posts WHERE id = ?",
      [postId]
    );

    if (posts.length === 0) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action, reason) 
       VALUES (?, ?, 'delete', ?)`,
      [postId, req.user.id, reason || null]
    );

    // Delete post (cascades to comments, reactions, reports)
    await pool.execute("DELETE FROM posts WHERE id = ?", [postId]);

    res.json({ success: true, message: "Post deleted successfully" });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/community/posts/:postId/approve - Approve a post
router.put("/posts/:postId/approve", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { notes } = req.body;

    await pool.execute(
      `UPDATE posts 
       SET is_approved = TRUE, moderation_status = 'approved', moderation_notes = ?
       WHERE id = ?`,
      [notes || null, postId]
    );

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action, reason) 
       VALUES (?, ?, 'approve', ?)`,
      [postId, req.user.id, notes || null]
    );

    res.json({ success: true, message: "Post approved" });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/community/posts/:postId/reject - Reject a post
router.put("/posts/:postId/reject", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({ error: "Rejection reason is required" });
    }

    await pool.execute(
      `UPDATE posts 
       SET is_approved = FALSE, moderation_status = 'rejected', moderation_notes = ?
       WHERE id = ?`,
      [reason, postId]
    );

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action, reason) 
       VALUES (?, ?, 'reject', ?)`,
      [postId, req.user.id, reason]
    );

    res.json({ success: true, message: "Post rejected" });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/community/posts/:postId/pin - Pin a post
router.put("/posts/:postId/pin", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;

    await pool.execute(
      `UPDATE posts 
       SET is_pinned = TRUE, pinned_by = ?, pinned_at = NOW()
       WHERE id = ?`,
      [req.user.id, postId]
    );

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action) 
       VALUES (?, ?, 'pin')`,
      [postId, req.user.id]
    );

    res.json({ success: true, message: "Post pinned" });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/community/posts/:postId/unpin - Unpin a post
router.put("/posts/:postId/unpin", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;

    await pool.execute(
      `UPDATE posts 
       SET is_pinned = FALSE, pinned_by = NULL, pinned_at = NULL
       WHERE id = ?`,
      [postId]
    );

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action) 
       VALUES (?, ?, 'unpin')`,
      [postId, req.user.id]
    );

    res.json({ success: true, message: "Post unpinned" });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/community/posts/:postId/edit - Edit a post
router.put("/posts/:postId/edit", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { content, reason } = req.body;

    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: "Content is required" });
    }

    // Get original content
    const [[post]] = await pool.execute(
      "SELECT content FROM posts WHERE id = ?",
      [postId]
    );

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Update post, storing original content
    await pool.execute(
      `UPDATE posts 
       SET content = ?, original_content = ?, edited_by = ?, edited_at = NOW()
       WHERE id = ?`,
      [content.trim(), post.content, req.user.id, postId]
    );

    // Log the action
    await pool.execute(
      `INSERT INTO post_moderation_log (post_id, admin_id, action, reason) 
       VALUES (?, ?, 'edit', ?)`,
      [postId, req.user.id, reason || null]
    );

    res.json({ success: true, message: "Post edited" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// USER POST BAN MANAGEMENT
// ============================================

// POST /api/admin/community/ban-user - Ban user from posting
router.post("/ban-user", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { userId, reason, expiresIn = null } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Check if already banned
    const [[existing]] = await pool.execute(
      `SELECT id FROM user_post_bans WHERE user_id = ? AND (expires_at IS NULL OR expires_at > NOW())`,
      [userId]
    );

    if (existing) {
      return res.status(400).json({ error: "User is already banned from posting" });
    }

    // Calculate expiration date
    let expiresAt = null;
    if (expiresIn) {
      expiresAt = new Date(Date.now() + expiresIn * 24 * 60 * 60 * 1000); // days to milliseconds
    }

    await pool.execute(
      `INSERT INTO user_post_bans (user_id, banned_by, reason, expires_at) 
       VALUES (?, ?, ?, ?)`,
      [userId, req.user.id, reason || null, expiresAt]
    );

    res.json({ success: true, message: "User banned from posting" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/community/ban-user/:userId - Unban user from posting
router.delete("/ban-user/:userId", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { userId } = req.params;

    await pool.execute(
      "DELETE FROM user_post_bans WHERE user_id = ?",
      [userId]
    );

    res.json({ success: true, message: "User unbanned from posting" });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/community/banned-users - View all banned users
router.get("/banned-users", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const [bans] = await pool.execute(
      `SELECT 
        b.id, b.user_id, b.reason, b.banned_at, b.expires_at,
        u.name as user_name, u.email as user_email,
        a.name as banned_by_name
       FROM user_post_bans b
       JOIN users u ON b.user_id = u.id
       JOIN users a ON b.banned_by = a.id
       WHERE b.expires_at IS NULL OR b.expires_at > NOW()
       ORDER BY b.banned_at DESC`
    );

    res.json({ bans });
  } catch (error) {
    next(error);
  }
});

// ============================================
// REPORTED POSTS
// ============================================

// GET /api/admin/community/reported-posts - View all reported posts
router.get("/reported-posts", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { limit = 20, offset = 0 } = req.query;

    const [reports] = await pool.execute(
      `SELECT 
        p.id, p.content, p.post_type, p.created_at, p.report_count, p.is_reported,
        u.name as user_name, u.email as user_email,
        COUNT(DISTINCT pr.id) as report_count_detail
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN post_reports pr ON p.id = pr.post_id
       WHERE p.is_reported = TRUE
       GROUP BY p.id, u.id, u.name, u.email
       ORDER BY p.report_count DESC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), parseInt(offset)]
    );

    res.json({ reports });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/community/post-reports/:postId - View reports for a post
router.get("/post-reports/:postId", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { postId } = req.params;

    const [reports] = await pool.execute(
      `SELECT 
        r.id, r.reason, r.description, r.created_at,
        u.name as reporter_name, u.email as reporter_email
       FROM post_reports r
       JOIN users u ON r.user_id = u.id
       WHERE r.post_id = ?
       ORDER BY r.created_at DESC`,
      [postId]
    );

    res.json({ reports });
  } catch (error) {
    next(error);
  }
});

// ============================================
// MODERATION LOG
// ============================================

// GET /api/admin/community/moderation-log - View admin actions log
router.get("/moderation-log", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { limit = 50, offset = 0 } = req.query;

    const [logs] = await pool.execute(
      `SELECT 
        l.id, l.post_id, l.action, l.reason, l.created_at,
        a.name as admin_name,
        p.content as post_preview
       FROM post_moderation_log l
       JOIN users a ON l.admin_id = a.id
       LEFT JOIN posts p ON l.post_id = p.id
       ORDER BY l.created_at DESC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), parseInt(offset)]
    );

    res.json({ logs });
  } catch (error) {
    next(error);
  }
});

export default router;
