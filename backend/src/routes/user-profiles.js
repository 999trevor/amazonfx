import { Router } from "express";
import rateLimit from "express-rate-limit";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { createNotification } from "../utils/notifications.js";

const router = Router();
const publicPostVisibility = `COALESCE(p.is_reported, FALSE) = FALSE
  AND COALESCE(p.is_approved, TRUE) = TRUE
  AND COALESCE(p.moderation_status, 'approved') = 'approved'`;
const publicPostsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many profile post requests. Please try again later." },
});

function parsePaginationValue(value, defaultValue, maximum) {
  const input = value === undefined ? String(defaultValue) : value;
  if (typeof input !== "string" || !/^\d+$/.test(input)) return null;
  const parsed = Number(input);
  return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : null;
}

// ============================================
// USER PROFILE ENDPOINTS
// ============================================

// GET /api/users/:userId/profile - Get user profile with stats
router.get("/:userId/profile", async (req, res, next) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user?.id;

    const [users] = await pool.execute(
      `SELECT 
        u.id,
        u.name,
        u.email,
        u.bio,
        u.avatar_url,
        u.trading_focus,
        u.experience_level,
        u.created_at,
        COALESCE(us.post_count, 0) as post_count,
        COALESCE(us.comment_count, 0) as comment_count,
        COALESCE(us.reaction_count, 0) as reaction_count,
        COALESCE(us.follower_count, 0) as follower_count,
        COALESCE(us.following_count, 0) as following_count,
        COALESCE(us.helpful_posts, 0) as helpful_posts,
        us.last_active_at,
        IF(uf.id IS NOT NULL, TRUE, FALSE) as is_followed
       FROM users u
       LEFT JOIN user_stats us ON u.id = us.user_id
       LEFT JOIN user_follows uf ON uf.following_id = u.id AND uf.follower_id = ?
       WHERE u.id = ?`,
      [currentUserId || 0, userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = users[0];
    
    // Don't expose email to other users
    if (currentUserId !== parseInt(userId)) {
      delete user.email;
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

// PUT /api/users/:userId/profile - Update own profile
router.put("/:userId/profile", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { bio, avatar_url, trading_focus, experience_level } = req.body;

    // Can only update own profile
    if (req.user.id !== parseInt(userId)) {
      return res.status(403).json({ error: "Cannot update other user's profile" });
    }

    // Validate inputs
    if (bio && bio.length > 500) {
      return res.status(400).json({ error: "Bio must be 500 characters or less" });
    }

    if (trading_focus && !['forex', 'crypto', 'indices', 'commodities', 'mixed'].includes(trading_focus)) {
      return res.status(400).json({ error: "Invalid trading focus" });
    }

    if (experience_level && !['beginner', 'intermediate', 'advanced', 'expert'].includes(experience_level)) {
      return res.status(400).json({ error: "Invalid experience level" });
    }

    // Build update query
    const updates = [];
    const values = [];

    if (bio !== undefined) {
      updates.push("bio = ?");
      values.push(bio || null);
    }
    if (avatar_url !== undefined) {
      updates.push("avatar_url = ?");
      values.push(avatar_url || null);
    }
    if (trading_focus !== undefined) {
      updates.push("trading_focus = ?");
      values.push(trading_focus);
    }
    if (experience_level !== undefined) {
      updates.push("experience_level = ?");
      values.push(experience_level);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    values.push(userId);

    await pool.execute(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    res.json({ success: true, message: "Profile updated successfully" });
  } catch (error) {
    next(error);
  }
});

// GET /api/users/:userId/posts - Get all posts by user
router.get("/:userId/posts", publicPostsLimiter, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { limit, offset } = req.query;
    const parsedLimit = parsePaginationValue(limit, 20, 50);
    const parsedOffset = parsePaginationValue(offset, 0, 10000);
    if (parsedLimit === null || parsedLimit < 1 || parsedOffset === null) {
      res.status(400).json({ error: "Pagination must use a limit from 1 to 50 and an offset from 0 to 10000." });
      return;
    }

    const [posts] = await pool.execute(
      `SELECT 
        p.id,
        p.content,
        p.post_type,
        p.image_url,
        p.created_at,
        u.id as user_id,
        u.name as user_name,
        u.avatar_url,
        COUNT(DISTINCT pr.id) as reaction_count,
        COUNT(DISTINCT pc.id) as comment_count
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN post_reactions pr ON p.id = pr.post_id
       LEFT JOIN post_comments pc ON p.id = pc.post_id
       WHERE p.user_id = ? AND ${publicPostVisibility}
       GROUP BY p.id, u.id, u.name, u.avatar_url
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, parsedLimit, parsedOffset]
    );

    res.json({ posts });
  } catch (error) {
    next(error);
  }
});

// ============================================
// FOLLOW SYSTEM ENDPOINTS
// ============================================

// POST /api/users/:userId/follow - Follow a user
router.post("/:userId/follow", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const followerId = req.user.id;

    // Can't follow yourself
    if (followerId === parseInt(userId)) {
      return res.status(400).json({ error: "Cannot follow yourself" });
    }

    // Check if user exists
    const [users] = await pool.execute(
      "SELECT id FROM users WHERE id = ?",
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    // Check if already following
    const [existing] = await pool.execute(
      "SELECT id FROM user_follows WHERE follower_id = ? AND following_id = ?",
      [followerId, userId]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Already following this user" });
    }

    // Create follow relationship
    await pool.execute(
      "INSERT INTO user_follows (follower_id, following_id) VALUES (?, ?)",
      [followerId, userId]
    );
    await createNotification(
      userId,
      "follow",
      followerId,
      "user",
      "New follower",
      `${req.user.name} started following you.`,
      followerId,
    );

    res.json({ success: true, message: "User followed successfully" });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/users/:userId/follow - Unfollow a user
router.delete("/:userId/follow", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const followerId = req.user.id;

    await pool.execute(
      "DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?",
      [followerId, userId]
    );

    res.json({ success: true, message: "User unfollowed successfully" });
  } catch (error) {
    next(error);
  }
});

// GET /api/users/:userId/followers - Get followers of a user
router.get("/:userId/followers", async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const [followers] = await pool.execute(
      `SELECT 
        u.id,
        u.name,
        u.avatar_url,
        u.bio,
        u.trading_focus,
        COALESCE(us.follower_count, 0) as follower_count
       FROM user_follows uf
       JOIN users u ON uf.follower_id = u.id
       LEFT JOIN user_stats us ON u.id = us.user_id
       WHERE uf.following_id = ?
       ORDER BY uf.created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), parseInt(offset)]
    );

    const [[countResult]] = await pool.execute(
      "SELECT COUNT(*) as count FROM user_follows WHERE following_id = ?",
      [userId]
    );

    res.json({
      followers,
      total: countResult.count,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/users/:userId/following - Get users that a user is following
router.get("/:userId/following", async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const [following] = await pool.execute(
      `SELECT 
        u.id,
        u.name,
        u.avatar_url,
        u.bio,
        u.trading_focus,
        COALESCE(us.follower_count, 0) as follower_count
       FROM user_follows uf
       JOIN users u ON uf.following_id = u.id
       LEFT JOIN user_stats us ON u.id = us.user_id
       WHERE uf.follower_id = ?
       ORDER BY uf.created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), parseInt(offset)]
    );

    const [[countResult]] = await pool.execute(
      "SELECT COUNT(*) as count FROM user_follows WHERE follower_id = ?",
      [userId]
    );

    res.json({
      following,
      total: countResult.count,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/users/suggestions/discover - Get suggested users to follow
router.get("/suggestions/discover", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { limit = 10 } = req.query;

    // Get users that followers of your followers are following (but you don't)
    const [suggestions] = await pool.execute(
      `SELECT 
        u.id,
        u.name,
        u.avatar_url,
        u.bio,
        u.trading_focus,
        u.experience_level,
        COALESCE(us.follower_count, 0) as follower_count,
        COALESCE(us.post_count, 0) as post_count
       FROM users u
       LEFT JOIN user_stats us ON u.id = us.user_id
       WHERE u.id != ?
       AND u.id NOT IN (
         SELECT following_id FROM user_follows WHERE follower_id = ?
       )
       AND u.id IN (
         SELECT DISTINCT uf2.following_id
         FROM user_follows uf1
         JOIN user_follows uf2 ON uf1.following_id = uf2.follower_id
         WHERE uf1.follower_id = ?
       )
       ORDER BY us.follower_count DESC
       LIMIT ?`,
      [userId, userId, userId, parseInt(limit)]
    );

    res.json({ suggestions });
  } catch (error) {
    next(error);
  }
});

// GET /api/users/:userId/insights - Get user insights and contributions
router.get("/:userId/insights", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (!/^\d{1,20}$/.test(userId)) {
      res.status(400).json({ error: "A valid user ID is required." });
      return;
    }
    if (String(req.user.id) !== userId && req.user.role !== "admin") {
      res.status(403).json({ error: "You cannot access another user's insights." });
      return;
    }

    // Get user stats
    const [stats] = await pool.execute(
      `SELECT 
        post_count,
        comment_count,
        reaction_count,
        helpful_posts,
        follower_count,
        following_count,
        last_active_at
       FROM user_stats
       WHERE user_id = ?`,
      [userId]
    );

    if (stats.length === 0) {
      return res.json({
        insights: {
          total_engagement: 0,
          contribution_score: 0,
          most_used_post_type: null,
          average_reactions: 0,
          helpful_ratio: 0
        }
      });
    }

    const stat = stats[0];

    // Get post type distribution
    const [postTypes] = await pool.execute(
      `SELECT post_type, COUNT(*) as count
       FROM posts
       WHERE user_id = ?
       GROUP BY post_type
       ORDER BY count DESC
       LIMIT 1`,
      [userId]
    );

    // Calculate metrics
    const totalEngagement = stat.post_count + stat.comment_count + stat.reaction_count;
    const contributionScore = (stat.post_count * 10) + (stat.comment_count * 5) + (stat.reaction_count * 1);
    const averageReactions = stat.post_count > 0 ? Math.round(stat.reaction_count / stat.post_count) : 0;
    const helpfulRatio = stat.post_count > 0 ? Math.round((stat.helpful_posts / stat.post_count) * 100) : 0;

    res.json({
      insights: {
        total_engagement: totalEngagement,
        contribution_score: contributionScore,
        most_used_post_type: postTypes.length > 0 ? postTypes[0].post_type : null,
        average_reactions: averageReactions,
        helpful_ratio: helpfulRatio,
        stats: stat
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
