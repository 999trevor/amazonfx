import { Router } from "express";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();

router.get("/", async (req, res, next) => {
  const pagination = parseLimitOffset(req.query, { defaultLimit: 20, maxLimit: 50 });
  if ("error" in pagination) {
    res.status(400).json({ error: pagination.error });
    return;
  }
  try {
    const [courses] = await pool.execute(
      `SELECT id, title, description, level, estimated_minutes, price, currency, is_free, created_at
       FROM courses
       WHERE status = 'published'
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [pagination.limit + 1, pagination.offset],
    );
    const hasMore = courses.length > pagination.limit;
    res.json({
      courses: hasMore ? courses.slice(0, pagination.limit) : courses,
      pagination: { limit: pagination.limit, offset: pagination.offset, has_more: hasMore },
    });
  } catch (error) {
    next(error);
  }
});

// Get user's enrolled courses
router.get("/enrolled", requireUser, async (req, res, next) => {
  try {
    const [enrollments] = await pool.execute(
      `SELECT c.id, c.title, c.description, c.level, c.estimated_minutes, 
              c.price, c.currency, c.is_free,
              ce.enrolled_at, ce.completed_at, ce.payment_status, ce.payment_amount
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.user_id = ?
       ORDER BY ce.enrolled_at DESC`,
      [req.user.id]
    );
    res.json({ enrollments });
  } catch (error) {
    next(error);
  }
});

// Get course details with lessons (for enrolled users)
router.get("/:courseId/lessons", requireUser, async (req, res, next) => {
  try {
    const courseId = parseInt(req.params.courseId);
    const userId = req.user.id;

    // Check if user is enrolled in this course
    const [enrollment] = await pool.execute(
      `SELECT completed_at FROM course_enrollments
       WHERE user_id = ? AND course_id = ?
         AND enrollment_status = 'active'
         AND payment_status IN ('free', 'completed')`,
      [userId, courseId]
    );

    if (enrollment.length === 0) {
      return res.status(403).json({ error: "Not enrolled in this course" });
    }

    // Get course details
    const [[course]] = await pool.execute(
      `SELECT id, title, description, level, estimated_minutes, price, is_free
       FROM courses WHERE id = ? AND status = 'published'`,
      [courseId]
    );

    if (!course) {
      return res.status(404).json({ error: "Course not found" });
    }

    // Get lessons
    const [lessons] = await pool.execute(
      `SELECT id, title, content, position, estimated_minutes
       FROM lessons WHERE course_id = ?
       ORDER BY position ASC`,
      [courseId]
    );

    res.json({ course, lessons, completed: Boolean(enrollment[0].completed_at) });
  } catch (error) {
    next(error);
  }
});

// Enroll in a course
router.post("/:courseId/enroll", requireUser, async (req, res, next) => {
  try {
    const { courseId } = req.params;
    
    // Check if course exists
    const [courses] = await pool.execute(
      `SELECT id, price, is_free FROM courses WHERE id = ? AND status = 'published'`,
      [courseId]
    );
    
    if (courses.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }
    
    const course = courses[0];

    if (!course.is_free && Number(course.price) > 0) {
      return res.status(503).json({
        error: "Paid enrollment is unavailable until secure payment processing is configured.",
      });
    }
    
    // Check if already enrolled
    const [existing] = await pool.execute(
      `SELECT user_id FROM course_enrollments WHERE user_id = ? AND course_id = ?`,
      [req.user.id, courseId]
    );
    
    if (existing.length > 0) {
      return res.status(400).json({ error: "Already enrolled in this course" });
    }
    
    // Enroll user
    await pool.execute(
      `INSERT INTO course_enrollments 
       (user_id, course_id, payment_status, payment_amount, payment_method, transaction_id) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, courseId, 'free', null, null, null]
    );
    
    res.json({ 
      success: true, 
      message: "Successfully enrolled in course",
      paymentStatus: "free"
    });
  } catch (error) {
    next(error);
  }
});

// Mark course as completed
router.post("/:courseId/complete", requireUser, async (req, res, next) => {
  try {
    const { courseId } = req.params;
    
    const [result] = await pool.execute(
      `UPDATE course_enrollments 
       SET completed_at = CURRENT_TIMESTAMP 
       WHERE user_id = ? AND course_id = ? AND completed_at IS NULL
         AND enrollment_status = 'active'
         AND payment_status IN ('free', 'completed')`,
      [req.user.id, courseId]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Enrollment not found or already completed" });
    }
    
    res.json({ 
      success: true, 
      message: "Course marked as completed" 
    });
  } catch (error) {
    next(error);
  }
});

export default router;
