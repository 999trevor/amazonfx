import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { access } from "node:fs/promises";
import path from "node:path";
import rateLimit from "express-rate-limit";
import { Router } from "express";
import { requireUser } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import { BOT_DEMO_VIDEO_KEY_PATTERN } from "../bot-video.js";
import { BOT_PACKAGE_KEY_PATTERN } from "../bot-package.js";

const router = Router();
const referencePattern = /^afx-[a-f0-9]{32}$/;
const packageDirectory = config.botPackageStorageDir;

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many bot checkout attempts. Please wait before trying again." },
});

const verificationLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many payment status checks. Please wait a moment and retry." },
});

async function providerJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15_000) });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(`Paystack request failed with HTTP ${response.status}.`);
  return result;
}

async function markBotPaymentFailed(paymentId, message) {
  await pool.execute(
    `UPDATE bot_payments SET status = 'failed', error_message = ?
     WHERE id = ? AND status = 'pending'`,
    [message.slice(0, 1000), paymentId],
  );
}

async function loadBotPayment(reference) {
  const [[payment]] = await pool.execute(
    `SELECT bp.id, bp.user_id, bp.bot_id, bp.amount, bp.currency, bp.provider,
            bp.provider_reference, bp.provider_transaction_id, bp.status,
            b.name AS bot_name, b.slug AS bot_slug, b.package_file_name
     FROM bot_payments bp
     JOIN bot_products b ON b.id = bp.bot_id
     WHERE bp.provider_reference = ?`,
    [reference],
  );
  return payment ?? null;
}

