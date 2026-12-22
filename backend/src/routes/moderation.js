import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { publishChatMessageRemoval } from "../community-chat.js";

const router = Router();

// Helper to check admin status
async function checkAdmin(userId) {
  const [users] = await pool.execute(
    "SELECT role FROM users WHERE id = ?",
    [userId]
  );
  return users.length > 0 && users[0].role === "admin";
}

// ============================================
// REPORT MANAGEMENT
// ============================================

// GET /api/moderation/reports - List all reports
router.get("/reports", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { status = "pending", limit = 20, offset = 0 } = req.query;

    const [reports] = await pool.execute(
      `SELECT 
        mr.id,
        mr.reportable_type,
        mr.reportable_id,
        mr.reported_by,
        u1.name as reported_by_name,
        mr.reason,
        mr.description,
        mr.status,
        mr.created_at,
        mr.reviewed_at,
        COALESCE(mq.priority, 'medium') as priority
       FROM moderation_reports mr
       JOIN users u1 ON mr.reported_by = u1.id
       LEFT JOIN moderation_queue mq ON mr.id = mq.report_id
       WHERE mr.status = ? OR ? = 'all'
       ORDER BY CASE 
         WHEN COALESCE(mq.priority, 'medium') = 'urgent' THEN 1
         WHEN COALESCE(mq.priority, 'medium') = 'high' THEN 2
         WHEN COALESCE(mq.priority, 'medium') = 'medium' THEN 3
         ELSE 4
       END, mr.created_at DESC
       LIMIT ? OFFSET ?`,
      [status, status, parseInt(limit), parseInt(offset)]
    );

    res.json({ reports });
  } catch (error) {
    next(error);
  }
});

