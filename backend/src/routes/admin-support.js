import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";
import { createNotification } from "../utils/notifications.js";

const router = Router();
const idSchema = z.string().regex(/^\d{1,20}$/);
const replySchema = z.object({
  message: z.string().trim().min(2).max(5000),
});
const statusSchema = z.enum(["open", "in_progress", "awaiting_member", "resolved", "closed"]);
const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many replies. Please wait a moment before sending another message." },
});

router.use(requireUser, requireAdmin);

router.get("/tickets", async (req, res, next) => {
  const status = req.query.status ?? "all";
  if (typeof status !== "string" || (status !== "all" && !statusSchema.safeParse(status).success)) {
    res.status(400).json({ error: "Choose a valid support ticket status." });
    return;
  }
  try {
    const statusClause = status === "all" ? "" : "AND t.status = ?";
    const params = status === "all" ? [] : [status];
    const [tickets] = await pool.execute(
      `SELECT t.id, t.user_id, t.subject, t.category, t.status, t.created_at, t.updated_at,
              u.name AS member_name, u.email AS member_email,
              (SELECT m.message FROM support_ticket_messages m
               WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS latest_message,
              (SELECT m.sender_role FROM support_ticket_messages m
               WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS latest_sender_role
       FROM support_tickets t
       JOIN users u ON u.id = t.user_id
       WHERE 1 = 1 ${statusClause}
       ORDER BY FIELD(t.status, 'open', 'in_progress', 'awaiting_member', 'resolved', 'closed'),
                t.updated_at DESC, t.id DESC
       LIMIT 200`,
      params,
    );
    res.json({ tickets });
  } catch (error) {
    next(error);
  }
});

router.get("/tickets/:id/messages", async (req, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "A valid support ticket ID is required." });
    return;
  }
  try {
    const [[ticket]] = await pool.execute(
      `SELECT t.id, t.user_id, t.subject, t.category, t.status, t.created_at, t.updated_at,
              u.name AS member_name, u.email AS member_email
       FROM support_tickets t
       JOIN users u ON u.id = t.user_id
       WHERE t.id = ?`,
      [parsedId.data],
    );
    if (!ticket) {
      res.status(404).json({ error: "Support ticket not found." });
      return;
    }
    const [messages] = await pool.execute(
      `SELECT m.id, m.sender_role, m.message, m.created_at,
              u.name AS sender_name
       FROM support_ticket_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = ?
       ORDER BY m.id`,
      [ticket.id],
    );
    res.json({ ticket, messages });
  } catch (error) {
    next(error);
  }
});

router.post("/tickets/:id/messages", messageLimiter, async (req, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  const parsedBody = replySchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "A valid support ticket ID is required." });
    return;
  }
  if (!parsedBody.success) {
    res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Reply is invalid." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[ticket]] = await connection.execute(
      "SELECT id, user_id, subject, status FROM support_tickets WHERE id = ? FOR UPDATE",
      [parsedId.data],
    );
    if (!ticket) {
      await connection.rollback();
      res.status(404).json({ error: "Support ticket not found." });
      return;
    }
    if (ticket.status === "closed") {
      await connection.rollback();
      res.status(409).json({ error: "This ticket is closed. Reopen it before sending a reply." });
      return;
    }
    const [result] = await connection.execute(
      "INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message) VALUES (?, ?, 'admin', ?)",
      [ticket.id, req.user.id, parsedBody.data.message],
    );
    await connection.execute(
      "UPDATE support_tickets SET status = 'awaiting_member', updated_at = UTC_TIMESTAMP() WHERE id = ?",
      [ticket.id],
    );
    await connection.commit();
    const [[message]] = await pool.execute(
      `SELECT m.id, m.sender_role, m.message, m.created_at, u.name AS sender_name
       FROM support_ticket_messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`,
      [result.insertId],
    );
    await logAdminAction(req.user.id, "reply_support_ticket", "support_ticket", ticket.id, { messageId: message.id });
    await createNotification(
      ticket.user_id,
      "support",
      ticket.id,
      "support_ticket",
      "Support replied to your request",
      `There’s a new reply on “${ticket.subject}”.`,
      req.user.id,
    );
    res.status(201).json({ message });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.patch("/tickets/:id/status", async (req, res, next) => {
  const parsedId = idSchema.safeParse(req.params.id);
  const parsedStatus = statusSchema.safeParse(req.body?.status);
  if (!parsedId.success) {
    res.status(400).json({ error: "A valid support ticket ID is required." });
    return;
  }
  if (!parsedStatus.success) {
    res.status(400).json({ error: "Choose a valid support ticket status." });
    return;
  }
  try {
    const [result] = await pool.execute(
      "UPDATE support_tickets SET status = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?",
      [parsedStatus.data, parsedId.data],
    );
    if (!result.affectedRows) {
      res.status(404).json({ error: "Support ticket not found." });
      return;
    }
    await logAdminAction(req.user.id, "update_support_ticket_status", "support_ticket", Number(parsedId.data), {
      status: parsedStatus.data,
    });
    res.json({ status: parsedStatus.data });
  } catch (error) {
    next(error);
  }
});

export default router;
