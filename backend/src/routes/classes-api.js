import { Router } from "express";
import { pool } from "../db.js";
import { optionalUser, requireUser } from "../auth.js";

const router = Router();
const isPositiveInteger = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const isValidCapacity = (value) => isPositiveInteger(value) && Number(value) <= 4294967295;
const parseClassId = (value) => /^\d+$/.test(value) && isPositiveInteger(Number(value)) ? Number(value) : null;

// ============================================
// PUBLIC ENDPOINTS - CLASS LISTING
// ============================================

// GET /api/classes - Get upcoming, live, and completed classes
router.get("/", async (_req, res, next) => {
  try {
    const [classes] = await pool.execute(
      `SELECT 
        c.id, 
        c.title, 
        c.description, 
        c.starts_at, 
        c.duration_minutes,
        c.status,
        c.max_capacity,
        c.difficulty_level,
        u.name as instructor_name,
        u.id as instructor_id,
        COALESCE(COUNT(DISTINCT ce.user_id), 0) as enrolled_count,
        (SELECT COUNT(*) FROM class_resources cr
         WHERE cr.class_id = c.id AND cr.is_public = TRUE) as resource_count,
        (SELECT COUNT(*) FROM class_livestreams cl
         WHERE cl.class_id = c.id AND cl.is_public = TRUE
           AND cl.stream_status <> 'cancelled') as livestream_count
       FROM classes c
       LEFT JOIN users u ON c.instructor_id = u.id
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE (c.status = 'scheduled' AND c.starts_at >= UTC_TIMESTAMP())
          OR c.status = 'in_progress'
          OR c.status = 'completed'
       GROUP BY c.id, u.id, u.name
       ORDER BY CASE WHEN c.status = 'in_progress' THEN 0
                     WHEN c.status = 'scheduled' THEN 1
                     ELSE 2 END, c.starts_at ASC
       LIMIT 50`,
    );
    res.json({ classes });
  } catch (error) {
    next(error);
  }
});