// POST /api/moderation/reports - Create report (user submits)
router.post("/reports", requireUser, async (req, res, next) => {
  try {
    const { reportable_type, reportable_id, reason, description } = req.body;
    let reportableId = reportable_id;

    // Validate enum values
    const validTypes = ['post', 'comment', 'user', 'thread', 'reply', 'message', 'chat_message'];
    const validReasons = ['spam', 'misleading', 'inappropriate', 'scam', 'harassment', 'other'];

    if (!validTypes.includes(reportable_type)) {
      return res.status(400).json({ error: "Invalid reportable_type" });
    }

    if (!validReasons.includes(reason)) {
      return res.status(400).json({ error: "Invalid reason" });
    }

    if (reportable_type === "chat_message") {
      const messageId = typeof reportable_id === "number" && Number.isSafeInteger(reportable_id)
        ? String(reportable_id)
        : reportable_id;
      if (
        typeof messageId !== "string" ||
        !/^[1-9]\d{0,19}$/.test(messageId) ||
        BigInt(messageId) > 18_446_744_073_709_551_615n
      ) {
        return res.status(400).json({ error: "Invalid chat message ID." });
      }
      const [[message]] = await pool.execute(
        "SELECT id, sender_id FROM community_chat_messages WHERE id = ? AND moderation_status = 'approved'",
        [messageId],
      );
      if (!message) return res.status(404).json({ error: "Reported chat message not found." });
      if (String(message.sender_id) === String(req.user.id)) {
        return res.status(400).json({ error: "You cannot report your own chat message." });
      }
      reportableId = messageId;
    }

    // Check for duplicate reports from same user
    const [existing] = await pool.execute(
      `SELECT id FROM moderation_reports 
       WHERE reportable_type = ? AND reportable_id = ? AND reported_by = ? AND status IN ('pending', 'reviewing')`,
      [reportable_type, reportableId, req.user.id]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "You have already reported this content" });
    }

    const [result] = await pool.execute(
      `INSERT INTO moderation_reports (reportable_type, reportable_id, reported_by, reason, description)
       VALUES (?, ?, ?, ?, ?)`,
      [reportable_type, reportableId, req.user.id, reason, description || null]
    );

    res.json({
      success: true,
      reportId: result.insertId,
      message: "Content reported successfully"
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/moderation/reports/:id - Get report details
router.get("/reports/:id", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const [reports] = await pool.execute(
      `SELECT * FROM moderation_reports WHERE id = ?`,
      [req.params.id]
    );

    if (reports.length === 0) {
      return res.status(404).json({ error: "Report not found" });
    }

    res.json({ report: reports[0] });
  } catch (error) {
    next(error);
  }
});

// POST /api/moderation/reports/:id/review - Review report and take action
router.post("/reports/:id/review", requireUser, async (req, res, next) => {
  let connection;
  let transactionStarted = false;
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { id } = req.params;
    const { action_taken, action_details, notes } = req.body;
    const reportId = Number(id);
    if (!Number.isSafeInteger(reportId) || reportId < 1) {
      return res.status(400).json({ error: "Invalid report ID" });
    }

    const validActions = ['warning', 'hide', 'delete', 'ban', 'none'];
    if (!validActions.includes(action_taken)) {
      return res.status(400).json({ error: "Invalid action_taken" });
    }

    if (action_details != null && typeof action_details !== "string") {
      return res.status(400).json({ error: "action_details must be text" });
    }
    if (notes != null && typeof notes !== "string") {
      return res.status(400).json({ error: "notes must be text" });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [reports] = await connection.execute(
      `SELECT id, reportable_type, reportable_id, reason, status
       FROM moderation_reports WHERE id = ? FOR UPDATE`,
      [reportId],
    );
    const report = reports[0];
    if (!report) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ error: "Report not found" });
    }
    if (!["pending", "reviewing"].includes(report.status)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ error: "Report has already been reviewed" });
    }

    const targets = {
      post: ["posts", "user_id"],
      comment: ["post_comments", "user_id"],
      user: ["users", "id"],
      thread: ["discussion_threads", "created_by"],
      reply: ["discussion_replies", "user_id"],
      message: ["direct_messages", "sender_id"],
      chat_message: ["community_chat_messages", "sender_id"],
    };
    const target = targets[report.reportable_type];
    if (!target) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ error: "Unsupported report target" });
    }
    const [[targetRow]] = await connection.execute(
      `SELECT id, ${target[1]} AS target_user_id FROM ${target[0]} WHERE id = ? FOR UPDATE`,
      [report.reportable_id],
    );
    if (!targetRow) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ error: "Reported content or user not found" });
    }

    const targetUserId = targetRow.target_user_id;
    let auditAction = "report_reviewed";
    if (action_taken === "hide") {
      if (report.reportable_type === "post") {
        await connection.execute(
          "UPDATE posts SET is_reported = TRUE WHERE id = ?",
          [report.reportable_id],
        );
      } else if (["comment", "thread", "reply"].includes(report.reportable_type)) {
        auditAction = "content_hidden";
      } else if (report.reportable_type === "chat_message") {
        await connection.execute(
          "UPDATE community_chat_messages SET moderation_status = 'hidden' WHERE id = ?",
          [report.reportable_id],
        );
        auditAction = "content_hidden";
      } else {
        await connection.rollback();
        transactionStarted = false;
        return res.status(400).json({ error: "Hide is not supported for this report type" });
      }
    } else if (action_taken === "delete") {
      if (report.reportable_type === "user") {
        await connection.rollback();
        transactionStarted = false;
        return res.status(400).json({ error: "User accounts cannot be deleted through report review" });
      }
      await connection.execute(
        `DELETE FROM ${target[0]} WHERE id = ?`,
        [report.reportable_id],
      );
      auditAction = "content_deleted";
    } else if (action_taken === "warning") {
      await connection.execute(
        `INSERT INTO user_warnings (user_id, warning_type, reason, issued_by)
         VALUES (?, 'formal', ?, ?)`,
        [targetUserId, action_details?.trim() || report.reason, req.user.id],
      );
      auditAction = "user_warned";
    } else if (action_taken === "ban") {
      await connection.execute(
        `INSERT INTO user_post_bans (user_id, banned_by, reason, expires_at)
         VALUES (?, ?, ?, NULL)
         ON DUPLICATE KEY UPDATE banned_by = VALUES(banned_by),
           reason = VALUES(reason), banned_at = NOW(), expires_at = NULL`,
        [targetUserId, req.user.id, (action_details?.trim() || report.reason).slice(0, 255)],
      );
      auditAction = "user_banned";
    }

    const [updateResult] = await connection.execute(
      `UPDATE moderation_reports
       SET status = 'resolved', reviewed_by = ?, reviewed_at = NOW(),
           action_taken = ?, action_details = ?, notes = ?
       WHERE id = ? AND status IN ('pending', 'reviewing')`,
      [req.user.id, action_taken, action_details?.trim() || null, notes?.trim() || null, reportId],
    );
    if (updateResult.affectedRows !== 1) {
      throw new Error("Report status changed before the review could be completed");
    }

    const description = [`Action taken: ${action_taken}`, action_details?.trim(), notes?.trim()]
      .filter(Boolean)
      .join("; ");
    await connection.execute(
      `INSERT INTO moderation_audit_log
       (action_type, moderator_id, report_id, target_user_id, description)
       VALUES (?, ?, ?, ?, ?)`,
      [auditAction, req.user.id, reportId, targetUserId || null, description],
    );
    await connection.commit();
    transactionStarted = false;

    if (
      report.reportable_type === "chat_message" &&
      ["hide", "delete"].includes(action_taken)
    ) {
      publishChatMessageRemoval(report.reportable_id);
    }
    res.json({ success: true, message: "Report reviewed" });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        error.rollbackError = rollbackError;
      }
    }
    next(error);
  } finally {
    connection?.release();
  }
});

