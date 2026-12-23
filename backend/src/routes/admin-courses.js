import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";

const router = Router();

// Validation schemas
const courseSchema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().min(10).max(10000),
  level: z.enum(["beginner", "intermediate", "advanced", "professional"]),
  estimated_minutes: z.number().int().min(0).max(999999),
  price: z.number().min(0).max(999999.99),
  currency: z.enum(["KES", "USD"]).default("USD"),
  is_free: z.boolean(),
  category: z.string().trim().max(100).optional().nullable().transform(v => v || null),
  thumbnail_url: z.string().trim().url().optional().nullable().transform(v => v && v.trim() ? v : null),
  requirements: z.string().trim().max(5000).optional().nullable().transform(v => v || null),
  learning_outcomes: z.string().trim().max(5000).optional().nullable().transform(v => v || null),
  is_featured: z.boolean().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
});

const lessonSchema = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(10).max(50000),
  position: z.number().int().min(0).max(65535).optional().nullable(),
  estimated_minutes: z.number().int().min(0).max(65535).optional().default(0),
  module_id: z.number().int().positive().optional().nullable(),
});

const moduleSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).optional().nullable().transform((value) => value || null),
  position: z.number().int().min(0).max(65535).optional(),
});

const materialSchema = z.object({
  type: z.enum(["video", "pdf", "image", "document", "link"]),
  title: z.string().trim().min(1).max(255),
  url: z.string().trim().url(),
  size_mb: z.number().min(0).max(10000).optional(),
  position: z.number().int().min(0).max(9999),
});

const quizSchema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().max(5000).optional(),
  passing_score: z.number().int().min(0).max(100),
  attempts_allowed: z.number().int().min(-1),
  time_limit_minutes: z.number().int().min(0).optional(),
  lesson_id: z.number().int().optional(),
});
const quizUpdateSchema = quizSchema.partial();

const quizQuestionSchema = z.object({
  question_text: z.string().trim().min(3).max(5000),
  question_type: z.enum(["multiple_choice", "true_false", "short_answer", "essay"]),
  points: z.number().int().min(1).max(65535),
  options: z.array(z.object({
    text: z.string().trim().min(1).max(1000),
    isCorrect: z.boolean(),
  })).max(20).default([]),
});

const assignmentSchema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().min(10).max(10000),
  due_date: z.string().datetime(),
  max_score: z.number().int().min(0).max(10000),
  lesson_id: z.number().int().optional(),
});

router.use(requireUser, requireAdmin);

async function ensureCourseModule(courseId, requestedModuleId) {
  if (requestedModuleId != null) {
    const [[module]] = await pool.execute(
      "SELECT id FROM course_modules WHERE id = ? AND course_id = ?",
      [requestedModuleId, courseId],
    );
    return module ? Number(module.id) : null;
  }

  const [[existingModule]] = await pool.execute(
    "SELECT id FROM course_modules WHERE course_id = ? ORDER BY position, id LIMIT 1",
    [courseId],
  );
  if (existingModule) return Number(existingModule.id);

  const [result] = await pool.execute(
    "INSERT INTO course_modules (course_id, title, position) VALUES (?, 'Course content', 0)",
    [courseId],
  );
  return Number(result.insertId);
}

// ==================== COURSES ====================

