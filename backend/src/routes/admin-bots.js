import { Router } from "express";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import express from "express";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { botSchema } from "../bot-schema.js";
import { isBotDemoVideoUrl } from "../bot-demo-video-links.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";
import {
  BOT_DEMO_VIDEO_KEY_PATTERN,
  BOT_DEMO_VIDEO_MAX_BYTES,
  getBotDemoVideoExtension,
} from "../bot-video.js";
import {
  BOT_PACKAGE_KEY_PATTERN,
  BOT_PACKAGE_MAX_BYTES,
  getBotPackageExtension,
} from "../bot-package.js";

const router = Router();
const idPattern = /^\d{1,20}$/;
const packageDirectory = config.botPackageStorageDir;
const demoVideoDirectory = config.botDemoVideoStorageDir;

const selectBot = `SELECT id, slug, name, description, monthly_price, currency,
                          platform_compatibility, setup_information, specifications,
                          test_type, test_period, test_methodology, test_data_source,
                          cost_assumptions, risk_disclosure, demo_video_url,
                          demo_video_file_name, performance_report_url,
                          package_file_key,
                          package_file_name, listing_status,
                          created_at, updated_at
                   FROM bot_products`;
const botDemoVideoSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).default(""),
  video_url: z.string().trim().url().max(1000).refine(
    isBotDemoVideoUrl,
    "Videos must use a valid YouTube or Vimeo HTTPS video link.",
  ),
});

router.use(requireUser, requireAdmin);

router.get("/", async (_req, res, next) => {
  try {
    const [bots] = await pool.execute(`${selectBot} ORDER BY id`);
    res.json({ bots });
  } catch (error) {
    next(error);
  }
});

