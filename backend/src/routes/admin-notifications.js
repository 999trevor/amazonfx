import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { createMemberAnnouncement } from "../utils/notifications.js";
import { logAdminAction } from "../utils/audit.js";

const router = Router();
const announcementSchema = z.object({
  title: z.string().trim().min(4).max(160),
  message: z.string().trim().min(10).max(5000),
});
const announcementLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many announcements. Please try again later." },
});

router.use(requireUser, requireAdmin);

router.get("/overview", async (_req, res, next) => {
  try {
    const [[audience]] = await pool.execute(
      "SELECT COUNT(*) AS active_members FROM users WHERE role = 'member' AND status = 'active'",
    );
    const [announcements] = await pool.execute(
      `SELECT n.title, n.message, MIN(n.created_at) AS sent_at,
              COUNT(DISTINCT n.user_id) AS recipient_count,
              u.name AS sender_name
       FROM notifications n
       LEFT JOIN users u ON u.id = n.actor_id
       WHERE n.type = 'announcement'
       GROUP BY n.title, n.message, n.actor_id, u.name, DATE_FORMAT(n.created_at, '%Y-%m-%d %H:%i:%s')
       ORDER BY sent_at DESC
       LIMIT 20`,
    );
    res.json({
      active_members: Number(audience.active_members),
      announcements,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/announcements", announcementLimiter, async (req, res, next) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Announcement details are invalid." });
    return;
  }

  try {
    const recipients = await createMemberAnnouncement({
      actorId: req.user.id,
      title: parsed.data.title,
      message: parsed.data.message,
    });
    await logAdminAction(req.user.id, "send_member_announcement", "notification", null, {
      title: parsed.data.title,
      recipientCount: recipients,
    });
    res.status(201).json({ recipients });
  } catch (error) {
    next(error);
  }
});

export default router;