// Get all courses with filters
router.get("/", async (req, res, next) => {
  try {
    const { search, status, category, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT 
        c.id, c.title, c.description, c.level, c.estimated_minutes,
        c.status, c.price, c.currency, c.is_free, c.category, c.thumbnail_url,
        c.requirements, c.learning_outcomes, c.is_featured,
        c.created_at, c.updated_at,
        COUNT(DISTINCT l.id) as lessons_count,
        COUNT(DISTINCT ce.user_id) as students_enrolled,
        AVG(ce.progress_percent) as avg_progress
      FROM courses c
      LEFT JOIN lessons l ON c.id = l.course_id
      LEFT JOIN course_enrollments ce ON c.id = ce.course_id
      WHERE 1=1
    `;

    const params = [];

    if (search) {
      query += ` AND (c.title LIKE ? OR c.description LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    if (status) {
      query += ` AND c.status = ?`;
      params.push(status);
    }

    if (category) {
      query += ` AND c.category = ?`;
      params.push(category);
    }

    query += ` GROUP BY c.id ORDER BY c.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), offset);

    const [courses] = await pool.query(query, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) as total FROM courses WHERE 1=1`;
    const countParams = [];

    if (search) {
      countQuery += ` AND (title LIKE ? OR description LIKE ?)`;
      countParams.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      countQuery += ` AND status = ?`;
      countParams.push(status);
    }
    if (category) {
      countQuery += ` AND category = ?`;
      countParams.push(category);
    }

    const [[{ total }]] = await pool.execute(countQuery, countParams);

    res.json({
      courses,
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

// Get course details with lessons, materials, quizzes
router.get("/:id", async (req, res, next) => {
  try {
    const courseId = parseInt(req.params.id);

    // Get course
    const [[course]] = await pool.execute(
      `SELECT c.*, 
        COUNT(DISTINCT l.id) as lessons_count,
        COUNT(DISTINCT ce.user_id) as students_enrolled
       FROM courses c
       LEFT JOIN lessons l ON c.id = l.course_id
       LEFT JOIN course_enrollments ce ON c.id = ce.course_id
       WHERE c.id = ?
       GROUP BY c.id`,
      [courseId]
    );

    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    // Get lessons
    const [lessons] = await pool.execute(
      `SELECT l.*, COUNT(DISTINCT m.id) as materials_count
       FROM lessons l
       LEFT JOIN course_materials m ON l.id = m.lesson_id
       WHERE l.course_id = ?
       GROUP BY l.id
       ORDER BY l.position ASC`,
      [courseId]
    );

    // Get materials per lesson
    const [materials] = await pool.execute(
      `SELECT m.* FROM course_materials m
       WHERE m.lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
       ORDER BY m.lesson_id, m.position ASC`,
      [courseId]
    );

    // Get quizzes
    const [quizzes] = await pool.execute(
      `SELECT q.*, COUNT(DISTINCT qq.id) as questions_count
       FROM quizzes q
       LEFT JOIN quiz_questions qq ON q.id = qq.quiz_id
       WHERE q.course_id = ?
       GROUP BY q.id`,
      [courseId]
    );

    // Get assignments
    const [assignments] = await pool.execute(
      `SELECT a.* FROM assignments a
       WHERE a.course_id = ?
       ORDER BY a.due_date ASC`,
      [courseId]
    );
    const [modules] = await pool.execute(
      `SELECT id, course_id, title, description, position, created_at, updated_at
       FROM course_modules WHERE course_id = ? ORDER BY position, id`,
      [courseId],
    );

    res.json({
      course,
      lessons,
      modules,
      materials,
      quizzes,
      assignments,
    });
  } catch (error) {
    next(error);
  }
});

// Create course
router.post("/", async (req, res, next) => {
  const parsed = courseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid course data." });
    return;
  }

  try {
    const {
      title,
      description,
      level,
      estimated_minutes,
      price,
      currency,
      is_free,
      category,
      thumbnail_url,
      requirements,
      learning_outcomes,
      is_featured,
    } = parsed.data;

    const [result] = await pool.execute(
      `INSERT INTO courses (title, description, level, estimated_minutes, price, currency, is_free,
       category, thumbnail_url, requirements, learning_outcomes, is_featured, instructor_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        description,
        level,
        estimated_minutes,
        price,
        currency,
        is_free,
        category || null,
        thumbnail_url || null,
        requirements || null,
        learning_outcomes || null,
        is_featured ?? false,
        req.user.id,
        "draft",
      ]
    );

    await logAdminAction(req.user.id, "create_course", "course", result.insertId, {
      title,
      level,
    });

    res.status(201).json({
      id: result.insertId,
      ...parsed.data,
      is_featured: is_featured ?? false,
      status: "draft",
      instructor_id: req.user.id,
    });
  } catch (error) {
    next(error);
  }
});

// Update course
router.patch("/:id", async (req, res, next) => {
  const courseId = parseInt(req.params.id);
  const parsed = courseSchema.partial().safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid course data." });
    return;
  }

  try {
    const data = parsed.data;
    const fields = [];
    const values = [];

    Object.entries(data).forEach(([key, value]) => {
      fields.push(`${key} = ?`);
      values.push(value);
    });

    if (fields.length === 0) {
      res.status(400).json({ error: "No fields to update." });
      return;
    }

    values.push(courseId);

    const [result] = await pool.execute(
      `UPDATE courses SET ${fields.join(", ")} WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    await logAdminAction(req.user.id, "update_course", "course", courseId, data);

    res.json({ success: true, id: courseId, ...data });
  } catch (error) {
    next(error);
  }
});

// Publish course
router.patch("/:id/publish", async (req, res, next) => {
  const courseId = parseInt(req.params.id);

  try {
    // Check if course has at least one lesson
    const [[lesson]] = await pool.execute(
      `SELECT id FROM lessons WHERE course_id = ? LIMIT 1`,
      [courseId]
    );

    if (!lesson) {
      res.status(400).json({ error: "Course must have at least one lesson before publishing." });
      return;
    }

    const [result] = await pool.execute(
      `UPDATE courses SET status = 'published' WHERE id = ?`,
      [courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    await logAdminAction(req.user.id, "publish_course", "course", courseId, {});

    res.json({ success: true, status: "published" });
  } catch (error) {
    next(error);
  }
});

// Archive course
router.patch("/:id/archive", async (req, res, next) => {
  const courseId = parseInt(req.params.id);

  try {
    const [result] = await pool.execute(
      `UPDATE courses SET status = 'archived' WHERE id = ?`,
      [courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    await logAdminAction(req.user.id, "archive_course", "course", courseId, {});

    res.json({ success: true, status: "archived" });
  } catch (error) {
    next(error);
  }
});

router.post("/:courseId/modules", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }
  const parsed = moduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid course module data." });
    return;
  }

  try {
    const [[course]] = await pool.execute("SELECT id FROM courses WHERE id = ?", [courseId]);
    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    let position = parsed.data.position;
    if (position === undefined) {
      const [[row]] = await pool.execute(
        "SELECT COALESCE(MAX(position) + 1, 0) AS next_position FROM course_modules WHERE course_id = ?",
        [courseId],
      );
      position = Number(row.next_position);
    }

    const [result] = await pool.execute(
      `INSERT INTO course_modules (course_id, title, description, position)
       VALUES (?, ?, ?, ?)`,
      [courseId, parsed.data.title, parsed.data.description ?? null, position],
    );
    await logAdminAction(req.user.id, "create_course_module", "course_module", result.insertId, {
      course_id: courseId,
      title: parsed.data.title,
    });
    res.status(201).json({
      id: result.insertId,
      course_id: courseId,
      ...parsed.data,
      position,
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/:courseId/modules/:moduleId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const moduleId = Number(req.params.moduleId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(moduleId) || moduleId < 1) {
    res.status(400).json({ error: "Valid course and module IDs are required." });
    return;
  }
  const parsed = moduleSchema.partial().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    res.status(400).json({ error: "Provide valid course module fields to update." });
    return;
  }

  try {
    const fields = [];
    const values = [];
    for (const [key, value] of Object.entries(parsed.data)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
    values.push(moduleId, courseId);
    const [result] = await pool.execute(
      `UPDATE course_modules SET ${fields.join(", ")}
       WHERE id = ? AND course_id = ?`,
      values,
    );
    if (!result.affectedRows) {
      res.status(404).json({ error: "Course module not found." });
      return;
    }
    await logAdminAction(req.user.id, "update_course_module", "course_module", moduleId, parsed.data);
    res.json({ success: true, id: moduleId, ...parsed.data });
  } catch (error) {
    next(error);
  }
});

router.delete("/:courseId/modules/:moduleId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const moduleId = Number(req.params.moduleId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(moduleId) || moduleId < 1) {
    res.status(400).json({ error: "Valid course and module IDs are required." });
    return;
  }

  try {
    const [[module]] = await pool.execute(
      "SELECT id FROM course_modules WHERE id = ? AND course_id = ?",
      [moduleId, courseId],
    );
    if (!module) {
      res.status(404).json({ error: "Course module not found." });
      return;
    }
    const [[lessonCount]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM lessons WHERE module_id = ?",
      [moduleId],
    );
    if (Number(lessonCount.total) > 0) {
      res.status(409).json({ error: "Move or delete this module's lessons before deleting it." });
      return;
    }
    await pool.execute(
      "DELETE FROM course_modules WHERE id = ? AND course_id = ?",
      [moduleId, courseId],
    );
    await logAdminAction(req.user.id, "delete_course_module", "course_module", moduleId, {
      course_id: courseId,
    });
    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// Delete course
router.delete("/:id", async (req, res, next) => {
  const courseId = parseInt(req.params.id);

  try {
    const [result] = await pool.execute(`DELETE FROM courses WHERE id = ?`, [courseId]);

    if (!result.affectedRows) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    await logAdminAction(req.user.id, "delete_course", "course", courseId, {});

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// ==================== LESSONS ====================

// Create lesson
router.post("/:courseId/lessons", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }
  const parsed = lessonSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid lesson data.",
      details: parsed.error.issues.map((issue) => `${issue.path.join(".") || "Lesson"}: ${issue.message}`),
    });
    return;
  }

  try {
    const [[course]] = await pool.execute("SELECT id FROM courses WHERE id = ?", [courseId]);
    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }

    const moduleId = await ensureCourseModule(courseId, parsed.data.module_id);
    if (moduleId === null) {
      res.status(400).json({ error: "Select a module belonging to this course." });
      return;
    }

    let { title, content, position, estimated_minutes } = parsed.data;

    // If position not provided, auto-calculate next position for this course
    if (position === undefined || position === null) {
      const [[maxPositionRow]] = await pool.execute(
        `SELECT COALESCE(MAX(position) + 1, 0) as next_position FROM lessons WHERE course_id = ?`,
        [courseId]
      );
      position = Number(maxPositionRow.next_position);
    }

    if (position > 65535) {
      res.status(409).json({ error: "This course has reached the maximum number of lesson positions." });
      return;
    }

    const [result] = await pool.execute(
      `INSERT INTO lessons (course_id, module_id, title, content, position, estimated_minutes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [courseId, moduleId, title, content, position, estimated_minutes]
    );

    await logAdminAction(req.user.id, "create_lesson", "lesson", result.insertId, {
      course_id: courseId,
      title,
    });

    res.status(201).json({
      id: result.insertId,
      course_id: courseId,
      module_id: moduleId,
      title,
      content,
      position,
      estimated_minutes,
    });
  } catch (error) {
    next(error);
  }
});

// Update lesson
router.patch("/:courseId/lessons/:lessonId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = parseInt(req.params.lessonId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) {
    res.status(400).json({ error: "Valid course and lesson IDs are required." });
    return;
  }
  const parsed = lessonSchema.partial().safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid lesson data." });
    return;
  }

  try {
    const data = parsed.data;
    const [[lesson]] = await pool.execute(
      "SELECT id FROM lessons WHERE id = ? AND course_id = ?",
      [lessonId, courseId],
    );
    if (!lesson) {
      res.status(404).json({ error: "Lesson not found in this course." });
      return;
    }
    if (Object.hasOwn(data, "module_id")) {
      const moduleId = await ensureCourseModule(courseId, data.module_id);
      if (moduleId === null) {
        res.status(400).json({ error: "Select a module belonging to this course." });
        return;
      }
      data.module_id = moduleId;
    }
    if (Object.keys(data).length === 0) {
      res.status(400).json({ error: "No lesson fields to update." });
      return;
    }
    const fields = [];
    const values = [];

    Object.entries(data).forEach(([key, value]) => {
      fields.push(`${key} = ?`);
      values.push(value);
    });

    values.push(lessonId);

    const [result] = await pool.execute(
      `UPDATE lessons SET ${fields.join(", ")} WHERE id = ? AND course_id = ?`,
      [...values, courseId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Lesson not found." });
      return;
    }

    res.json({ success: true, id: lessonId, ...data });
  } catch (error) {
    next(error);
  }
});

// Delete lesson
router.delete("/:courseId/lessons/:lessonId", async (req, res, next) => {
  const lessonId = parseInt(req.params.lessonId);

  try {
    const [result] = await pool.execute(`DELETE FROM lessons WHERE id = ?`, [lessonId]);

    if (!result.affectedRows) {
      res.status(404).json({ error: "Lesson not found." });
      return;
    }

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// ==================== MATERIALS ====================

// Add material to lesson
router.post("/:courseId/lessons/:lessonId/materials", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) {
    res.status(400).json({ error: "Valid course and lesson IDs are required." });
    return;
  }
  const parsed = materialSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid material data." });
    return;
  }

  try {
    const [[lesson]] = await pool.execute(
      "SELECT id FROM lessons WHERE id = ? AND course_id = ?",
      [lessonId, courseId],
    );
    if (!lesson) {
      res.status(404).json({ error: "Lesson not found in this course." });
      return;
    }

    const { type, title, url, size_mb, position } = parsed.data;

    const [result] = await pool.execute(
      `INSERT INTO course_materials (lesson_id, type, title, url, size_mb, position)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [lessonId, type, title, url, size_mb || null, position]
    );

    res.status(201).json({
      id: result.insertId,
      lesson_id: lessonId,
      ...parsed.data,
    });
  } catch (error) {
    next(error);
  }
});

// Delete material
router.delete("/:courseId/lessons/:lessonId/materials/:materialId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  const materialId = Number(req.params.materialId);
  if (
    !Number.isSafeInteger(courseId) || courseId < 1 ||
    !Number.isSafeInteger(lessonId) || lessonId < 1 ||
    !Number.isSafeInteger(materialId) || materialId < 1
  ) {
    res.status(400).json({ error: "Valid course, lesson, and material IDs are required." });
    return;
  }

  try {
    const [result] = await pool.execute(
      `DELETE m FROM course_materials m
       JOIN lessons l ON l.id = m.lesson_id
       WHERE m.id = ? AND l.id = ? AND l.course_id = ?`,
      [materialId, lessonId, courseId],
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Material not found." });
      return;
    }

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// ==================== QUIZZES ====================

// Create quiz
router.post("/:courseId/quizzes", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }
  const parsed = quizSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid quiz data." });
    return;
  }

  try {
    const { title, description, passing_score, attempts_allowed, time_limit_minutes, lesson_id } =
      parsed.data;

    const [result] = await pool.execute(
      `INSERT INTO quizzes (course_id, lesson_id, title, description, passing_score, attempts_allowed, time_limit_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [courseId, lesson_id || null, title, description || null, passing_score, attempts_allowed, time_limit_minutes || null]
    );

    res.status(201).json({
      id: result.insertId,
      course_id: courseId,
      ...parsed.data,
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/:courseId/quizzes/:quizId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const quizId = Number(req.params.quizId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(quizId) || quizId < 1) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }
  const parsed = quizUpdateSchema.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    res.status(400).json({ error: "Provide valid quiz fields to update." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[quiz]] = await connection.execute(
      "SELECT id FROM quizzes WHERE id = ? AND course_id = ? FOR UPDATE",
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attemptCount]] = await connection.execute(
      "SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ?",
      [quizId],
    );
    if (Number(attemptCount.total) > 0) {
      await connection.rollback();
      res.status(409).json({ error: "Quiz settings cannot be changed after students have started." });
      return;
    }
    const entries = Object.entries(parsed.data);
    await connection.execute(
      `UPDATE quizzes SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ? AND course_id = ?`,
      [...entries.map(([, value]) => value), quizId, courseId],
    );
    await connection.commit();
    await logAdminAction(req.user.id, "update_course_quiz", "quiz", quizId, { course_id: courseId });
    res.json({ success: true, id: quizId, ...parsed.data });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.delete("/:courseId/quizzes/:quizId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const quizId = Number(req.params.quizId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(quizId) || quizId < 1) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[quiz]] = await connection.execute(
      "SELECT id FROM quizzes WHERE id = ? AND course_id = ? FOR UPDATE",
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attemptCount]] = await connection.execute(
      "SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ?",
      [quizId],
    );
    if (Number(attemptCount.total) > 0) {
      await connection.rollback();
      res.status(409).json({ error: "Quizzes with student attempts cannot be deleted." });
      return;
    }
    await connection.execute("DELETE FROM quizzes WHERE id = ? AND course_id = ?", [quizId, courseId]);
    await connection.commit();
    await logAdminAction(req.user.id, "delete_course_quiz", "quiz", quizId, { course_id: courseId });
    res.json({ success: true, deleted: true });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.get("/:courseId/quizzes/:quizId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const quizId = Number(req.params.quizId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(quizId) || quizId < 1) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }

  try {
    const [[quiz]] = await pool.execute(
      "SELECT * FROM quizzes WHERE id = ? AND course_id = ?",
      [quizId, courseId],
    );
    if (!quiz) {
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }

    const [questions] = await pool.execute(
      `SELECT qq.id, qq.quiz_id, qq.question_text, qq.question_type, qq.position, qq.points,
              qo.id AS option_id, qo.option_text, qo.is_correct, qo.position AS option_position
       FROM quiz_questions qq
       LEFT JOIN quiz_options qo ON qo.question_id = qq.id
       WHERE qq.quiz_id = ?
       ORDER BY qq.position, qq.id, qo.position, qo.id`,
      [quizId],
    );
    const questionMap = new Map();
    for (const row of questions) {
      if (!questionMap.has(row.id)) {
        questionMap.set(row.id, {
          id: row.id,
          quiz_id: row.quiz_id,
          question_text: row.question_text,
          question_type: row.question_type,
          position: row.position,
          points: row.points,
          options: [],
        });
      }
      if (row.option_id != null) {
        questionMap.get(row.id).options.push({
          id: row.option_id,
          option_text: row.option_text,
          is_correct: Boolean(row.is_correct),
          position: row.option_position,
        });
      }
    }
    res.json({ quiz: { ...quiz, questions: [...questionMap.values()] } });
  } catch (error) {
    next(error);
  }
});

router.post("/:courseId/quizzes/:quizId/questions", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const quizId = Number(req.params.quizId);
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(quizId) || quizId < 1) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }
  const parsed = quizQuestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid quiz question data." });
    return;
  }
  const { question_text, question_type, points, options } = parsed.data;
  const isObjective = question_type === "multiple_choice" || question_type === "true_false";
  if (isObjective && (options.length < 2 || options.filter((option) => option.isCorrect).length !== 1)) {
    res.status(400).json({ error: "Objective questions need at least two options and exactly one correct answer." });
    return;
  }
  if (!isObjective && options.length > 0) {
    res.status(400).json({ error: "Written questions cannot include answer options." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[quiz]] = await connection.execute(
      "SELECT id FROM quizzes WHERE id = ? AND course_id = ? FOR UPDATE",
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attemptCount]] = await connection.execute(
      "SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ?",
      [quizId],
    );
    if (Number(attemptCount.total) > 0) {
      await connection.rollback();
      res.status(409).json({ error: "Questions cannot be changed after students have started this quiz." });
      return;
    }
    const [[totals]] = await connection.execute(
      "SELECT COUNT(*) AS question_count, COALESCE(SUM(points), 0) AS total_points FROM quiz_questions WHERE quiz_id = ?",
      [quizId],
    );
    if (Number(totals.question_count) >= 100 || Number(totals.total_points) + points > 65535) {
      await connection.rollback();
      res.status(400).json({ error: "This quiz has reached its question or total-points limit." });
      return;
    }

    const [questionResult] = await connection.execute(
      `INSERT INTO quiz_questions (quiz_id, question_text, question_type, position, points)
       VALUES (?, ?, ?, ?, ?)`,
      [quizId, question_text, question_type, Number(totals.question_count), points],
    );
    for (const [position, option] of options.entries()) {
      await connection.execute(
        "INSERT INTO quiz_options (question_id, option_text, is_correct, position) VALUES (?, ?, ?, ?)",
        [questionResult.insertId, option.text, option.isCorrect, position],
      );
    }
    await connection.commit();
    await logAdminAction(req.user.id, "create_quiz_question", "quiz_question", questionResult.insertId, {
      course_id: courseId,
      quiz_id: quizId,
      question_type,
    });
    res.status(201).json({ id: questionResult.insertId, quiz_id: quizId, question_text, question_type, points });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.delete("/:courseId/quizzes/:quizId/questions/:questionId", async (req, res, next) => {
  const courseId = Number(req.params.courseId);
  const quizId = Number(req.params.quizId);
  const questionId = Number(req.params.questionId);
  if (![courseId, quizId, questionId].every((id) => Number.isSafeInteger(id) && id > 0)) {
    res.status(400).json({ error: "Valid course, quiz, and question IDs are required." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[quiz]] = await connection.execute(
      "SELECT id FROM quizzes WHERE id = ? AND course_id = ? FOR UPDATE",
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attemptCount]] = await connection.execute(
      "SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ?",
      [quizId],
    );
    if (Number(attemptCount.total) > 0) {
      await connection.rollback();
      res.status(409).json({ error: "Questions cannot be changed after students have started this quiz." });
      return;
    }
    const [result] = await connection.execute(
      "DELETE FROM quiz_questions WHERE id = ? AND quiz_id = ?",
      [questionId, quizId],
    );
    if (!result.affectedRows) {
      await connection.rollback();
      res.status(404).json({ error: "Question not found in this quiz." });
      return;
    }
    await connection.commit();
    await logAdminAction(req.user.id, "delete_quiz_question", "quiz_question", questionId, {
      course_id: courseId,
      quiz_id: quizId,
    });
    res.json({ success: true, deleted: true });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

// ==================== ASSIGNMENTS ====================

// Create assignment
router.post("/:courseId/assignments", async (req, res, next) => {
  const courseId = parseInt(req.params.courseId);
  const parsed = assignmentSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid assignment data." });
    return;
  }

  try {
    const { title, description, due_date, max_score, lesson_id } = parsed.data;

    const [result] = await pool.execute(
      `INSERT INTO assignments (course_id, lesson_id, title, description, due_date, max_score)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [courseId, lesson_id || null, title, description, due_date, max_score]
    );

    res.status(201).json({
      id: result.insertId,
      course_id: courseId,
      ...parsed.data,
    });
  } catch (error) {
    next(error);
  }
});

// Update assignment
router.patch("/:courseId/assignments/:assignmentId", async (req, res, next) => {
  const assignmentId = parseInt(req.params.assignmentId);
  const parsed = assignmentSchema.partial().safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid assignment data." });
    return;
  }

  try {
    const data = parsed.data;
    const fields = [];
    const values = [];

    Object.entries(data).forEach(([key, value]) => {
      fields.push(`${key} = ?`);
      values.push(value);
    });

    values.push(assignmentId);

    const [result] = await pool.execute(
      `UPDATE assignments SET ${fields.join(", ")} WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Assignment not found." });
      return;
    }

    res.json({ success: true, id: assignmentId, ...data });
  } catch (error) {
    next(error);
  }
});

// Delete assignment
router.delete("/:courseId/assignments/:assignmentId", async (req, res, next) => {
  const assignmentId = parseInt(req.params.assignmentId);

  try {
    const [result] = await pool.execute(`DELETE FROM assignments WHERE id = ?`, [assignmentId]);

    if (!result.affectedRows) {
      res.status(404).json({ error: "Assignment not found." });
      return;
    }

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// ==================== COURSE STATISTICS ====================

// Get course statistics and analytics
router.get("/:id/stats", async (req, res, next) => {
  try {
    const courseId = parseInt(req.params.id);

    const [[stats]] = await pool.execute(
      `SELECT 
        COUNT(DISTINCT ce.user_id) as total_students,
        COUNT(DISTINCT CASE WHEN ce.enrollment_status = 'active' THEN ce.user_id END) as active_students,
        COUNT(DISTINCT CASE WHEN ce.certificate_earned THEN ce.user_id END) as completed_students,
        AVG(ce.progress_percent) as avg_progress,
        COUNT(DISTINCT l.id) as total_lessons,
        COUNT(DISTINCT q.id) as total_quizzes,
        COUNT(DISTINCT a.id) as total_assignments
       FROM courses c
       LEFT JOIN course_enrollments ce ON c.id = ce.course_id
       LEFT JOIN lessons l ON c.id = l.course_id
       LEFT JOIN quizzes q ON c.id = q.course_id
       LEFT JOIN assignments a ON c.id = a.course_id
       WHERE c.id = ?`,
      [courseId]
    );

    res.json({
      course_id: courseId,
      ...stats,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
