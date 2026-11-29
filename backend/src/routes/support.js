import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { pool } from "../db.js";

const router = Router();
const idSchema = z.string().regex(/^\d{1,20}$/);
const ticketSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  category: z.enum(["account", "billing", "courses", "bots", "signals", "technical", "other"]),
  message: z.string().trim().min(10).max(5000),
});
const messageSchema = z.object({
  message: z.string().trim().min(2).max(5000),
});

const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many support requests. Please wait before opening another ticket." },
});

const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many replies. Please wait a moment before sending another message." },
});

router.use(requireUser);

router.get("/tickets", async (req, res, next) => {
  try {
    const [tickets] = await pool.execute(
      `SELECT t.id, t.subject, t.category, t.status, t.created_at, t.updated_at,
              (SELECT m.message FROM support_ticket_messages m
               WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS latest_message,
              (SELECT m.sender_role FROM support_ticket_messages m
               WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS latest_sender_role
       FROM support_tickets t
       WHERE t.user_id = ?
       ORDER BY t.updated_at DESC, t.id DESC
       LIMIT 100`,
      [req.user.id],
    );
    res.json({ tickets });
  } catch (error) {
    next(error);
  }
});

router.post("/tickets", createLimiter, async (req, res, next) => {
  const parsed = ticketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Support request details are invalid." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [ticketResult] = await connection.execute(
      "INSERT INTO support_tickets (user_id, subject, category) VALUES (?, ?, ?)",
      [req.user.id, parsed.data.subject, parsed.data.category],
    );
    await connection.execute(
      "INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message) VALUES (?, ?, 'member', ?)",
      [ticketResult.insertId, req.user.id, parsed.data.message],
    );
    await connection.commit();
    const [[ticket]] = await pool.execute(
      "SELECT id, subject, category, status, created_at, updated_at FROM support_tickets WHERE id = ? AND user_id = ?",
      [ticketResult.insertId, req.user.id],
    );
    res.status(201).json({ ticket });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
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
      `SELECT id, subject, category, status, created_at, updated_at
       FROM support_tickets WHERE id = ? AND user_id = ?`,
      [parsedId.data, req.user.id],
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
  const parsedBody = messageSchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "A valid support ticket ID is required." });
    return;
  }
  if (!parsedBody.success) {
    res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Message is invalid." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[ticket]] = await connection.execute(
      "SELECT id, status FROM support_tickets WHERE id = ? AND user_id = ? FOR UPDATE",
      [parsedId.data, req.user.id],
    );
    if (!ticket) {
      await connection.rollback();
      res.status(404).json({ error: "Support ticket not found." });
      return;
    }
    if (ticket.status === "closed") {
      await connection.rollback();
      res.status(409).json({ error: "This ticket is closed. Open a new support request for more help." });
      return;
    }
    const [result] = await connection.execute(
      "INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message) VALUES (?, ?, 'member', ?)",
      [ticket.id, req.user.id, parsedBody.data.message],
    );
    await connection.execute(
      "UPDATE support_tickets SET status = 'open', updated_at = UTC_TIMESTAMP() WHERE id = ?",
      [ticket.id],
    );
    await connection.commit();
    const [[message]] = await pool.execute(
      `SELECT m.id, m.sender_role, m.message, m.created_at, u.name AS sender_name
       FROM support_ticket_messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`,
      [result.insertId],
    );
    res.status(201).json({ message });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

export default router;
