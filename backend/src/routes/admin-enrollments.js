import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";

const router = Router();

router.use(requireUser, requireAdmin);

// ==================== ENROLLMENT MANAGEMENT ====================

// Get enrollments for a course
router.get("/course/:courseId", async (req, res, next) => {
  try {
    const courseId = parseInt(req.params.courseId);
    const { status, search, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT 
        ce.user_id, ce.course_id, ce.enrolled_at, ce.completed_at,
        ce.progress_percent, ce.last_accessed_at, ce.payment_status,
        ce.payment_amount, ce.enrollment_status, ce.certificate_earned,
        ce.certificate_issued_at,
        u.name, u.email, u.created_at as user_joined_at
      FROM course_enrollments ce
      JOIN users u ON ce.user_id = u.id
      WHERE ce.course_id = ?
    `;

    const params = [courseId];

    if (status) {
      query += ` AND ce.enrollment_status = ?`;
      params.push(status);
    }

    if (search) {
      query += ` AND (u.name LIKE ? OR u.email LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY ce.enrolled_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), offset);

    const [enrollments] = await pool.query(query, params);

    // Get total count
    let countQuery = `
      SELECT COUNT(*) as total FROM course_enrollments ce
      WHERE ce.course_id = ?
    `;
    const countParams = [courseId];

    if (status) {
      countQuery += ` AND ce.enrollment_status = ?`;
      countParams.push(status);
    }

    if (search) {
      countQuery += ` AND (SELECT name FROM users WHERE id = ce.user_id) LIKE ? 
                   OR (SELECT email FROM users WHERE id = ce.user_id) LIKE ?`;
      countParams.push(`%${search}%`, `%${search}%`);
    }

    const [[{ total }]] = await pool.execute(countQuery, countParams);

    res.json({
      enrollments,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get single enrollment details with progress
router.get("/user/:userId/course/:courseId", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);

    // Get enrollment
    const [[enrollment]] = await pool.execute(
      `SELECT ce.*, c.title as course_title FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.user_id = ? AND ce.course_id = ?`,
      [userId, courseId]
    );

    if (!enrollment) {
      res.status(404).json({ error: "Enrollment not found." });
      return;
    }

    // Get student progress per lesson
    const [progress] = await pool.execute(
      `SELECT sp.*, l.title as lesson_title FROM student_progress sp
       JOIN lessons l ON sp.lesson_id = l.id
       WHERE sp.user_id = ? AND sp.course_id = ?
       ORDER BY l.position ASC`,
      [userId, courseId]
    );

    // Get quiz attempts and scores
    const [quizAttempts] = await pool.execute(
      `SELECT qa.*, q.title as quiz_title, qa.score, qa.percentage
       FROM quiz_attempts qa
       JOIN quizzes q ON qa.quiz_id = q.id
       WHERE qa.user_id = ? AND q.course_id = ?
       ORDER BY qa.completed_at DESC`,
      [userId, courseId]
    );

    // Get assignment submissions and grades
    const [submissions] = await pool.execute(
      `SELECT ss.*, a.title as assignment_title, a.max_score
       FROM student_submissions ss
       JOIN assignments a ON ss.assignment_id = a.id
       WHERE ss.user_id = ? AND a.course_id = ?
       ORDER BY ss.submitted_at DESC`,
      [userId, courseId]
    );

    res.json({
      enrollment,
      progress,
      quiz_attempts: quizAttempts,
      submissions,
    });
  } catch (error) {
    next(error);
  }
});

// Approve enrollment (grant access)
router.patch("/:userId/course/:courseId/approve", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);

    const [result] = await pool.execute(
      `UPDATE course_enrollments 
       SET enrollment_status = 'active', last_accessed_at = NOW()
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Enrollment not found." });
      return;
    }

    await logAdminAction(req.user.id, "approve_enrollment", "enrollment", userId, {
      course_id: courseId,
    });

    res.json({ success: true, status: "active" });
  } catch (error) {
    next(error);
  }
});

// Reject enrollment
router.patch("/:userId/course/:courseId/reject", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);
    const { reason } = req.body;

    const [result] = await pool.execute(
      `UPDATE course_enrollments 
       SET enrollment_status = 'dropped'
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Enrollment not found." });
      return;
    }

    await logAdminAction(req.user.id, "reject_enrollment", "enrollment", userId, {
      course_id: courseId,
      reason: reason || "No reason provided",
    });

    res.json({ success: true, status: "dropped" });
  } catch (error) {
    next(error);
  }
});