// GET /api/classes/:id - Get specific class details
router.get("/:id", optionalUser, async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return next();
    const classId = parseInt(req.params.id);

    // Keep private meeting links out of the public class response.
    const [[classData]] = await pool.execute(
      `SELECT 
        c.id,
        c.title,
        c.description,
        c.starts_at,
        c.duration_minutes,
        c.status,
        c.instructor_id,
        c.max_capacity,
        c.difficulty_level,
        c.tags,
        u.name as instructor_name,
        COALESCE(COUNT(DISTINCT ce.user_id), 0) as enrolled_count
       FROM classes c
       LEFT JOIN users u ON c.instructor_id = u.id
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE c.id = ?
       GROUP BY c.id, u.id, u.name`,
      [classId]
    );

    if (!classData) {
      return res.status(404).json({ error: "Class not found" });
    }

    // Get resources for this class
    const [resources] = await pool.execute(
      `SELECT id, title, description, file_type, file_url, file_size_mb,
              download_count, is_public, uploaded_by, created_at
       FROM class_resources 
       WHERE class_id = ? AND is_public = TRUE
       ORDER BY created_at DESC`,
      [classId]
    );

    let recordings = [];
    if (req.user) {
      let canAccessPrivateContent = req.user.role === "admin";
      if (!canAccessPrivateContent) {
        const [[enrollment]] = await pool.execute(
          `SELECT id FROM class_enrollments WHERE class_id = ? AND user_id = ? LIMIT 1`,
          [classId, req.user.id],
        );
        canAccessPrivateContent = Boolean(enrollment);
      }

      if (canAccessPrivateContent) {
        const [[privateClassData]] = await pool.execute(
          "SELECT meeting_url, zoom_link FROM classes WHERE id = ?",
          [classId],
        );
        classData.meeting_url = privateClassData.meeting_url;
        classData.zoom_link = privateClassData.zoom_link;

        [recordings] = await pool.execute(
          `SELECT id, video_url, duration_minutes, file_size_mb, view_count 
           FROM class_recordings 
           WHERE class_id = ? AND available_to_users = TRUE 
           ORDER BY upload_date DESC`,
          [classId],
        );
      }
    }

    // Get average rating
    const [[ratingData]] = await pool.execute(
      `SELECT 
        ROUND(AVG(rating), 2) as avg_rating,
        COUNT(*) as total_ratings
       FROM class_ratings 
       WHERE class_id = ?`,
      [classId]
    );

    res.json({
      class: classData,
      resources,
      recordings,
      rating: ratingData,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// USER ENDPOINTS - ENROLLMENT & ENROLLMENT
// ============================================

// POST /api/classes/:id/enroll - Enroll user in class
router.post("/:id/enroll", requireUser, async (req, res, next) => {
  let connection;
  try {
    const classId = parseClassId(req.params.id);
    if (!classId) return res.status(400).json({ error: "A valid class ID is required." });
    const userId = req.user.id;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [[classData]] = await connection.execute(
      `SELECT id, max_capacity, (starts_at > UTC_TIMESTAMP()) AS enrollment_open
       FROM classes WHERE id = ? AND status = 'scheduled' FOR UPDATE`,
      [classId],
    );
    if (!classData) {
      await connection.rollback();
      return res.status(404).json({ error: "Class not found or not available for enrollment" });
    }

    if (!classData.enrollment_open) {
      await connection.rollback();
      return res.status(400).json({ error: "Enrollment for this class has closed." });
    }
    if (!Number.isSafeInteger(Number(classData.max_capacity)) || Number(classData.max_capacity) < 1) {
      await connection.rollback();
      return res.status(409).json({ error: "Class capacity is not configured correctly. Please contact an administrator." });
    }

    const [[existing]] = await connection.execute(
      `SELECT id FROM class_enrollments WHERE user_id = ? AND class_id = ?`,
      [userId, classId],
    );
    if (existing) {
      await connection.rollback();
      return res.status(400).json({ error: "Already enrolled in this class" });
    }

    const [[capacityCheck]] = await connection.execute(
      `SELECT COUNT(*) as enrolled FROM class_enrollments WHERE class_id = ?`,
      [classId],
    );
    if (Number(capacityCheck.enrolled) >= Number(classData.max_capacity)) {
      await connection.rollback();
      return res.status(409).json({ error: "Class is at full capacity" });
    }

    const [result] = await connection.execute(
      `INSERT INTO class_enrollments (user_id, class_id, attendance_status)
       VALUES (?, ?, 'registered')`,
      [userId, classId],
    );
    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Successfully enrolled in class",
      enrollment_id: result.insertId,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Could not roll back class enrollment:", rollbackError);
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ error: "Already enrolled in this class" });
    }
    next(error);
  } finally {
    connection?.release();
  }
});

// DELETE /api/classes/:id/unenroll - Unenroll user from class
router.delete("/:id/unenroll", requireUser, async (req, res, next) => {
  let connection;
  try {
    const classId = parseClassId(req.params.id);
    if (!classId) return res.status(400).json({ error: "A valid class ID is required." });
    const userId = req.user.id;

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [[classData]] = await connection.execute(
      "SELECT id FROM classes WHERE id = ? FOR UPDATE",
      [classId],
    );
    if (!classData) {
      await connection.rollback();
      return res.status(404).json({ error: "Class not found" });
    }
    const [result] = await connection.execute(
      `DELETE FROM class_enrollments WHERE user_id = ? AND class_id = ?`,
      [userId, classId],
    );

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Enrollment not found" });
    }

    await connection.commit();
    res.json({ success: true, message: "Successfully unenrolled from class" });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Could not roll back class unenrollment:", rollbackError);
      }
    }
    next(error);
  } finally {
    connection?.release();
  }
});