async function completeBotPayment(payment, transaction) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[lockedPayment]] = await connection.execute(
      "SELECT * FROM bot_payments WHERE id = ? FOR UPDATE",
      [payment.id],
    );
    if (!lockedPayment) {
      await connection.rollback();
      return false;
    }
    if (lockedPayment.status === "completed") {
      await connection.commit();
      return true;
    }
    if (lockedPayment.status !== "pending") {
      await connection.rollback();
      return false;
    }
    if (
      transaction.currency !== lockedPayment.currency
      || transaction.amountMinor !== Math.round(Number(lockedPayment.amount) * 100)
    ) {
      await connection.execute(
        "UPDATE bot_payments SET status = 'failed', error_message = ? WHERE id = ?",
        ["The confirmed amount or currency did not match the bot checkout.", lockedPayment.id],
      );
      await connection.commit();
      return false;
    }

    await connection.execute(
      `UPDATE bot_payments
       SET status = 'completed', provider_transaction_id = ?, completed_at = UTC_TIMESTAMP(),
           error_message = NULL
       WHERE id = ?`,
      [transaction.id, lockedPayment.id],
    );
    await connection.execute(
      `INSERT INTO bot_subscriptions
        (user_id, bot_id, status, starts_at, ends_at, last_payment_id)
       VALUES (?, ?, 'active', UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 MONTH), ?)
       ON DUPLICATE KEY UPDATE
         status = 'active',
         ends_at = DATE_ADD(GREATEST(ends_at, UTC_TIMESTAMP()), INTERVAL 1 MONTH),
         last_payment_id = VALUES(last_payment_id)`,
      [lockedPayment.user_id, lockedPayment.bot_id, lockedPayment.id],
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function verifyPaystackPayment(payment) {
  const result = await providerJson(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.provider_reference)}`,
    { headers: { authorization: `Bearer ${config.paystackSecretKey}` } },
  );
  const transaction = result.data;
  if (result.status !== true || !transaction || transaction.reference !== payment.provider_reference) {
    throw new Error("Paystack could not verify this bot payment reference.");
  }
  if (transaction.status === "success") {
    const completed = await completeBotPayment(payment, {
      currency: transaction.currency,
      amountMinor: Number(transaction.amount),
      id: String(transaction.id),
    });
    if (!completed) await markBotPaymentFailed(payment.id, "The confirmed amount or currency did not match the bot checkout.");
    return completed;
  }
  if (["failed", "abandoned"].includes(transaction.status)) {
    await markBotPaymentFailed(payment.id, `Paystack payment ${transaction.status}.`);
  }
  return false;
}

router.get("/", requireUser, async (req, res, next) => {
  try {
    const [bots] = await pool.execute(
      `SELECT b.slug, b.name, b.description, b.monthly_price, b.currency,
              b.platform_compatibility, b.setup_information, b.specifications,
              b.test_type, b.test_period, b.test_methodology, b.test_data_source,
              b.cost_assumptions, b.risk_disclosure, b.demo_video_url, b.performance_report_url,
              b.package_file_name, b.package_file_key, b.demo_video_file_key,
              (b.package_file_key IS NOT NULL) AS package_available,
              (b.package_file_key IS NOT NULL AND b.currency = 'USD' AND b.monthly_price > 0 AND ? = 1) AS purchase_available,
              s.ends_at AS subscription_ends_at,
              (s.status = 'active' AND s.ends_at > UTC_TIMESTAMP()) AS is_subscribed
       FROM bot_products b
       LEFT JOIN bot_subscriptions s ON s.bot_id = b.id AND s.user_id = ?
       WHERE b.listing_status = 'published'
          OR (s.status = 'active' AND s.ends_at > UTC_TIMESTAMP())
       ORDER BY b.id`,
      [Boolean(config.paystackSecretKey), req.user.id],
    );
    const botIds = bots.map((bot) => bot.id);
    const videosByBot = new Map();
    if (botIds.length) {
      const placeholders = botIds.map(() => "?").join(", ");
      const [videos] = await pool.execute(
        `SELECT id, bot_id, title, description, video_url, position
         FROM bot_demo_videos
         WHERE bot_id IN (${placeholders})
         ORDER BY position, id`,
        botIds,
      );
      for (const video of videos) {
        const key = String(video.bot_id);
        const botVideos = videosByBot.get(key) ?? [];
        botVideos.push(video);
        videosByBot.set(key, botVideos);
      }
    }
    res.json({
      paystack_configured: Boolean(config.paystackSecretKey),
      bots: bots.map(({ package_file_key: _packageKey, demo_video_file_key: demoVideoKey, ...bot }) => ({
        ...bot,
        demo_videos: videosByBot.get(String(bot.id)) ?? [],
        package_available: Boolean(bot.package_available),
        purchase_available: Boolean(bot.purchase_available),
        is_subscribed: Boolean(bot.is_subscribed),
        demo_video_file_available: BOT_DEMO_VIDEO_KEY_PATTERN.test(demoVideoKey ?? ""),
        specifications: bot.specifications ?? "",
        test_methodology: bot.test_methodology ?? "",
        risk_disclosure: bot.risk_disclosure ?? "",
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/:slug/demo-video", requireUser, async (req, res, next) => {
  try {
    const [[bot]] = await pool.execute(
      `SELECT b.demo_video_file_key
       FROM bot_products b
       WHERE b.slug = ? AND b.listing_status = 'published'
       LIMIT 1`,
      [req.params.slug],
    );
    if (!bot || !BOT_DEMO_VIDEO_KEY_PATTERN.test(bot.demo_video_file_key ?? "")) {
      res.status(404).json({ error: "The uploaded demo video is not available." });
      return;
    }

    res.sendFile(
      path.join(config.botDemoVideoStorageDir, bot.demo_video_file_key),
      { headers: { "Cache-Control": "private, max-age=3600" } },
      (error) => {
        if (!error) return;
        if (error.code === "ENOENT" && !res.headersSent) {
          res.status(404).json({ error: "The uploaded demo video is not available." });
          return;
        }
        next(error);
      },
    );
  } catch (error) {
    next(error);
  }
});

router.post("/:slug/checkout", requireUser, checkoutLimiter, async (req, res, next) => {
  try {
    const [[bot]] = await pool.execute(
      `SELECT id, name, monthly_price, currency, package_file_key
       FROM bot_products WHERE slug = ? AND listing_status = 'published'`,
      [req.params.slug],
    );
    if (!bot) {
      res.status(404).json({ error: "Bot listing not found." });
      return;
    }
    if (!config.paystackSecretKey) {
      res.status(503).json({ error: "Paystack checkout is not configured yet." });
      return;
    }
    if (bot.currency !== "USD" || !BOT_PACKAGE_KEY_PATTERN.test(bot.package_file_key ?? "")) {
      res.status(503).json({ error: "This bot is not ready for purchase and download yet." });
      return;
    }
    if (Number(bot.monthly_price) <= 0) {
      res.status(503).json({ error: "This bot does not have a valid subscription price." });
      return;
    }
    try {
      await access(path.join(packageDirectory, bot.package_file_key));
    } catch (error) {
      if (error.code === "ENOENT") {
        res.status(503).json({ error: "The bot setup package is not available yet." });
        return;
      }
      throw error;
    }

    const reference = `afx-${randomBytes(16).toString("hex")}`;
    const amount = Number(bot.monthly_price);
    const connection = await pool.getConnection();
    let paymentId;
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [req.user.id]);
      const [[pending]] = await connection.execute(
        `SELECT id FROM bot_payments
         WHERE user_id = ? AND bot_id = ? AND status = 'pending'
           AND created_at >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE
         LIMIT 1 FOR UPDATE`,
        [req.user.id, bot.id],
      );
      if (pending) {
        await connection.rollback();
        res.status(409).json({ error: "A payment for this bot is already in progress. Check its status before trying again." });
        return;
      }
      const [inserted] = await connection.execute(
        `INSERT INTO bot_payments (user_id, bot_id, amount, currency, provider, provider_reference)
         VALUES (?, ?, ?, ?, 'paystack', ?)`,
        [req.user.id, bot.id, amount, bot.currency, reference],
      );
      paymentId = inserted.insertId;
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const callback = new URL("/bot-payment/return", config.frontendOrigin.split(",")[0].trim());
    callback.searchParams.set("reference", reference);
    try {
      const result = await providerJson(
        "https://api.paystack.co/transaction/initialize",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${config.paystackSecretKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            email: req.user.email,
            amount: Math.round(amount * 100),
            currency: bot.currency,
            reference,
            callback_url: callback.toString(),
            metadata: {
              purchase_type: "bot_subscription",
              user_id: String(req.user.id),
              bot_id: String(bot.id),
            },
          }),
        },
      );
      if (result.status !== true || result.data?.reference !== reference || !result.data?.access_code) {
        throw new Error("Paystack could not start bot checkout.");
      }
      await pool.execute(
        "UPDATE bot_payments SET provider_transaction_id = ? WHERE id = ?",
        [result.data.access_code ? String(result.data.access_code) : null, paymentId],
      );
      res.status(201).json({
        payment: { reference, status: "pending", provider: "paystack", bot_name: bot.name },
        access_code: String(result.data.access_code),
      });
    } catch (providerError) {
      console.error("Bot Paystack checkout initialization failed:", providerError);
      await markBotPaymentFailed(paymentId, "Paystack could not start the bot checkout.");
      res.status(502).json({ error: "Could not start bot checkout. Please try again later." });
    }
  } catch (error) {
    next(error);
  }
});

router.get("/payments/:reference/verify", requireUser, verificationLimiter, async (req, res, next) => {
  if (!referencePattern.test(req.params.reference)) {
    res.status(400).json({ error: "A valid bot payment reference is required." });
    return;
  }
  try {
    const payment = await loadBotPayment(req.params.reference);
    if (!payment || String(payment.user_id) !== String(req.user.id)) {
      res.status(404).json({ error: "Bot payment not found." });
      return;
    }
    if (payment.status === "pending") {
      if (!config.paystackSecretKey) {
        res.status(503).json({ error: "Paystack verification is not configured." });
        return;
      }
      try {
        await verifyPaystackPayment(payment);
      } catch (error) {
        console.error("Bot Paystack payment verification failed:", error);
        res.status(502).json({ error: "Could not verify the payment with Paystack yet. Please retry." });
        return;
      }
    }
    const updatedPayment = await loadBotPayment(payment.provider_reference);
    const [[subscription]] = await pool.execute(
      `SELECT ends_at FROM bot_subscriptions
       WHERE user_id = ? AND bot_id = ? AND status = 'active' AND ends_at > UTC_TIMESTAMP()`,
      [req.user.id, payment.bot_id],
    );
    res.json({
      payment: {
        reference: payment.provider_reference,
        status: updatedPayment.status,
        bot_name: updatedPayment.bot_name,
        bot_slug: updatedPayment.bot_slug,
        package_file_name: updatedPayment.package_file_name,
      },
      subscription: subscription ? { ends_at: subscription.ends_at } : null,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/paystack/webhook", async (req, res, next) => {
  if (!config.paystackSecretKey || !Buffer.isBuffer(req.rawBody)) {
    res.status(503).json({ error: "Paystack webhook is not configured." });
    return;
  }
  const signature = req.get("x-paystack-signature") ?? "";
  const expected = createHmac("sha512", config.paystackSecretKey).update(req.rawBody).digest();
  const actual = Buffer.from(signature, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.status(401).json({ error: "Invalid webhook signature." });
    return;
  }
  if (req.body?.event === "charge.success" && typeof req.body.data?.reference === "string") {
    try {
      const payment = await loadBotPayment(req.body.data.reference);
      if (payment?.provider === "paystack" && payment.status === "pending") {
        await verifyPaystackPayment(payment);
      }
    } catch (error) {
      console.error("Could not verify Paystack bot webhook payment:", error);
      next(error);
      return;
    }
  }
  res.sendStatus(200);
});

router.get("/:slug/download", requireUser, async (req, res, next) => {
  try {
    const [[bot]] = await pool.execute(
      `SELECT b.name, b.package_file_key, b.package_file_name, s.ends_at
       FROM bot_products b
       JOIN bot_subscriptions s ON s.bot_id = b.id
       WHERE b.slug = ? AND s.user_id = ? AND s.status = 'active'
         AND s.ends_at > UTC_TIMESTAMP()`,
      [req.params.slug, req.user.id],
    );
    if (!bot) {
      res.status(403).json({ error: "An active subscription is required to download this bot." });
      return;
    }
    if (!BOT_PACKAGE_KEY_PATTERN.test(bot.package_file_key ?? "")) {
      res.status(404).json({ error: "The bot setup package is not available." });
      return;
    }
    const filePath = path.join(packageDirectory, bot.package_file_key);
    res.set("Cache-Control", "private, no-store");
    res.download(filePath, bot.package_file_name, (error) => {
      if (error && !res.headersSent) {
        if (error.code === "ENOENT") {
          res.status(404).json({ error: "The bot setup package is not available." });
          return;
        }
        next(error);
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