// Verify payment for enrollment
router.patch("/:userId/course/:courseId/verify-payment", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);

    const [[enrollment]] = await pool.execute(
      `SELECT payment_status FROM course_enrollments
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    if (!enrollment) {
      res.status(404).json({ error: "Enrollment not found." });
      return;
    }

    if (enrollment.payment_status === "free") {
      res.status(400).json({ error: "This is a free course." });
      return;
    }

    const [result] = await pool.execute(
      `UPDATE course_enrollments 
       SET payment_status = 'completed', enrollment_status = 'active'
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    await logAdminAction(req.user.id, "verify_payment", "enrollment", userId, {
      course_id: courseId,
    });

    res.json({ success: true, payment_status: "completed" });
  } catch (error) {
    next(error);
  }
});

// Suspend enrollment
router.patch("/:userId/course/:courseId/suspend", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);

    const [result] = await pool.execute(
      `UPDATE course_enrollments 
       SET enrollment_status = 'suspended'
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Enrollment not found." });
      return;
    }

    await logAdminAction(req.user.id, "suspend_enrollment", "enrollment", userId, {
      course_id: courseId,
    });

    res.json({ success: true, status: "suspended" });
  } catch (error) {
    next(error);
  }
});

// ==================== CERTIFICATES ====================

// Issue certificate to student
router.post("/:userId/course/:courseId/certificate", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);
    const courseId = parseInt(req.params.courseId);
    if (!Number.isSafeInteger(userId) || userId < 1 || !Number.isSafeInteger(courseId) || courseId < 1) {
      res.status(400).json({ error: "Valid user and course IDs are required." });
      return;
    }

    const [[completion]] = await pool.execute(
      `SELECT ce.completed_at, ce.enrollment_status, ce.payment_status,
              COUNT(l.id) AS lesson_count,
              COALESCE(SUM(CASE WHEN sp.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_lessons
       FROM course_enrollments ce
       JOIN courses c ON c.id = ce.course_id
       LEFT JOIN lessons l ON l.course_id = c.id
       LEFT JOIN student_progress sp
         ON sp.user_id = ce.user_id AND sp.course_id = ce.course_id AND sp.lesson_id = l.id
       WHERE ce.user_id = ? AND ce.course_id = ?
       GROUP BY ce.user_id, ce.course_id, ce.completed_at, ce.enrollment_status, ce.payment_status`,
      [userId, courseId],
    );
    if (
      !completion ||
      !completion.completed_at ||
      !["active", "completed"].includes(completion.enrollment_status) ||
      !["free", "completed"].includes(completion.payment_status) ||
      Number(completion.lesson_count) === 0 ||
      Number(completion.completed_lessons) < Number(completion.lesson_count)
    ) {
      res.status(409).json({ error: "The student must complete every lesson in an active, paid enrollment before a certificate can be issued." });
      return;
    }

    // Check if already has certificate
    const [[existing]] = await pool.execute(
      `SELECT id FROM certificates WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    if (existing) {
      res.status(400).json({ error: "Certificate already issued for this course." });
      return;
    }

    // Generate certificate number (CERT-TIMESTAMP-USERID)
    const certificateNumber = `CERT-${Date.now()}-${userId}`;

    const [result] = await pool.execute(
      `INSERT INTO certificates (user_id, course_id, certificate_number, issued_at)
       VALUES (?, ?, ?, NOW())`,
      [userId, courseId, certificateNumber]
    );

    // Update enrollment to mark certificate earned
    await pool.execute(
      `UPDATE course_enrollments 
       SET certificate_earned = TRUE, certificate_issued_at = NOW(), enrollment_status = 'completed'
       WHERE user_id = ? AND course_id = ?`,
      [userId, courseId]
    );

    await logAdminAction(req.user.id, "issue_certificate", "certificate", result.insertId, {
      user_id: userId,
      course_id: courseId,
      certificate_number: certificateNumber,
    });

    res.status(201).json({
      id: result.insertId,
      user_id: userId,
      course_id: courseId,
      certificate_number: certificateNumber,
      issued_at: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

// Get all certificates for a user
router.get("/user/:userId/certificates", async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId);

    const [certificates] = await pool.execute(
      `SELECT ct.*, c.title as course_title
       FROM certificates ct
       JOIN courses c ON ct.course_id = c.id
       WHERE ct.user_id = ?
       ORDER BY ct.issued_at DESC`,
      [userId]
    );

    res.json({ certificates });
  } catch (error) {
    next(error);
  }
});

// ==================== PROGRESS TRACKING ====================

// Get pending enrollments (awaiting payment verification)
router.get("/pending", async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const [pendingEnrollments] = await pool.query(
      `SELECT 
        ce.user_id, ce.course_id, ce.payment_status, ce.payment_amount,
        ce.enrolled_at, u.name, u.email, c.title as course_title
       FROM course_enrollments ce
       JOIN users u ON ce.user_id = u.id
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.payment_status IN ('pending', 'failed')
       AND ce.enrollment_status = 'active'
       ORDER BY ce.enrolled_at ASC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), offset]
    );

    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) as total FROM course_enrollments
       WHERE payment_status IN ('pending', 'failed')
       AND enrollment_status = 'active'`
    );

    res.json({
      enrollments: pendingEnrollments,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get ready-to-issue certificates (completed but not certified)
router.get("/ready-for-certificates", async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const [readyForCerts] = await pool.query(
      `SELECT 
        ce.user_id, ce.course_id, ce.progress_percent, ce.completed_at,
        u.name, u.email, c.title as course_title
       FROM course_enrollments ce
       JOIN users u ON ce.user_id = u.id
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.certificate_earned = FALSE
       AND ce.progress_percent >= 80
       AND ce.completed_at IS NOT NULL
       ORDER BY ce.completed_at ASC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), offset]
    );

    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) as total FROM course_enrollments
       WHERE certificate_earned = FALSE
       AND progress_percent >= 80
       AND completed_at IS NOT NULL`
    );

    res.json({
      enrollments: readyForCerts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get overdue assignments
router.get("/overdue-assignments", async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const [overdueAssignments] = await pool.query(
      `SELECT 
        a.id as assignment_id, a.title as assignment_title, c.title as course_title,
        ss.user_id, u.name as student_name, u.email as student_email,
        a.due_date, DATEDIFF(NOW(), a.due_date) as days_overdue,
        ss.submitted_at, ss.score,
        CASE 
          WHEN ss.id IS NULL THEN 'Not Submitted'
          WHEN ss.score IS NULL THEN 'Submitted - Pending Grade'
          ELSE 'Graded'
        END as status
       FROM assignments a
       JOIN courses c ON a.course_id = c.id
       JOIN course_enrollments ce ON c.id = ce.course_id
       JOIN users u ON ce.user_id = u.id
       LEFT JOIN student_submissions ss ON a.id = ss.assignment_id AND u.id = ss.user_id
       WHERE a.due_date < NOW()
       AND ce.enrollment_status = 'active'
       ORDER BY a.due_date ASC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), offset]
    );

    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) as total FROM assignments a
       WHERE a.due_date < NOW()`
    );

    res.json({
      assignments: overdueAssignments,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