// POST /api/moderation/reports/:id/dismiss - Dismiss report
router.post("/reports/:id/dismiss", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { id } = req.params;

    await pool.execute(
      `UPDATE moderation_reports 
       SET status = 'dismissed', reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [req.user.id, id]
    );

    res.json({ success: true, message: "Report dismissed" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// USER WARNINGS
// ============================================

// GET /api/moderation/users/:userId/warnings - Get user's warnings
router.get("/users/:userId/warnings", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { userId } = req.params;

    const [warnings] = await pool.execute(
      `SELECT * FROM user_warnings 
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [userId]
    );

    res.json({ warnings });
  } catch (error) {
    next(error);
  }
});

// POST /api/moderation/users/:userId/warn - Issue warning
router.post("/users/:userId/warn", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { userId } = req.params;
    const { warning_type, reason, expires_at } = req.body;

    // Validate warning_type
    const validTypes = ['verbal', 'formal', 'suspension', 'ban'];
    if (!validTypes.includes(warning_type)) {
      return res.status(400).json({ error: "Invalid warning_type" });
    }

    const [result] = await pool.execute(
      `INSERT INTO user_warnings (user_id, warning_type, reason, issued_by, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, warning_type, reason, req.user.id, expires_at || null]
    );

    // Log action
    await pool.execute(
      `INSERT INTO moderation_audit_log (action_type, moderator_id, warning_id, target_user_id, description)
       VALUES ('user_warned', ?, ?, ?, ?)`,
      [req.user.id, result.insertId, userId, `Warning: ${warning_type}`]
    );

    res.json({
      success: true,
      warningId: result.insertId,
      message: "Warning issued"
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/moderation/warnings/:id/appeal - Appeal warning
router.post("/warnings/:id/appeal", requireUser, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { appeal_reason } = req.body;

    // Check ownership
    const [warnings] = await pool.execute(
      "SELECT user_id FROM user_warnings WHERE id = ?",
      [id]
    );

    if (warnings.length === 0) {
      return res.status(404).json({ error: "Warning not found" });
    }

    if (warnings[0].user_id !== req.user.id) {
      return res.status(403).json({ error: "Cannot appeal other user's warnings" });
    }

    await pool.execute(
      `UPDATE user_warnings 
       SET appeal_reason = ?, appealed_at = NOW()
       WHERE id = ?`,
      [appeal_reason, id]
    );

    res.json({ success: true, message: "Appeal submitted" });
  } catch (error) {
    next(error);
  }
});

// ============================================
// MODERATION STATISTICS
// ============================================

// GET /api/moderation/stats - Get moderation statistics
router.get("/stats", requireUser, async (req, res, next) => {
  try {
    const isAdmin = await checkAdmin(req.user.id);
    if (!isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    // Pending reports
    const [[pending]] = await pool.execute(
      "SELECT COUNT(*) as count FROM moderation_reports WHERE status = 'pending'"
    );

    // Active warnings
    const [[activeWarnings]] = await pool.execute(
      "SELECT COUNT(*) as count FROM user_warnings WHERE is_active = TRUE"
    );

    // Reports by reason (last 30 days)
    const [reportsByReason] = await pool.execute(
      `SELECT reason, COUNT(*) as count FROM moderation_reports 
       WHERE created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
       GROUP BY reason
       ORDER BY count DESC`
    );

    // Reports by type (last 30 days)
    const [reportsByType] = await pool.execute(
      `SELECT reportable_type, COUNT(*) as count FROM moderation_reports 
       WHERE created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
       GROUP BY reportable_type
       ORDER BY count DESC`
    );

    res.json({
      pending_reports: pending.count,
      active_warnings: activeWarnings.count,
      reports_by_reason: reportsByReason,
      reports_by_type: reportsByType
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// COMMUNITY GUIDELINES
// ============================================

// POST /api/moderation/guidelines/accept - Accept community guidelines
router.post("/guidelines/accept", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { guidelines_version = 1 } = req.body;

    await pool.execute(
      `INSERT INTO community_guidelines_acceptance (user_id, guidelines_version)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE accepted_at = NOW()`,
      [userId, guidelines_version]
    );

    res.json({ success: true, message: "Guidelines accepted" });
  } catch (error) {
    next(error);
  }
});

// GET /api/moderation/guidelines/accepted - Check if user accepted guidelines
router.get("/guidelines/accepted", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [acceptance] = await pool.execute(
      `SELECT * FROM community_guidelines_acceptance WHERE user_id = ?`,
      [userId]
    );

    res.json({
      accepted: acceptance.length > 0,
      guidelines_version: acceptance.length > 0 ? acceptance[0].guidelines_version : 0,
      accepted_at: acceptance.length > 0 ? acceptance[0].accepted_at : null
    });
  } catch (error) {
    next(error);
  }
});

export default router;