router.get("/sales", async (_req, res, next) => {
  try {
    const [revenue] = await pool.execute(
      `SELECT currency, COUNT(*) AS completed_payments, SUM(amount) AS gross_revenue,
              SUM(CASE WHEN completed_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)
                       THEN amount ELSE 0 END) AS revenue_last_30_days
       FROM bot_payments
       WHERE status = 'completed'
       GROUP BY currency
       ORDER BY currency`,
    );
    const [paymentStatuses] = await pool.execute(
      `SELECT status, COUNT(*) AS payment_count
       FROM bot_payments
       GROUP BY status
       ORDER BY status`,
    );
    const [[subscriptions]] = await pool.execute(
      `SELECT
         SUM(CASE WHEN status = 'active' AND ends_at > UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'active' AND ends_at > UTC_TIMESTAMP()
                       AND ends_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS expiring_soon
       FROM bot_subscriptions`,
    );
    const [products] = await pool.execute(
      `SELECT b.id, b.name, b.currency,
              COALESCE(p.completed_payments, 0) AS completed_payments,
              COALESCE(p.gross_revenue, 0) AS gross_revenue,
              COALESCE(s.active_subscriptions, 0) AS active_subscriptions
       FROM bot_products b
       LEFT JOIN (
         SELECT bot_id, COUNT(*) AS completed_payments, SUM(amount) AS gross_revenue
         FROM bot_payments
         WHERE status = 'completed'
         GROUP BY bot_id
       ) p ON p.bot_id = b.id
       LEFT JOIN (
         SELECT bot_id, COUNT(*) AS active_subscriptions
         FROM bot_subscriptions
         WHERE status = 'active' AND ends_at > UTC_TIMESTAMP()
         GROUP BY bot_id
       ) s ON s.bot_id = b.id
       ORDER BY gross_revenue DESC, b.name`,
    );
    const [recentPayments] = await pool.execute(
      `SELECT p.id, p.amount, p.currency, p.provider_reference, p.status,
              p.created_at, p.completed_at, b.name AS bot_name,
              u.name AS customer_name, u.email AS customer_email
       FROM bot_payments p
       JOIN bot_products b ON b.id = p.bot_id
       JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 50`,
    );

    res.json({
      revenue,
      payment_statuses: paymentStatuses,
      subscriptions: {
        active: Number(subscriptions.active ?? 0),
        expiring_soon: Number(subscriptions.expiring_soon ?? 0),
      },
      products,
      recent_payments: recentPayments,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  const parsed = botSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Bot details are invalid." });
    return;
  }
  try {
    const bot = parsed.data;
    const baseSlug = bot.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    if (!baseSlug) {
      res.status(400).json({ error: "The bot name must include letters or numbers." });
      return;
    }
    const [existing] = await pool.execute("SELECT id FROM bot_products WHERE slug = ?", [baseSlug]);
    if (existing.length) {
      res.status(409).json({ error: "A bot with this name already exists. Choose a distinct product name." });
      return;
    }
    const [result] = await pool.execute(
      `INSERT INTO bot_products
        (slug, name, description, monthly_price, currency, platform_compatibility,
         setup_information, specifications, test_type, test_period, test_methodology,
         test_data_source, cost_assumptions, risk_disclosure, demo_video_url,
         performance_report_url, listing_status)
       VALUES (?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        baseSlug,
        bot.name,
        bot.description,
        bot.monthly_price,
        bot.platform_compatibility,
        bot.setup_information,
        bot.specifications,
        bot.test_type,
        bot.test_period,
        bot.test_methodology,
        bot.test_data_source,
        bot.cost_assumptions,
        bot.risk_disclosure,
        bot.demo_video_url,
        bot.performance_report_url,
        bot.listing_status,
      ],
    );
    const [[createdBot]] = await pool.execute(`${selectBot} WHERE id = ?`, [result.insertId]);
    await logAdminAction(req.user.id, "create_bot_listing", "bot_product", createdBot.id, bot);
    res.status(201).json({ bot: createdBot });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid bot ID is required." });
    return;
  }
  const parsed = botSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Bot details are invalid." });
    return;
  }

  try {
    const [[existingBot]] = await pool.execute(
      "SELECT id FROM bot_products WHERE id = ?",
      [req.params.id],
    );
    if (!existingBot) {
      res.status(404).json({ error: "Bot not found." });
      return;
    }

    const bot = parsed.data;
    await pool.execute(
      `UPDATE bot_products
       SET name = ?, description = ?, monthly_price = ?,
           platform_compatibility = ?, setup_information = ?, specifications = ?,
           test_type = ?, test_period = ?, test_methodology = ?, test_data_source = ?,
           cost_assumptions = ?, risk_disclosure = ?, demo_video_url = ?, performance_report_url = ?,
           listing_status = ?
       WHERE id = ?`,
      [
        bot.name,
        bot.description,
        bot.monthly_price,
        bot.platform_compatibility,
        bot.setup_information,
        bot.specifications,
        bot.test_type,
        bot.test_period,
        bot.test_methodology,
        bot.test_data_source,
        bot.cost_assumptions,
        bot.risk_disclosure,
        bot.demo_video_url,
        bot.performance_report_url,
        bot.listing_status,
        req.params.id,
      ],
    );
    const [[updatedBot]] = await pool.execute(`${selectBot} WHERE id = ?`, [req.params.id]);
    await logAdminAction(req.user.id, "update_bot_listing", "bot_product", updatedBot.id, bot);
    res.json({ bot: updatedBot });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/videos", async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid bot ID is required." });
    return;
  }
  try {
    const [[bot]] = await pool.execute("SELECT id FROM bot_products WHERE id = ?", [req.params.id]);
    if (!bot) {
      res.status(404).json({ error: "Bot not found." });
      return;
    }
    const [videos] = await pool.execute(
      `SELECT id, title, description, video_url, position, created_at, updated_at
       FROM bot_demo_videos WHERE bot_id = ? ORDER BY position, id`,
      [req.params.id],
    );
    res.json({ videos });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/videos", async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid bot ID is required." });
    return;
  }
  const parsed = botDemoVideoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Video details are invalid." });
    return;
  }
  try {
    const [[bot]] = await pool.execute("SELECT id FROM bot_products WHERE id = ?", [req.params.id]);
    if (!bot) {
      res.status(404).json({ error: "Bot not found." });
      return;
    }
    const [[position]] = await pool.execute(
      "SELECT COALESCE(MAX(position), 0) + 1 AS next_position FROM bot_demo_videos WHERE bot_id = ?",
      [bot.id],
    );
    const [result] = await pool.execute(
      `INSERT INTO bot_demo_videos (bot_id, title, description, video_url, position)
       VALUES (?, ?, ?, ?, ?)`,
      [bot.id, parsed.data.title, parsed.data.description, parsed.data.video_url, position.next_position],
    );
    const [[video]] = await pool.execute(
      `SELECT id, title, description, video_url, position, created_at, updated_at
       FROM bot_demo_videos WHERE id = ? AND bot_id = ?`,
      [result.insertId, bot.id],
    );
    await logAdminAction(req.user.id, "create_bot_demo_video_link", "bot_product", bot.id, {
      video_id: video.id,
      title: video.title,
      video_url: video.video_url,
    });
    res.status(201).json({ video });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/videos/:videoId", async (req, res, next) => {
  if (!idPattern.test(req.params.id) || !idPattern.test(req.params.videoId)) {
    res.status(400).json({ error: "Valid bot and video IDs are required." });
    return;
  }
  const parsed = botDemoVideoSchema.partial().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    res.status(400).json({ error: parsed.error?.issues[0]?.message ?? "At least one valid video field is required." });
    return;
  }
  try {
    const fields = [];
    const values = [];
    for (const key of ["title", "description", "video_url"]) {
      if (parsed.data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(parsed.data[key]);
      }
    }
    values.push(req.params.videoId, req.params.id);
    const [result] = await pool.execute(
      `UPDATE bot_demo_videos SET ${fields.join(", ")} WHERE id = ? AND bot_id = ?`,
      values,
    );
    if (!result.affectedRows) {
      const [[video]] = await pool.execute(
        "SELECT id FROM bot_demo_videos WHERE id = ? AND bot_id = ?",
        [req.params.videoId, req.params.id],
      );
      if (!video) {
        res.status(404).json({ error: "Bot video not found." });
        return;
      }
    }
    const [[video]] = await pool.execute(
      `SELECT id, title, description, video_url, position, created_at, updated_at
       FROM bot_demo_videos WHERE id = ? AND bot_id = ?`,
      [req.params.videoId, req.params.id],
    );
    await logAdminAction(req.user.id, "update_bot_demo_video_link", "bot_product", Number(req.params.id), {
      video_id: video.id,
      title: video.title,
    });
    res.json({ video });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id/videos/:videoId", async (req, res, next) => {
  if (!idPattern.test(req.params.id) || !idPattern.test(req.params.videoId)) {
    res.status(400).json({ error: "Valid bot and video IDs are required." });
    return;
  }
  try {
    const [result] = await pool.execute(
      "DELETE FROM bot_demo_videos WHERE id = ? AND bot_id = ?",
      [req.params.videoId, req.params.id],
    );
    if (!result.affectedRows) {
      res.status(404).json({ error: "Bot video not found." });
      return;
    }
    await logAdminAction(req.user.id, "delete_bot_demo_video_link", "bot_product", Number(req.params.id), {
      video_id: Number(req.params.videoId),
    });
    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

router.put(
  "/:id/demo-video",
  express.raw({
    type: ["video/mp4", "video/webm", "application/octet-stream"],
    limit: BOT_DEMO_VIDEO_MAX_BYTES,
  }),
  async (req, res, next) => {
    if (!idPattern.test(req.params.id)) {
      res.status(400).json({ error: "A valid bot ID is required." });
      return;
    }
    const fileName = typeof req.query.filename === "string" ? req.query.filename : "";
    const extension = getBotDemoVideoExtension(fileName, req.body);
    const contentType = req.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (
      !extension
      || (contentType !== "application/octet-stream" && contentType !== `video/${extension.slice(1)}`)
    ) {
      res.status(400).json({ error: "Upload a valid MP4 or WebM video file (maximum 100 MB)." });
      return;
    }

    const fileKey = `${randomBytes(24).toString("hex")}${extension}`;
    const filePath = path.join(demoVideoDirectory, fileKey);
    try {
      const [[bot]] = await pool.execute(
        "SELECT id, demo_video_file_key FROM bot_products WHERE id = ?",
        [req.params.id],
      );
      if (!bot) {
        res.status(404).json({ error: "Bot not found." });
        return;
      }

      await mkdir(demoVideoDirectory, { recursive: true, mode: 0o700 });
      await writeFile(filePath, req.body, { flag: "wx", mode: 0o600 });
      try {
        await pool.execute(
          "UPDATE bot_products SET demo_video_file_key = ?, demo_video_file_name = ? WHERE id = ?",
          [fileKey, fileName, bot.id],
        );
      } catch (error) {
        await unlink(filePath).catch((cleanupError) => console.error("Could not remove unreferenced demo video:", cleanupError));
        throw error;
      }

      if (BOT_DEMO_VIDEO_KEY_PATTERN.test(bot.demo_video_file_key ?? "")) {
        await unlink(path.join(demoVideoDirectory, bot.demo_video_file_key)).catch((error) => {
          if (error.code !== "ENOENT") console.error("Could not remove replaced demo video:", error);
        });
      }
      await logAdminAction(req.user.id, "upload_bot_demo_video", "bot_product", bot.id, { fileName });
      res.json({ message: "Demo setup video uploaded.", demo_video_file_name: fileName });
    } catch (error) {
      next(error);
    }
  },
);

router.delete("/:id/demo-video", async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid bot ID is required." });
    return;
  }
  try {
    const [[bot]] = await pool.execute(
      "SELECT id, demo_video_file_key FROM bot_products WHERE id = ?",
      [req.params.id],
    );
    if (!bot) {
      res.status(404).json({ error: "Bot not found." });
      return;
    }
    await pool.execute(
      "UPDATE bot_products SET demo_video_file_key = NULL, demo_video_file_name = NULL WHERE id = ?",
      [bot.id],
    );
    if (BOT_DEMO_VIDEO_KEY_PATTERN.test(bot.demo_video_file_key ?? "")) {
      await unlink(path.join(demoVideoDirectory, bot.demo_video_file_key)).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
    await logAdminAction(req.user.id, "remove_bot_demo_video", "bot_product", bot.id);
    res.json({ message: "Uploaded demo video removed." });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/package", express.raw({ type: "application/octet-stream", limit: BOT_PACKAGE_MAX_BYTES }), async (req, res, next) => {
  if (!idPattern.test(req.params.id)) {
    res.status(400).json({ error: "A valid bot ID is required." });
    return;
  }
  const fileName = typeof req.query.filename === "string" ? req.query.filename : "";
  const extension = getBotPackageExtension(fileName, req.body);
  if (!extension) {
    res.status(400).json({ error: "Upload a valid .apk, .ex4, .ex5, or .zip package (maximum 25 MB)." });
    return;
  }

  const fileKey = `${randomBytes(24).toString("hex")}${extension}`;
  const filePath = path.join(packageDirectory, fileKey);
  try {
    const [[bot]] = await pool.execute(
      "SELECT id, package_file_key FROM bot_products WHERE id = ?",
      [req.params.id],
    );
    if (!bot) {
      res.status(404).json({ error: "Bot not found." });
      return;
    }
    await mkdir(packageDirectory, { recursive: true, mode: 0o700 });
    await writeFile(filePath, req.body, { flag: "wx", mode: 0o600 });
    try {
      await pool.execute(
        "UPDATE bot_products SET package_file_key = ?, package_file_name = ? WHERE id = ?",
        [fileKey, fileName, bot.id],
      );
    } catch (error) {
      await unlink(filePath).catch((cleanupError) => console.error("Could not remove unreferenced bot package:", cleanupError));
      throw error;
    }
    if (bot.package_file_key && BOT_PACKAGE_KEY_PATTERN.test(bot.package_file_key)) {
      await unlink(path.join(packageDirectory, bot.package_file_key)).catch((error) => {
        if (error.code !== "ENOENT") console.error("Could not remove replaced bot package:", error);
      });
    }
    await logAdminAction(req.user.id, "upload_bot_package", "bot_product", bot.id, { fileName });
    res.json({ message: "Bot setup package uploaded.", package_file_name: fileName });
  } catch (error) {
    next(error);
  }
});

export default router;
