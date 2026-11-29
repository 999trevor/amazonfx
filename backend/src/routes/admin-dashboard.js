import { Router } from "express";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";

const router = Router();

router.use(requireUser, requireAdmin);

// Dashboard overview with comprehensive statistics
router.get("/overview", async (_req, res, next) => {
  try {
    // User statistics
    const [[users]] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE status = 'active'");
    const [[totalUsers]] = await pool.execute("SELECT COUNT(*) AS total FROM users");
    const [[newUsers]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM users WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)"
    );
    
    // Course statistics
    const [[courses]] = await pool.execute("SELECT COUNT(*) AS total FROM courses");
    const [[publishedCourses]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM courses WHERE status = 'published'"
    );
    
    // Enrollment statistics
    const [[enrollments]] = await pool.execute("SELECT COUNT(*) AS total FROM course_enrollments");
    const [[completedCourses]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM course_enrollments WHERE completed_at IS NOT NULL"
    );
    const [[recentEnrollments]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM course_enrollments WHERE enrolled_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)"
    );
    
    // Payment statistics
    const [[confirmedPayments]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM payments WHERE status = 'completed'"
    );
    const [revenueByCurrency] = await pool.execute(
      `SELECT currency, SUM(amount) AS amount FROM payments
       WHERE status = 'completed' GROUP BY currency ORDER BY currency`
    );
    const [[pendingPayments]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM payments WHERE status = 'pending'"
    );
    const [pendingByCurrency] = await pool.execute(
      `SELECT currency, SUM(amount) AS amount FROM payments
       WHERE status = 'pending' GROUP BY currency ORDER BY currency`
    );
    const [[failedPayments]] = await pool.execute(
      "SELECT COUNT(*) AS total FROM payments WHERE status = 'failed'"
    );
    
    // Community statistics
    const [[posts]] = await pool.execute("SELECT COUNT(*) AS total FROM posts WHERE moderation_status = 'approved'");
    const [[reportedPosts]] = await pool.execute("SELECT COUNT(*) AS total FROM posts WHERE report_count > 0");
    
    res.json({
      users: {
        total: totalUsers.total || 0,
        active: users.total || 0,
        newThisMonth: newUsers.total || 0,
      },
      courses: {
        total: courses.total || 0,
        published: publishedCourses.total || 0,
      },
      enrollments: {
        total: enrollments.total || 0,
        completed: completedCourses.total || 0,
        recentWeek: recentEnrollments.total || 0,
      },
      payments: {
        confirmed: confirmedPayments.total || 0,
        revenueByCurrency,
        pending: pendingPayments.total || 0,
        pendingByCurrency,
        failed: failedPayments.total || 0,
      },
      community: {
        posts: posts.total || 0,
        reported: reportedPosts.total || 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Registration trend (last 30 days)
router.get("/trends/registrations", async (_req, res, next) => {
  try {
    const [results] = await pool.execute(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as count
      FROM users
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `);
    res.json({ data: results });
  } catch (error) {
    next(error);
  }
});

// Revenue trend (last 30 days)
router.get("/trends/revenue", async (_req, res, next) => {
  try {
    const [results] = await pool.execute(`
      SELECT 
        DATE(completed_at) as date,
        currency,
        SUM(amount) as revenue,
        COUNT(*) as transactions
      FROM payments
      WHERE status = 'completed' 
        AND completed_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(completed_at), currency
      ORDER BY date ASC, currency ASC
    `);
    res.json({ data: results });
  } catch (error) {
    next(error);
  }
});

// Enrollment trend (last 30 days)
router.get("/trends/enrollments", async (_req, res, next) => {
  try {
    const [results] = await pool.execute(`
      SELECT 
        DATE(enrolled_at) as date,
        COUNT(*) as count
      FROM course_enrollments
      WHERE enrolled_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(enrolled_at)
      ORDER BY date ASC
    `);
    res.json({ data: results });
  } catch (error) {
    next(error);
  }
});

// Popular courses
router.get("/popular-courses", async (_req, res, next) => {
  try {
    const [results] = await pool.execute(`
      SELECT 
        c.id,
        c.title,
        c.level,
        COUNT(ce.user_id) as enrollment_count,
        SUM(CASE WHEN ce.completed_at IS NOT NULL THEN 1 ELSE 0 END) as completion_count
      FROM courses c
      LEFT JOIN course_enrollments ce ON c.id = ce.course_id
      WHERE c.status = 'published'
      GROUP BY c.id, c.title, c.level
      ORDER BY enrollment_count DESC
      LIMIT 10
    `);
    res.json({ courses: results });
  } catch (error) {
    next(error);
  }
});

// Recent activity
router.get("/recent-activity", async (_req, res, next) => {
  try {
    // Recent registrations
    const [registrations] = await pool.execute(`
      SELECT id, name, email, created_at, 'registration' as activity_type
      FROM users
      ORDER BY created_at DESC
      LIMIT 10
    `);
    
    // Recent enrollments
    const [enrollments] = await pool.execute(`
      SELECT 
        CONCAT(ce.user_id, '-', ce.course_id) as id,
        ce.enrolled_at,
        u.name as user_name,
        c.title as course_title,
        ce.payment_amount,
        ce.payment_status,
        'enrollment' as activity_type
      FROM course_enrollments ce
      JOIN users u ON ce.user_id = u.id
      JOIN courses c ON ce.course_id = c.id
      ORDER BY ce.enrolled_at DESC
      LIMIT 10
    `);
    
    // Recent payments
    const [payments] = await pool.execute(`
      SELECT 
        p.created_at,
        u.name as user_name,
        c.title as course_title,
        p.amount,
        p.currency,
        p.status,
        'payment' as activity_type
      FROM payments p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN courses c ON p.course_id = c.id
      ORDER BY p.created_at DESC
      LIMIT 10
    `);
    
    res.json({
      registrations,
      enrollments,
      payments,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