// GET /api/classes/:id/enrollment-status - Check if user is enrolled
router.get("/:id/enrollment-status", requireUser, async (req, res, next) => {
  try {
    const classId = parseInt(req.params.id);
    const userId = req.user.id;

    const [[enrollment]] = await pool.execute(
      `SELECT id, attendance_status, enrolled_at FROM class_enrollments 
       WHERE user_id = ? AND class_id = ?`,
      [userId, classId]
    );

    res.json({
      enrolled: !!enrollment,
      enrollment: enrollment || null,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/user/enrolled-classes - Get user's enrolled classes
router.get("/user/enrolled", requireUser, async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [classes] = await pool.execute(
      `SELECT 
        c.id,
        c.title,
        c.description,
        c.starts_at,
        c.duration_minutes,
        c.status,
        c.difficulty_level,
        u.name as instructor_name,
        ce.attendance_status,
        ce.enrolled_at,
        COALESCE(COUNT(DISTINCT ce2.user_id), 0) as enrolled_count,
        c.max_capacity,
        (SELECT COUNT(*) FROM class_resources cr
         WHERE cr.class_id = c.id) as resource_count,
        (SELECT COUNT(*) FROM class_livestreams cl
         WHERE cl.class_id = c.id AND cl.stream_status <> 'cancelled') as livestream_count
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       LEFT JOIN users u ON c.instructor_id = u.id
       LEFT JOIN class_enrollments ce2 ON c.id = ce2.class_id
       WHERE ce.user_id = ?
       GROUP BY c.id, ce.id, u.id, u.name
       ORDER BY c.starts_at DESC`,
      [userId]
    );

    res.json({ classes });
  } catch (error) {
    next(error);
  }
});

// ============================================
// RATING ENDPOINTS
// ============================================

// POST /api/classes/:id/rate - Rate a class
router.post("/:id/rate", requireUser, async (req, res, next) => {
  try {
    const classId = parseInt(req.params.id);
    const userId = req.user.id;
    const { rating, feedback } = req.body;

    // Validate rating
    if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5) {
      return res.status(400).json({ error: "Rating must be between 1 and 5" });
    }
    if (feedback !== undefined && (typeof feedback !== "string" || feedback.length > 2000)) {
      return res.status(400).json({ error: "Feedback must be 2000 characters or less." });
    }

    // Ratings are available only to enrolled users after the class is completed.
    const [[attendance]] = await pool.execute(
      `SELECT ce.id
       FROM class_enrollments ce
       JOIN classes c ON c.id = ce.class_id
       WHERE ce.user_id = ? AND ce.class_id = ? AND c.status = 'completed'`,
      [userId, classId]
    );

    if (!attendance) {
      return res.status(400).json({ error: "Must be enrolled in a completed class to rate it" });
    }

    // Insert or update rating
    const [result] = await pool.execute(
      `INSERT INTO class_ratings (user_id, class_id, rating, feedback) 
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = ?, feedback = ?`,
      [userId, classId, Number(rating), feedback?.trim() || null, Number(rating), feedback?.trim() || null]
    );

    res.json({
      success: true,
      message: "Rating submitted successfully",
      rating_id: result.insertId,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/classes/:id/ratings - Get class ratings and feedback
router.get("/:id/ratings", async (req, res, next) => {
  try {
    const classId = parseInt(req.params.id);

    const [ratings] = await pool.execute(
      `SELECT 
        u.name,
        cr.rating,
        cr.feedback,
        cr.rated_at
       FROM class_ratings cr
       JOIN users u ON cr.user_id = u.id
       WHERE cr.class_id = ?
       ORDER BY cr.rated_at DESC`,
      [classId]
    );

    const [[stats]] = await pool.execute(
      `SELECT 
        COUNT(*) as total_ratings,
        ROUND(AVG(rating), 2) as avg_rating,
        SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) as five_star,
        SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) as four_star,
        SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) as three_star,
        SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) as two_star,
        SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) as one_star
       FROM class_ratings
       WHERE class_id = ?`,
      [classId]
    );

    res.json({
      ratings,
      stats,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// ATTENDANCE ENDPOINTS (ADMIN ONLY)
// ============================================

// PATCH /api/admin/classes/:id/attendance - Mark attendance
router.patch("/admin/:id/attendance", requireUser, async (req, res, next) => {
  try {
    // Check if user is admin (would need proper auth middleware)
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const classId = parseInt(req.params.id);
    const { user_id, attendance_status } = req.body;

    if (!user_id || !attendance_status) {
      return res.status(400).json({ error: "user_id and attendance_status required" });
    }

    const validStatuses = ["registered", "attended", "missed", "excused"];
    if (!validStatuses.includes(attendance_status)) {
      return res.status(400).json({ error: "Invalid attendance status" });
    }

    const attendedAt = attendance_status === "attended" ? new Date() : null;

    const [result] = await pool.execute(
      `UPDATE class_enrollments 
       SET attendance_status = ?, attended_at = ? 
       WHERE class_id = ? AND user_id = ?`,
      [attendance_status, attendedAt, classId, user_id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Enrollment not found" });
    }

    res.json({ success: true, message: "Attendance updated" });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/classes/:id/attendance - Get class attendance
router.get("/admin/:id/attendance", requireUser, async (req, res, next) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const classId = parseInt(req.params.id);

    const [attendance] = await pool.execute(
      `SELECT 
        ce.id,
        u.id as user_id,
        u.name,
        u.email,
        ce.attendance_status,
        ce.enrolled_at,
        ce.attended_at
       FROM class_enrollments ce
       JOIN users u ON ce.user_id = u.id
       WHERE ce.class_id = ?
       ORDER BY u.name ASC`,
      [classId]
    );

    const [[stats]] = await pool.execute(
      `SELECT 
        COUNT(*) as total_enrolled,
        SUM(CASE WHEN attendance_status = 'attended' THEN 1 ELSE 0 END) as attended,
        SUM(CASE WHEN attendance_status = 'missed' THEN 1 ELSE 0 END) as missed,
        SUM(CASE WHEN attendance_status = 'excused' THEN 1 ELSE 0 END) as excused,
        SUM(CASE WHEN attendance_status = 'registered' THEN 1 ELSE 0 END) as registered
       FROM class_enrollments
       WHERE class_id = ?`,
      [classId]
    );

    res.json({
      attendance,
      stats,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================
// CLASS STATISTICS ENDPOINTS
// ============================================

// GET /api/classes/:id/statistics - Get class stats
router.get("/:id/statistics", async (req, res, next) => {
  try {
    const classId = parseInt(req.params.id);

    const [[stats]] = await pool.execute(
      `SELECT 
        c.id,
        c.title,
        c.max_capacity,
        COALESCE(COUNT(DISTINCT ce.user_id), 0) as enrolled_count,
        COALESCE(SUM(CASE WHEN ce.attendance_status = 'attended' THEN 1 ELSE 0 END), 0) as attended_count,
        COALESCE(SUM(CASE WHEN ce.attendance_status = 'missed' THEN 1 ELSE 0 END), 0) as missed_count,
        ROUND(COALESCE(AVG(cr.rating), 0), 2) as avg_rating,
        COALESCE(COUNT(DISTINCT cr.id), 0) as total_ratings
       FROM classes c
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       LEFT JOIN class_ratings cr ON c.id = cr.class_id
       WHERE c.id = ?
       GROUP BY c.id`,
      [classId]
    );

    if (!stats) {
      return res.status(404).json({ error: "Class not found" });
    }

    res.json({ stats });
  } catch (error) {
    next(error);
  }
});

// ============================================
// ADMIN CLASS MANAGEMENT ENDPOINTS
// ============================================

// GET /api/admin/classes - Get all classes for admin
router.get("/admin/classes", requireUser, async (req, res, next) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const [classes] = await pool.execute(
      `SELECT 
        c.id,
        c.title,
        c.description,
        c.starts_at,
        c.duration_minutes,
        c.status,
        c.max_capacity,
        c.difficulty_level,
        u.name as instructor_name,
        u.id as instructor_id,
        COALESCE(COUNT(DISTINCT ce.user_id), 0) as enrolled_count
       FROM classes c
       LEFT JOIN users u ON c.instructor_id = u.id
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       GROUP BY c.id, u.id, u.name
       ORDER BY c.starts_at DESC`
    );

    res.json({ classes });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/classes - Create new class
router.post("/admin/classes", requireUser, async (req, res, next) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { title, description, starts_at, duration_minutes, max_capacity, difficulty_level, instructor_id, status } = req.body;

    if (!title || !starts_at) {
      return res.status(400).json({ error: "Title and start date are required" });
    }
    const capacity = max_capacity ?? 50;
    if (!isValidCapacity(capacity)) {
      return res.status(400).json({ error: "Class capacity must be a positive whole number." });
    }

    const [result] = await pool.execute(
      `INSERT INTO classes (title, description, starts_at, duration_minutes, max_capacity, difficulty_level, instructor_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description || "", starts_at, duration_minutes || 60, Number(capacity), difficulty_level || "beginner", instructor_id || null, status || "scheduled"]
    );

    res.status(201).json({
      success: true,
      message: "Class created successfully",
      class_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/admin/classes/:id - Update class
router.patch("/admin/classes/:id", requireUser, async (req, res, next) => {
  let connection;
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const classId = parseClassId(req.params.id);
    if (!classId) return res.status(400).json({ error: "A valid class ID is required." });
    const { title, description, starts_at, duration_minutes, max_capacity, difficulty_level, instructor_id, status } = req.body;

    if (max_capacity !== undefined && !isValidCapacity(max_capacity)) {
      return res.status(400).json({ error: "Class capacity must be a positive whole number." });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [[classData]] = await connection.execute(
      "SELECT id, max_capacity FROM classes WHERE id = ? FOR UPDATE",
      [classId],
    );
    if (!classData) {
      await connection.rollback();
      return res.status(404).json({ error: "Class not found" });
    }

    if (max_capacity !== undefined) {
      const [[enrollmentCount]] = await connection.execute(
        "SELECT COUNT(*) AS enrolled FROM class_enrollments WHERE class_id = ?",
        [classId],
      );
      if (Number(max_capacity) < Number(enrollmentCount.enrolled)) {
        await connection.rollback();
        return res.status(409).json({
          error: `Capacity cannot be lower than the ${enrollmentCount.enrolled} users already enrolled.`,
        });
      }
    }

    await connection.execute(
      `UPDATE classes SET 
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        starts_at = COALESCE(?, starts_at),
        duration_minutes = COALESCE(?, duration_minutes),
        max_capacity = COALESCE(?, max_capacity),
        difficulty_level = COALESCE(?, difficulty_level),
        instructor_id = COALESCE(?, instructor_id),
        status = COALESCE(?, status)
       WHERE id = ?`,
      [title, description, starts_at, duration_minutes, max_capacity, difficulty_level, instructor_id, status, classId],
    );

    await connection.commit();
    res.json({ success: true, message: "Class updated successfully" });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Could not roll back class update:", rollbackError);
      }
    }
    next(error);
  } finally {
    connection?.release();
  }
});

// DELETE /api/admin/classes/:id - Delete class
router.delete("/admin/classes/:id", requireUser, async (req, res, next) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const classId = parseInt(req.params.id);

    const [result] = await pool.execute(
      `DELETE FROM classes WHERE id = ?`,
      [classId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Class not found" });
    }

    res.json({ success: true, message: "Class deleted successfully" });
  } catch (error) {
    next(error);
  }
});

export default router;
