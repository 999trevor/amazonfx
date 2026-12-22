import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";

const router = Router();

// ============================================
// TRENDING CONTENT
// ============================================

// GET /api/analytics/trending - Get trending content
router.get("/trending", requireUser, async (req, res, next) => {
  try {
    const { time_window = "24h", limit = 20 } = req.query;

    // Validate time window
    if (!["24h", "7d", "30d"].includes(time_window)) {
      return res.status(400).json({ error: "Invalid time_window" });
    }

    try {
      const [trending] = await pool.execute(
        `SELECT * FROM trending_content 
         WHERE time_window = ?
         ORDER BY trending_rank ASC
         LIMIT ?`,
        [time_window, parseInt(limit)]
      );

      res.json({ trending_content: trending });
    } catch (error) {
      // Table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        res.json({ trending_content: [] });
      } else {
        throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

// GET /api/analytics/trending/threads - Get trending threads
router.get("/trending/threads", requireUser, async (req, res, next) => {
  try {
    const { limit = 20 } = req.query;

    try {
      const [threads] = await pool.execute(
        `SELECT * FROM trending_threads_24h LIMIT ?`,
        [parseInt(limit)]
      );
      res.json({ trending_threads: threads });
    } catch (error) {
      // Table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        res.json({ trending_threads: [] });
      } else {
        throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

// GET /api/analytics/trending/topics - Get trending topics
router.get("/trending/topics", requireUser, async (req, res, next) => {
  try {
    const { limit = 20 } = req.query;

    try {
      const [topics] = await pool.execute(
        `SELECT * FROM popular_topics LIMIT ?`,
        [parseInt(limit)]
      );
      res.json({ trending_topics: topics });
    } catch (error) {
      // Table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        res.json({ trending_topics: [] });
      } else {
        throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

// ============================================
// USER ANALYTICS
// ============================================

// GET /api/analytics/users/:userId - Get user analytics
router.get("/users/:userId", requireUser, async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (!/^\d{1,20}$/.test(userId)) {
      res.status(400).json({ error: "A valid user ID is required." });
      return;
    }
    if (String(req.user.id) !== userId && req.user.role !== "admin") {
      res.status(403).json({ error: "You cannot access another user's analytics." });
      return;
    }

    // Get engagement
    const [engagement] = await pool.execute(
      `SELECT * FROM user_engagement WHERE user_id = ?`,
      [userId]
    );

    // Get recent activity
    const [threads] = await pool.execute(
      `SELECT COUNT(*) as count FROM discussion_threads WHERE created_by = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      [userId]
    );

    const [replies] = await pool.execute(
      `SELECT COUNT(*) as count FROM discussion_replies WHERE user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      [userId]
    );

    const [followers] = await pool.execute(
      `SELECT COUNT(*) as count FROM user_follows WHERE followed_user_id = ?`,
      [userId]
    );

    const [following] = await pool.execute(
      `SELECT COUNT(*) as count FROM user_follows WHERE follower_user_id = ?`,
      [userId]
    );

    res.json({
      engagement: engagement[0] || null,
      recent_activity: {
        threads_30d: threads[0].count,
        replies_30d: replies[0].count,
      },
      followers: followers[0].count,
      following: following[0].count,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/analytics/active-users - Get anonymized activity totals
router.get("/active-users", requireUser, async (req, res, next) => {
  try {
    try {
      const [[activity]] = await pool.execute(
        `SELECT COUNT(*) AS active_users,
                COALESCE(SUM(threads_created), 0) AS threads_created,
                COALESCE(SUM(replies_created), 0) AS replies_created,
                COALESCE(SUM(messages_sent), 0) AS messages_sent
         FROM active_users_24h`,
      );

      res.json({ active_users: activity.active_users, activity });
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE') {
        res.json({
          active_users: 0,
          activity: {
            active_users: 0,
            threads_created: 0,
            replies_created: 0,
            messages_sent: 0,
          },
        });
      } else {
        throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

// ============================================
// COMMUNITY METRICS
// ============================================

// GET /api/analytics/community/metrics - Get community metrics
router.get("/community/metrics", requireUser, async (req, res, next) => {
  try {
    // Total users
    const [[totalUsers]] = await pool.execute(
      `SELECT COUNT(*) as count FROM users WHERE deleted_at IS NULL`
    );

    // Active users (30d)
    const [[activeUsers]] = await pool.execute(
      `SELECT COUNT(DISTINCT user_id) as count FROM user_engagement 
       WHERE last_activity_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`
    );

    // Total threads
    const [[totalThreads]] = await pool.execute(
      `SELECT COUNT(*) as count FROM discussion_threads`
    );

    // Total replies
    const [[totalReplies]] = await pool.execute(
      `SELECT COUNT(*) as count FROM discussion_replies`
    );

    // Average engagement
    const [[avgEngagement]] = await pool.execute(
      `SELECT AVG(engagement_score) as avg FROM user_engagement`
    );

    // Total badges
    const [[totalBadges]] = await pool.execute(
      `SELECT COUNT(*) as count FROM user_badges`
    );

    res.json({
      total_users: totalUsers.count,
      active_users_30d: activeUsers.count,
      total_threads: totalThreads.count,
      total_replies: totalReplies.count,
      avg_engagement_score: avgEngagement.avg || 0,
      total_badges_earned: totalBadges.count,
      activity_rate: ((activeUsers.count / totalUsers.count) * 100).toFixed(2) + "%",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/analytics/community/health - Get community health
router.get("/community/health", requireUser, async (req, res, next) => {
  try {
    // Get latest health record
    const [health] = await pool.execute(
      `SELECT * FROM community_health ORDER BY health_date DESC LIMIT 1`
    );

    if (health.length === 0) {
      // Return default/calculated health
      const [[reports]] = await pool.execute(
        `SELECT COUNT(*) as count FROM moderation_reports WHERE created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)`
      );

      const [[resolved]] = await pool.execute(
        `SELECT COUNT(*) as count FROM moderation_reports 
         WHERE status = 'resolved' AND reviewed_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)`
      );

      const [[warnings]] = await pool.execute(
        `SELECT COUNT(*) as count FROM user_warnings WHERE is_active = TRUE`
      );

      const healthScore = Math.max(0, 100 - warnings.count * 5 - reports.count + resolved.count * 2);

      return res.json({
        health_date: new Date().toISOString().split("T")[0],
        health_score: Math.min(100, Math.max(0, healthScore)),
        moderation_cases_24h: reports.count,
        resolved_reports_24h: resolved.count,
        active_warnings: warnings.count,
        status: healthScore > 80 ? "excellent" : healthScore > 60 ? "good" : "needs_attention",
      });
    }

    res.json({
      ...health[0],
      status: health[0].health_score > 80 ? "excellent" : health[0].health_score > 60 ? "good" : "needs_attention",
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// ENGAGEMENT TIMELINE
// ============================================

// GET /api/analytics/timeline - Get engagement timeline
router.get("/timeline", requireUser, async (req, res, next) => {
  try {
    const { days = 30 } = req.query;

    try {
      const [timeline] = await pool.execute(
        `SELECT 
          activity_date,
          threads_posted,
          replies_posted,
          messages_sent,
          active_users,
          daily_engagement
         FROM community_engagement_timeline
         ORDER BY activity_date DESC
         LIMIT ?`,
        [parseInt(days)]
      );

      res.json({ timeline: timeline.reverse() });
    } catch (error) {
      // Table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        res.json({ timeline: [] });
      } else {
        throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

// ============================================
// RECOMMENDATIONS
// ============================================

// GET /api/analytics/recommendations/users - Get user recommendations
router.get("/recommendations/users", requireUser, async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    const userId = req.user.id;

    const [recommendations] = await pool.execute(
      `SELECT ur.*, u.public_id as recommended_name
       FROM user_recommendations ur
       JOIN users u ON ur.recommended_user_id = u.id
       WHERE ur.user_id = ?
       ORDER BY ur.score DESC
       LIMIT ?`,
      [userId, parseInt(limit)]
    );

    res.json({ recommendations });
  } catch (error) {
    next(error);
  }
});

// GET /api/analytics/recommendations/content - Get content recommendations
router.get("/recommendations/content", requireUser, async (req, res, next) => {
  try {
    const { limit = 20 } = req.query;
    const userId = req.user.id;

    const [recommendations] = await pool.execute(
      `SELECT * FROM content_recommendations
       WHERE user_id = ?
       ORDER BY recommendation_score DESC
       LIMIT ?`,
      [userId, parseInt(limit)]
    );

    res.json({ recommendations });
  } catch (error) {
    next(error);
  }
});

// POST /api/analytics/recommendations/users/:id/click - Track recommendation click
router.post("/recommendations/users/:id/click", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;

    await pool.execute(
      `UPDATE user_recommendations SET clicked_at = NOW() WHERE id = ? AND user_id = ?`,
      [id, req.user.id]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// POST /api/analytics/recommendations/content/:id/click - Track content recommendation click
router.post("/recommendations/content/:id/click", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;

    await pool.execute(
      `UPDATE content_recommendations SET clicked_at = NOW() WHERE id = ? AND user_id = ?`,
      [id, req.user.id]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// ============================================
// INSIGHTS (ADMIN)
// ============================================

// GET /api/analytics/insights - Get analytics insights (admin only)
router.get("/insights", requireUser, async (req, res, next) => {
  try {
    // Check admin
    const [users] = await pool.execute(
      "SELECT role FROM users WHERE id = ?",
      [req.user.id]
    );

    if (users.length === 0 || users[0].role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    // Growth metrics
    const [[userGrowth]] = await pool.execute(
      `SELECT 
        COUNT(CASE WHEN created_at > DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as new_users_7d,
        COUNT(CASE WHEN created_at > DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 END) as new_users_30d
       FROM users WHERE deleted_at IS NULL`
    );

    // Engagement trends
    const [[engagementTrend]] = await pool.execute(
      `SELECT 
        AVG(CASE WHEN updated_at > DATE_SUB(NOW(), INTERVAL 7 DAY) THEN engagement_score ELSE 0 END) as avg_engagement_7d,
        AVG(CASE WHEN updated_at > DATE_SUB(NOW(), INTERVAL 30 DAY) THEN engagement_score ELSE 0 END) as avg_engagement_30d
       FROM user_engagement`
    );

    // Moderation trends
    const [[moderation]] = await pool.execute(
      `SELECT 
        COUNT(CASE WHEN created_at > DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as reports_7d,
        COUNT(CASE WHEN action_taken != 'none' AND reviewed_at > DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as actions_taken_7d
       FROM moderation_reports`
    );

    res.json({
      user_growth: userGrowth,
      engagement_trends: engagementTrend,
      moderation_stats: moderation,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
