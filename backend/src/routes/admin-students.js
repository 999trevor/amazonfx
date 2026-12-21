import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";
import { parsePageLimit } from "../utils/pagination.js";

const router = Router();

router.use(requireUser, requireAdmin);

// Get all students with search and filters
router.get("/", async (req, res, next) => {
  const pagination = parsePageLimit(req.query, { defaultLimit: 50, maxLimit: 100 });
  if ("error" in pagination) {
    res.status(400).json({ error: pagination.error });
    return;
  }
  try {
    const { search, status, role } = req.query;
    
    let query = `
      SELECT 
        u.id,
        u.name,
        u.email,
        u.role,
        u.status,
        u.created_at,
        u.last_login_at,
        COALESCE(enrollment_counts.enrolled_courses, 0) as enrolled_courses,
        COALESCE(enrollment_counts.completed_courses, 0) as completed_courses
      FROM users u
      LEFT JOIN (
        SELECT user_id,
               COUNT(DISTINCT course_id) as enrolled_courses,
               SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) as completed_courses
        FROM course_enrollments
        GROUP BY user_id
      ) enrollment_counts ON u.id = enrollment_counts.user_id
      WHERE 1=1
    `;
    
    const params = [];
    
    if (search) {
      query += ` AND (u.name LIKE ? OR u.email LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }
    
    if (status) {
      query += ` AND u.status = ?`;
      params.push(status);
    }
    
    if (role) {
      query += ` AND u.role = ?`;
      params.push(role);
    }
    
    query += ` ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`;
    params.push(pagination.limit, pagination.offset);
    
    const [students] = await pool.execute(query, params);
    
    // Get total count for pagination
    let countQuery = `SELECT COUNT(*) as total FROM users WHERE 1=1`;
    const countParams = [];
    
    if (search) {
      countQuery += ` AND (name LIKE ? OR email LIKE ?)`;
      countParams.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      countQuery += ` AND status = ?`;
      countParams.push(status);
    }
    if (role) {
      countQuery += ` AND role = ?`;
      countParams.push(role);
    }
    
    const [[{ total }]] = await pool.execute(countQuery, countParams);
    
    res.json({
      students,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        pages: Math.ceil(total / pagination.limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get student profile details
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    
    // Get user details
    const [[user]] = await pool.execute(
      `SELECT id, name, email, role, status, created_at, last_login_at, updated_at 
       FROM users WHERE id = ?`,
      [id]
    );
    
    if (!user) {
      res.status(404).json({ error: "Student not found." });
      return;
    }
    
    // Get enrollment history
    const [enrollments] = await pool.execute(
      `SELECT 
        ce.course_id,
        c.title as course_title,
        c.level,
        ce.enrolled_at,
        ce.completed_at,
        ce.progress_percent,
        ce.last_accessed_at,
        ce.payment_status,
        ce.payment_amount,
        ce.payment_method
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.user_id = ?
       ORDER BY ce.enrolled_at DESC`,
      [id]
    );
    
    // Get payment history
    const [payments] = await pool.execute(
      `SELECT 
        p.id,
        p.amount,
        p.currency,
        p.payment_method,
        p.status,
        p.provider_transaction_id,
        p.created_at,
        p.completed_at,
        c.title as course_title
       FROM payments p
       LEFT JOIN courses c ON p.course_id = c.id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC`,
      [id]
    );
    
    // Get community activity
    const [[activity]] = await pool.execute(
      `SELECT 
        COUNT(DISTINCT p.id) as posts_count,
        COUNT(DISTINCT pc.id) as comments_count,
        COUNT(DISTINCT pr.id) as reactions_count
       FROM users u
       LEFT JOIN posts p ON u.id = p.user_id
       LEFT JOIN post_comments pc ON u.id = pc.user_id
       LEFT JOIN post_reactions pr ON u.id = pr.user_id
       WHERE u.id = ?`,
      [id]
    );
    
    res.json({
      user,
      enrollments,
      payments,
      activity,
    });
  } catch (error) {
    next(error);
  }
});

// Update student status (suspend/activate)
router.patch("/:id/status", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const statusSchema = z.enum(["active", "suspended", "deleted"]);
    const parsed = statusSchema.safeParse(req.body.status);
    
    if (!parsed.success) {
      res.status(400).json({ error: "Valid status required (active, suspended, or deleted)." });
      return;
    }
    
    const [result] = await pool.execute(
      `UPDATE users
       SET token_version = token_version + IF(status <> ?, 1, 0),
           status = ?
       WHERE id = ?`,
      [parsed.data, parsed.data, id]
    );
    
    if (!result.affectedRows) {
      res.status(404).json({ error: "Student not found." });
      return;
    }
    
    // Log admin action
    await logAdminAction(req.user.id, 'update_user_status', 'user', id, {
      new_status: parsed.data,
    });
    
    res.json({ success: true, status: parsed.data });
  } catch (error) {
    next(error);
  }
});

// Update student role
router.patch("/:id/role", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const role = z.enum(["member", "admin"]).safeParse(req.body.role);
    
    if (!role.success) {
      res.status(400).json({ error: "Valid role required (member or admin)." });
      return;
    }
    
    // Prevent removing own admin role
    if (Number(req.user.id) === id && role.data !== "admin") {
      res.status(400).json({ error: "You cannot remove your own administrator role." });
      return;
    }
    
    // Check if last admin
    if (role.data === "member") {
      const [[target]] = await pool.execute("SELECT role FROM users WHERE id = ?", [id]);
      if (target && target.role === "admin") {
        const [[admins]] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
        if (Number(admins.total) <= 1) {
          res.status(409).json({ error: "Cannot demote the last administrator." });
          return;
        }
      }
    }
    
    const [result] = await pool.execute(
      "UPDATE users SET role = ? WHERE id = ?",
      [role.data, id]
    );
    
    if (!result.affectedRows) {
      res.status(404).json({ error: "Student not found." });
      return;
    }
    
    // Log admin action
    await logAdminAction(req.user.id, 'update_user_role', 'user', id, {
      new_role: role.data,
    });
    
    res.json({ success: true, role: role.data });
  } catch (error) {
    next(error);
  }
});

// Delete student account
router.delete("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    
    // Prevent deleting own account
    if (Number(req.user.id) === id) {
      res.status(400).json({ error: "You cannot delete your own account." });
      return;
    }
    
    // Check if user exists
    const [[user]] = await pool.execute("SELECT id FROM users WHERE id = ?", [id]);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    
    // Delete related data
    await pool.execute("DELETE FROM course_enrollments WHERE user_id = ?", [id]);
    await pool.execute("DELETE FROM payments WHERE user_id = ?", [id]);
    await pool.execute("DELETE FROM posts WHERE user_id = ?", [id]);
    await pool.execute("DELETE FROM post_comments WHERE user_id = ?", [id]);
    await pool.execute("DELETE FROM post_reactions WHERE user_id = ?", [id]);
    await pool.execute("DELETE FROM journal_trades WHERE user_id = ?", [id]);
    
    // Delete user
    const [result] = await pool.execute("DELETE FROM users WHERE id = ?", [id]);
    
    if (!result.affectedRows) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    
    // Log admin action
    await logAdminAction(req.user.id, 'delete_user', 'user', id, {
      deleted_user_id: id,
    });
    
    res.json({ success: true, message: "User deleted successfully" });
  } catch (error) {
    next(error);
  }
});

export default router;
