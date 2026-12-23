import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireUser } from "../auth.js";
import { parseLimitOffset } from "../utils/pagination.js";

const router = Router();
const lessonProgressSchema = z.object({
  status: z.enum(["in_progress", "completed"]),
});

router.get("/", async (req, res, next) => {
  const pagination = parseLimitOffset(req.query, { defaultLimit: 20, maxLimit: 50 });
  if ("error" in pagination) {
    res.status(400).json({ error: pagination.error });
    return;
  }
  try {
    const [courses] = await pool.query(
    `SELECT c.id, c.title, c.description, c.level, c.estimated_minutes,
            c.price, c.currency, c.is_free, c.category,
            COALESCE(NULLIF(c.thumbnail_url, ''), NULLIF(c.cover_image_url, '')) AS thumbnail_url,
            c.is_featured, c.created_at, u.name AS instructor_name
     FROM courses c
     LEFT JOIN users u ON u.id = c.instructor_id
     WHERE c.status = 'published'
     ORDER BY c.is_featured DESC, c.created_at DESC, c.id DESC
       LIMIT ${pagination.limit + 1} OFFSET ${pagination.offset}`,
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
              c.price, c.currency, c.is_free, c.category,
              COALESCE(NULLIF(c.thumbnail_url, ''), NULLIF(c.cover_image_url, '')) AS thumbnail_url,
              c.is_featured, u.name AS instructor_name,
              ce.enrolled_at, ce.completed_at, ce.payment_status, ce.payment_amount,
              (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
              (SELECT COUNT(*) FROM student_progress sp
               WHERE sp.user_id = ce.user_id AND sp.course_id = ce.course_id
                 AND sp.status = 'completed') AS completed_lessons,
              (SELECT sp.lesson_id FROM student_progress sp
               WHERE sp.user_id = ce.user_id AND sp.course_id = ce.course_id
                 AND sp.last_accessed_at IS NOT NULL
               ORDER BY sp.last_accessed_at DESC, sp.updated_at DESC, sp.id DESC
               LIMIT 1) AS last_lesson_id,
              (SELECT l.title FROM student_progress sp
               JOIN lessons l ON l.id = sp.lesson_id
               WHERE sp.user_id = ce.user_id AND sp.course_id = ce.course_id
                 AND sp.last_accessed_at IS NOT NULL
               ORDER BY sp.last_accessed_at DESC, sp.updated_at DESC, sp.id DESC
               LIMIT 1) AS last_lesson_title,
              (SELECT MAX(sp.last_accessed_at) FROM student_progress sp
               WHERE sp.user_id = ce.user_id AND sp.course_id = ce.course_id) AS last_accessed_at
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       LEFT JOIN users u ON u.id = c.instructor_id
       WHERE ce.user_id = ?
       ORDER BY ce.enrolled_at DESC`,
      [req.user.id]
    );
    const [recentQuizResults] = await pool.execute(
      `SELECT qa.id, q.course_id, c.title AS course_title, q.title AS quiz_title,
              qa.score, qa.percentage, qa.completed_at
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN courses c ON c.id = q.course_id
       WHERE qa.user_id = ? AND qa.status = 'completed' AND qa.completed_at IS NOT NULL
       ORDER BY qa.completed_at DESC, qa.id DESC
       LIMIT 5`,
      [req.user.id]
    );
    res.json({ enrollments, recent_quiz_results: recentQuizResults });
  } catch (error) {
    next(error);
  }
});

router.get("/certificates", requireUser, async (req, res, next) => {
  try {
    const [certificates] = await pool.execute(
      `SELECT cert.id, cert.certificate_number, cert.issued_at, cert.expiry_date,
              cert.pdf_url, c.id AS course_id, c.title AS course_title, c.level
       FROM certificates cert
       JOIN courses c ON c.id = cert.course_id
       WHERE cert.user_id = ?
       ORDER BY cert.issued_at DESC, cert.id DESC`,
      [req.user.id],
    );
    res.json({
      certificates: certificates.map((certificate) => ({
        ...certificate,
        student_name: req.user.name,
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/saved", requireUser, async (req, res, next) => {
  try {
    const [courses] = await pool.execute(
      `SELECT c.id, c.title, c.description, c.level, c.estimated_minutes,
              c.price, c.currency, c.is_free, c.category,
              COALESCE(NULLIF(c.thumbnail_url, ''), NULLIF(c.cover_image_url, '')) AS thumbnail_url,
              sc.saved_at
       FROM student_saved_courses sc
       JOIN courses c ON c.id = sc.course_id
       WHERE sc.user_id = ? AND c.status = 'published'
       ORDER BY sc.saved_at DESC`,
      [req.user.id],
    );
    const [lessons] = await pool.execute(
      `SELECT l.id AS lesson_id, l.title AS lesson_title, l.estimated_minutes,
              l.course_id, c.title AS course_title, sl.saved_at
       FROM student_saved_lessons sl
       JOIN lessons l ON l.id = sl.lesson_id
       JOIN courses c ON c.id = l.course_id
       JOIN course_enrollments ce ON ce.course_id = c.id AND ce.user_id = sl.user_id
       WHERE sl.user_id = ? AND c.status = 'published'
         AND ce.enrollment_status = 'active'
         AND ce.payment_status IN ('free', 'completed')
       ORDER BY sl.saved_at DESC`,
      [req.user.id],
    );
    res.json({ courses, lessons });
  } catch (error) {
    next(error);
  }
});

router.get("/:courseId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }

  try {
    const [[course]] = await pool.execute(
      `SELECT c.id, c.title, c.description, c.level, c.estimated_minutes,
              c.price, c.currency, c.is_free, c.category,
              COALESCE(NULLIF(c.thumbnail_url, ''), NULLIF(c.cover_image_url, '')) AS thumbnail_url,
              c.requirements, c.learning_outcomes, c.is_featured,
              u.name AS instructor_name
       FROM courses c
       LEFT JOIN users u ON u.id = c.instructor_id
       WHERE c.id = ? AND c.status = 'published'`,
      [courseId],
    );
    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    const [modules] = await pool.execute(
      `SELECT cm.id, cm.title, cm.description, cm.position,
              l.id AS lesson_id, l.title AS lesson_title,
              l.position AS lesson_position, l.estimated_minutes
       FROM course_modules cm
       LEFT JOIN lessons l ON l.module_id = cm.id
       WHERE cm.course_id = ?
       ORDER BY cm.position, cm.id, l.position, l.id`,
      [courseId],
    );
    const moduleMap = new Map();
    for (const row of modules) {
      if (!moduleMap.has(row.id)) {
        moduleMap.set(row.id, {
          id: row.id,
          title: row.title,
          description: row.description,
          position: row.position,
          lessons: [],
        });
      }
      if (row.lesson_id != null) {
        moduleMap.get(row.id).lessons.push({
          id: row.lesson_id,
          title: row.lesson_title,
          position: row.lesson_position,
          estimated_minutes: row.estimated_minutes,
        });
      }
    }
    res.json({ course, modules: [...moduleMap.values()] });
  } catch (error) {
    next(error);
  }
});

router.put("/:courseId/saved", requireUser, async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }

  try {
    const [[course]] = await pool.execute(
      "SELECT id FROM courses WHERE id = ? AND status = 'published'",
      [courseId],
    );
    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }
    await pool.execute(
      `INSERT INTO student_saved_courses (user_id, course_id)
       VALUES (?, ?) ON DUPLICATE KEY UPDATE saved_at = CURRENT_TIMESTAMP`,
      [req.user.id, courseId],
    );
    res.json({ success: true, saved: true });
  } catch (error) {
    next(error);
  }
});

router.delete("/:courseId/saved", requireUser, async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }

  try {
    await pool.execute(
      "DELETE FROM student_saved_courses WHERE user_id = ? AND course_id = ?",
      [req.user.id, courseId],
    );
    res.json({ success: true, saved: false });
  } catch (error) {
    next(error);
  }
});

router.put("/:courseId/lessons/:lessonId/saved", requireUser, async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) {
    res.status(400).json({ error: "Valid course and lesson IDs are required." });
    return;
  }

  try {
    const [[lesson]] = await pool.execute(
      `SELECT l.id FROM lessons l
       JOIN courses c ON c.id = l.course_id
       JOIN course_enrollments ce ON ce.course_id = c.id AND ce.user_id = ?
       WHERE l.id = ? AND c.id = ? AND c.status = 'published'
         AND ce.enrollment_status = 'active'
         AND ce.payment_status IN ('free', 'completed')`,
      [req.user.id, lessonId, courseId],
    );
    if (!lesson) {
      res.status(403).json({ error: "An active enrollment is required to save this lesson." });
      return;
    }
    await pool.execute(
      `INSERT INTO student_saved_lessons (user_id, lesson_id)
       VALUES (?, ?) ON DUPLICATE KEY UPDATE saved_at = CURRENT_TIMESTAMP`,
      [req.user.id, lessonId],
    );
    res.json({ success: true, saved: true });
  } catch (error) {
    next(error);
  }
});

router.delete("/:courseId/lessons/:lessonId/saved", requireUser, async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) {
    res.status(400).json({ error: "Valid course and lesson IDs are required." });
    return;
  }

  try {
    await pool.execute(
      `DELETE sl FROM student_saved_lessons sl
       JOIN lessons l ON l.id = sl.lesson_id
       WHERE sl.user_id = ? AND l.course_id = ? AND l.id = ?`,
      [req.user.id, courseId, lessonId],
    );
    res.json({ success: true, saved: false });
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
      `SELECT c.id, c.title, c.description, c.level, c.estimated_minutes,
              c.price, c.currency, c.is_free, c.category,
              COALESCE(NULLIF(c.thumbnail_url, ''), NULLIF(c.cover_image_url, '')) AS thumbnail_url,
              c.learning_outcomes, c.is_featured, u.name AS instructor_name
       FROM courses c
       LEFT JOIN users u ON u.id = c.instructor_id
       WHERE c.id = ? AND c.status = 'published'`,
      [courseId]
    );

    if (!course) {
      return res.status(404).json({ error: "Course not found" });
    }

    // Get lessons
    const [lessons] = await pool.execute(
      `SELECT l.id, l.module_id, l.title, l.content, l.position, l.estimated_minutes,
              COALESCE(sp.status, 'not_started') AS progress_status,
              sp.last_accessed_at
       FROM lessons l
       LEFT JOIN course_modules cm ON cm.id = l.module_id
       LEFT JOIN student_progress sp
         ON sp.user_id = ? AND sp.course_id = ? AND sp.lesson_id = l.id
       WHERE l.course_id = ?
       ORDER BY COALESCE(cm.position, 0), cm.id, l.position, l.id`,
      [userId, courseId, courseId]
    );

    const [modules] = await pool.execute(
      `SELECT id, title, description, position FROM course_modules
       WHERE course_id = ? ORDER BY position, id`,
      [courseId],
    );
    const [materials] = await pool.execute(
      `SELECT m.id, m.lesson_id, m.type, m.title, m.url, m.size_mb, m.position
       FROM course_materials m
       JOIN lessons l ON l.id = m.lesson_id
       WHERE l.course_id = ?
       ORDER BY m.lesson_id, m.position, m.id`,
      [courseId],
    );
    const materialsByLesson = new Map();
    for (const material of materials) {
      const current = materialsByLesson.get(material.lesson_id) ?? [];
      current.push(material);
      materialsByLesson.set(material.lesson_id, current);
    }
    res.json({
      course,
      modules,
      lessons: lessons.map((lesson) => ({
        ...lesson,
        materials: materialsByLesson.get(lesson.id) ?? [],
      })),
      completed: Boolean(enrollment[0].completed_at),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:courseId/lessons/:lessonId/progress", requireUser, async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) {
    res.status(400).json({ error: "Course and lesson IDs must be positive integers." });
    return;
  }

  const parsed = lessonProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Progress status must be in_progress or completed." });
    return;
  }

  try {
    const [[enrollment]] = await pool.execute(
      `SELECT ce.user_id FROM course_enrollments ce
       JOIN lessons l ON l.course_id = ce.course_id
       JOIN courses c ON c.id = ce.course_id
       WHERE ce.user_id = ? AND ce.course_id = ? AND l.id = ?
         AND ce.enrollment_status = 'active'
         AND ce.payment_status IN ('free', 'completed')
         AND c.status = 'published'
       LIMIT 1`,
      [req.user.id, courseId, lessonId]
    );
    if (!enrollment) {
      res.status(403).json({ error: "An active enrollment is required to track lesson progress." });
      return;
    }

    await pool.execute(
      `INSERT INTO student_progress
         (user_id, course_id, lesson_id, status, completed_at, last_accessed_at)
       VALUES (?, ?, ?, ?, IF(? = 'completed', CURRENT_TIMESTAMP, NULL), CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         status = CASE
           WHEN VALUES(status) = 'completed' OR student_progress.status = 'completed' THEN 'completed'
           ELSE 'in_progress'
         END,
         completed_at = CASE
           WHEN VALUES(status) = 'completed' THEN COALESCE(student_progress.completed_at, CURRENT_TIMESTAMP)
           ELSE student_progress.completed_at
         END,
         last_accessed_at = CURRENT_TIMESTAMP`,
      [req.user.id, courseId, lessonId, parsed.data.status, parsed.data.status]
    );

    const [[progress]] = await pool.execute(
      `SELECT COUNT(l.id) AS lesson_count,
              COALESCE(SUM(CASE WHEN sp.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_lessons
       FROM lessons l
       LEFT JOIN student_progress sp
         ON sp.lesson_id = l.id AND sp.user_id = ? AND sp.course_id = ?
       WHERE l.course_id = ?`,
      [req.user.id, courseId, courseId]
    );
    const lessonCount = Number(progress.lesson_count);
    const completedLessons = Number(progress.completed_lessons);
    const progressPercent = lessonCount > 0 ? Math.round((completedLessons / lessonCount) * 100) : 0;

    await pool.execute(
      `UPDATE course_enrollments
       SET progress_percent = ?
       WHERE user_id = ? AND course_id = ?
         AND enrollment_status = 'active'
         AND payment_status IN ('free', 'completed')`,
      [progressPercent, req.user.id, courseId]
    );

    res.json({
      success: true,
      progress: {
        lesson_count: lessonCount,
        completed_lessons: completedLessons,
        progress_percent: progressPercent,
      },
    });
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
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }

  try {
    const [[progress]] = await pool.execute(
      `SELECT COUNT(l.id) AS lesson_count,
              COALESCE(SUM(CASE WHEN sp.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_lessons
       FROM lessons l
       LEFT JOIN student_progress sp
         ON sp.lesson_id = l.id AND sp.course_id = l.course_id AND sp.user_id = ?
       WHERE l.course_id = ?`,
      [req.user.id, courseId],
    );
    const lessonCount = Number(progress.lesson_count);
    const completedLessons = Number(progress.completed_lessons);
    if (lessonCount === 0 || completedLessons < lessonCount) {
      res.status(409).json({
        error: "Complete every lesson before marking this course complete.",
        progress: { lesson_count: lessonCount, completed_lessons: completedLessons },
      });
      return;
    }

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
