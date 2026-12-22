import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { createNotification } from "../utils/notifications.js";
import { findActivePostingBan } from "../utils/community-moderation.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();
const publicPostVisibility = `COALESCE(p.is_reported, FALSE) = FALSE
  AND COALESCE(p.is_approved, TRUE) = TRUE
  AND COALESCE(p.moderation_status, 'approved') = 'approved'`;

// Get all posts (community feed)
router.get("/posts", requireUser, async (req, res, next) => {
  const pagination = parseLimitOffset(req.query, { defaultLimit: 20, maxLimit: 50 });
  if ("error" in pagination) {
    res.status(400).json({ error: pagination.error });
    return;
  }
  try {
    const [posts] = await pool.query(
      `SELECT 
        p.id, p.content, p.post_type, p.image_url, p.created_at,
        u.id as user_id, u.public_id as user_name,
        COUNT(DISTINCT pr.id) as reaction_count,
        COUNT(DISTINCT pc.id) as comment_count
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN post_reactions pr ON p.id = pr.post_id
       LEFT JOIN post_comments pc ON p.id = pc.post_id
       WHERE ${publicPostVisibility}
       GROUP BY p.id, u.id, u.public_id
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [pagination.limit + 1, pagination.offset]
    );
    const hasMore = posts.length > pagination.limit;
    res.json({
      posts: hasMore ? posts.slice(0, pagination.limit) : posts,
      pagination: { limit: pagination.limit, offset: pagination.offset, has_more: hasMore },
    });
  } catch (error) {
    next(error);
  }
});

// Create a new post
router.post("/posts", requireUser, async (req, res, next) => {
  try {
    const { content, postType = 'text', imageUrl } = req.body;
    
    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: "Post content is required" });
    }

    if (await findActivePostingBan(req.user.id)) {
      return res.status(403).json({ error: "You are currently banned from posting." });
    }
    
    const [result] = await pool.execute(
      `INSERT INTO posts (user_id, content, post_type, image_url) 
       VALUES (?, ?, ?, ?)`,
      [req.user.id, content.trim(), postType, imageUrl || null]
    );
    
    res.json({ 
      success: true, 
      postId: result.insertId,
      message: "Post created successfully" 
    });
  } catch (error) {
    next(error);
  }
});

// Get post by ID with details
router.get("/posts/:postId", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    
    const [posts] = await pool.execute(
      `SELECT 
        p.id, p.content, p.post_type, p.image_url, p.created_at,
        u.id as user_id, u.public_id as user_name
       FROM posts p
       JOIN users u ON p.user_id = u.id
       WHERE p.id = ? AND ${publicPostVisibility}`,
      [postId]
    );
    
    if (posts.length === 0) {
      return res.status(404).json({ error: "Post not found" });
    }
    
    res.json({ post: posts[0] });
  } catch (error) {
    next(error);
  }
});

// React to a post
router.post("/posts/:postId/react", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { reactionType = 'like' } = req.body;
    
    // Check if already reacted
    const [existing] = await pool.execute(
      `SELECT id FROM post_reactions WHERE post_id = ? AND user_id = ?`,
      [postId, req.user.id]
    );
    
    if (existing.length > 0) {
      // Update reaction
      await pool.execute(
        `UPDATE post_reactions SET reaction_type = ? WHERE post_id = ? AND user_id = ?`,
        [reactionType, postId, req.user.id]
      );
    } else {
      // Insert new reaction
      await pool.execute(
        `INSERT INTO post_reactions (post_id, user_id, reaction_type) VALUES (?, ?, ?)`,
        [postId, req.user.id, reactionType]
      );
      const [[post]] = await pool.execute(
        "SELECT user_id FROM posts WHERE id = ?",
        [postId],
      );
      if (post) {
        await createNotification(
          post.user_id,
          "reaction",
          postId,
          "post",
          "Someone reacted to your post",
          `${req.user.public_id} reacted to your post.`,
          req.user.id,
        );
      }
    }
    
    res.json({ success: true, message: "Reaction added" });
  } catch (error) {
    next(error);
  }
});

// Remove reaction from a post
router.delete("/posts/:postId/react", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    
    await pool.execute(
      `DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?`,
      [postId, req.user.id]
    );
    
    res.json({ success: true, message: "Reaction removed" });
  } catch (error) {
    next(error);
  }
});

// Get comments for a post
router.get("/posts/:postId/comments", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const isAdmin = req.user?.role === "admin";

    const [[post]] = await pool.execute(
      `SELECT p.id FROM posts p WHERE p.id = ? AND ${isAdmin ? "TRUE" : publicPostVisibility}`,
      [postId],
    );
    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }
    
    const [comments] = await pool.execute(
      `SELECT 
        c.id, c.content, c.created_at,
        u.id as user_id, u.public_id as user_name
       FROM post_comments c
       JOIN users u ON c.user_id = u.id
       WHERE c.post_id = ?
         AND (${isAdmin ? "TRUE" : `NOT EXISTS (
           SELECT 1 FROM moderation_reports mr
           WHERE mr.reportable_type = 'comment'
             AND mr.reportable_id = c.id
             AND mr.status = 'resolved'
             AND mr.action_taken IN ('hide', 'delete')
         )`})
       ORDER BY c.created_at ASC`,
      [postId]
    );
    
    res.json({ comments });
  } catch (error) {
    next(error);
  }
});

// Add comment to a post
router.post("/posts/:postId/comments", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { content } = req.body;
    
    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: "Comment content is required" });
    }

    const [[post]] = await pool.execute(
      `SELECT p.user_id FROM posts p WHERE p.id = ? AND ${publicPostVisibility}`,
      [postId],
    );
    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }
    if (await findActivePostingBan(req.user.id)) {
      return res.status(403).json({ error: "You are currently banned from posting." });
    }
    
    const [result] = await pool.execute(
      `INSERT INTO post_comments (post_id, user_id, content) VALUES (?, ?, ?)`,
      [postId, req.user.id, content.trim()]
    );
    if (post) {
      await createNotification(
        post.user_id,
        "comment",
        postId,
        "post",
        "New comment on your post",
        `${req.user.public_id}: ${content.trim().slice(0, 240)}`,
        req.user.id,
      );
    }
    
    res.json({ 
      success: true, 
      commentId: result.insertId,
      message: "Comment added" 
    });
  } catch (error) {
    next(error);
  }
});

// Bookmark a post
router.post("/posts/:postId/bookmark", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;

    const [[post]] = await pool.execute(
      `SELECT p.id FROM posts p
       WHERE p.id = ? AND ${publicPostVisibility}`,
      [postId],
    );
    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }
    
    // Check if already bookmarked
    const [existing] = await pool.execute(
      `SELECT id FROM post_bookmarks WHERE post_id = ? AND user_id = ?`,
      [postId, req.user.id]
    );
    
    if (existing.length > 0) {
      return res.status(400).json({ error: "Post already bookmarked" });
    }
    
    await pool.execute(
      `INSERT INTO post_bookmarks (post_id, user_id) VALUES (?, ?)`,
      [postId, req.user.id]
    );
    
    res.json({ success: true, message: "Post bookmarked" });
  } catch (error) {
    next(error);
  }
});

// Remove bookmark
router.delete("/posts/:postId/bookmark", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    
    await pool.execute(
      `DELETE FROM post_bookmarks WHERE post_id = ? AND user_id = ?`,
      [postId, req.user.id]
    );
    
    res.json({ success: true, message: "Bookmark removed" });
  } catch (error) {
    next(error);
  }
});

// Get user's bookmarked posts
router.get("/bookmarks", requireUser, async (req, res, next) => {
  try {
    const [posts] = await pool.execute(
      `SELECT 
        p.id, p.content, p.post_type, p.image_url, p.created_at,
        u.id as user_id, u.public_id as user_name,
        b.created_at as bookmarked_at
       FROM post_bookmarks b
       JOIN posts p ON b.post_id = p.id
       JOIN users u ON p.user_id = u.id
       WHERE b.user_id = ? AND ${publicPostVisibility}
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    
    res.json({ posts });
  } catch (error) {
    next(error);
  }
});

// Report a post
router.post("/posts/:postId/report", requireUser, async (req, res, next) => {
  try {
    const { postId } = req.params;
    const { reason, description } = req.body;
    
    if (!reason) {
      return res.status(400).json({ error: "Report reason is required" });
    }
    
    // Check if already reported by this user
    const [existing] = await pool.execute(
      `SELECT id FROM post_reports WHERE post_id = ? AND user_id = ?`,
      [postId, req.user.id]
    );
    
    if (existing.length > 0) {
      return res.status(400).json({ error: "You have already reported this post" });
    }
    
    // Insert report
    await pool.execute(
      `INSERT INTO post_reports (post_id, user_id, reason, description) VALUES (?, ?, ?, ?)`,
      [postId, req.user.id, reason, description || null]
    );
    
    // Update report count
    await pool.execute(
      `UPDATE posts SET report_count = report_count + 1 WHERE id = ?`,
      [postId]
    );
    
    // If report count > 5, mark as reported
    await pool.execute(
      `UPDATE posts SET is_reported = TRUE WHERE id = ? AND report_count >= 5`,
      [postId]
    );
    
    res.json({ success: true, message: "Post reported. Thank you for helping keep the community safe." });
  } catch (error) {
    next(error);
  }
});

export default router;
