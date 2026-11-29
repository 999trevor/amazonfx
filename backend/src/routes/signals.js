import { Router } from "express";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { signalCreateSchema, signalStatusSchema } from "../signal-schema.js";
import { createNotificationForMembers } from "../utils/notifications.js";

const router = Router();
const idPattern = /^\d{1,20}$/;
const signalSelect = `SELECT s.id, s.symbol, s.direction, s.entry_price, s.stop_loss, s.take_profit,
                             s.timeframe, s.analysis, s.status, s.created_at, s.updated_at,
                             COALESCE(u.name, 'AmazonFX Team') AS publisher_name
                      FROM trade_signals s
                      LEFT JOIN users u ON u.id = s.created_by`;

router.use(requireUser);

router.get("/", async (_req, res, next) => {
  try {
    const [signals] = await pool.execute(
      `${signalSelect}
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT 100`,
    );
    res.json({ signals });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAdmin, async (req, res, next) => {
  const parsed = signalCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Signal details are invalid." });
    return;
  }

  try {
    const signal = parsed.data;
    const [result] = await pool.execute(
      `INSERT INTO trade_signals
        (symbol, direction, entry_price, stop_loss, take_profit, timeframe, analysis, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        signal.symbol,
        signal.direction,
        signal.entry_price,
        signal.stop_loss,
        signal.take_profit,
        signal.timeframe,
        signal.analysis,
        req.user.id,
      ],
    );
    const [[createdSignal]] = await pool.execute(
      `${signalSelect} WHERE s.id = ?`,
      [result.insertId],
    );
    await createNotificationForMembers(
      "signal",
      createdSignal.id,
      "signal",
      `New ${createdSignal.direction} signal: ${createdSignal.symbol}`,
      `${createdSignal.timeframe} setup published. Review the signal details in the Signals workspace.`,
      req.user.id,
    );
    res.status(201).json({ signal: createdSignal });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", requireAdmin, async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid signal ID is required." });
    return;
  }
  const parsed = signalCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Signal details are invalid." });
    return;
  }

  try {
    const [[existingSignal]] = await pool.execute(
      "SELECT id FROM trade_signals WHERE id = ?",
      [req.params.id],
    );
    if (!existingSignal) {
      res.status(404).json({ error: "Signal not found." });
      return;
    }

    const signal = parsed.data;
    await pool.execute(
      `UPDATE trade_signals
       SET symbol = ?, direction = ?, entry_price = ?, stop_loss = ?, take_profit = ?,
           timeframe = ?, analysis = ?
       WHERE id = ?`,
      [
        signal.symbol,
        signal.direction,
        signal.entry_price,
        signal.stop_loss,
        signal.take_profit,
        signal.timeframe,
        signal.analysis,
        req.params.id,
      ],
    );
    const [[updatedSignal]] = await pool.execute(
      `${signalSelect} WHERE s.id = ?`,
      [req.params.id],
    );
    res.json({ signal: updatedSignal });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", requireAdmin, async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid signal ID is required." });
    return;
  }
  const parsed = signalStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "A valid signal status is required." });
    return;
  }

  try {
    const [[existingSignal]] = await pool.execute(
      "SELECT id FROM trade_signals WHERE id = ?",
      [req.params.id],
    );
    if (!existingSignal) {
      res.status(404).json({ error: "Signal not found." });
      return;
    }

    await pool.execute(
      `UPDATE trade_signals
       SET status = ?, closed_at = IF(? = 'active', NULL, UTC_TIMESTAMP())
       WHERE id = ?`,
      [parsed.data.status, parsed.data.status, req.params.id],
    );

    const [[signal]] = await pool.execute(
      `${signalSelect} WHERE s.id = ?`,
      [req.params.id],
    );
    res.json({ signal });
  } catch (error) {
    next(error);
  }
});

export default router;
