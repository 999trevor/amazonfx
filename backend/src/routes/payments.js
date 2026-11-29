import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import rateLimit from "express-rate-limit";
import { Router } from "express";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";

const router = Router();
const checkoutSchema = z.object({
  provider: z.enum(["mpesa", "paystack"]),
  phone: z.string().trim().optional(),
}).strict();
const referencePattern = /^afx-[a-f0-9]{32}$/;
const supportedCurrencies = new Set(["KES", "USD"]);
let mpesaToken;
let usdKesRateCache = null;

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many checkout attempts. Please wait before trying again." },
});

const verificationLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many payment status checks. Please wait a moment and retry." },
});

function isMpesaConfigured() {
  return Boolean(
    config.mpesa.consumerKey
    && config.mpesa.consumerSecret
    && config.mpesa.shortcode
    && config.mpesa.passkey
    && /^https:\/\//i.test(config.mpesa.callbackUrl),
  );
}

async function getUsdKesRate() {
  if (usdKesRateCache && usdKesRateCache.expiresAt > Date.now()) return usdKesRateCache;
  const response = await fetch("https://api.frankfurter.dev/v2/providers/cbk/rate/usd/kes", {
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => null);
  const rate = Number(result?.rate);
  if (
    !response.ok
    || result?.base !== "USD"
    || result?.quote !== "KES"
    || !Number.isFinite(rate)
    || rate <= 0
    || !/^\d{4}-\d{2}-\d{2}$/.test(result?.date ?? "")
  ) {
    throw new Error("Could not get the current USD/KES exchange rate.");
  }
  usdKesRateCache = {
    rate,
    date: result.date,
    expiresAt: Date.now() + 60 * 60 * 1000,
  };
  return usdKesRateCache;
}

async function getCoursePaymentQuote(currency, amount) {
  if (currency !== "USD") {
    return {
      amount,
      currency,
      originalAmount: amount,
      originalCurrency: currency,
      exchangeRate: null,
      rateDate: null,
    };
  }
  const rate = await getUsdKesRate();
  return {
    amount: Math.round(amount * rate.rate),
    currency: "KES",
    originalAmount: amount,
    originalCurrency: "USD",
    exchangeRate: rate.rate,
    rateDate: rate.date,
  };
}

function paymentMethods(currency, amount, chargeCurrency = currency) {
  const validCurrency = supportedCurrencies.has(currency);
  const wholeKesPrice = amount === undefined || Number.isInteger(Number(amount));
  return [
    {
      provider: "paystack",
      label: "Paystack",
      primary: true,
      available: validCurrency
        && Boolean(config.paystackSecretKey)
        && config.paystackSupportedCurrencies.includes(chargeCurrency),
      reason: !config.paystackSecretKey
        ? "Paystack is not configured yet."
        : !config.paystackSupportedCurrencies.includes(chargeCurrency)
          ? `Paystack is not enabled for ${chargeCurrency} on this merchant account.`
          : null,
    },
    {
      provider: "mpesa",
      label: "M-Pesa",
      primary: false,
      available: validCurrency && currency === "KES" && wholeKesPrice && isMpesaConfigured(),
      reason: currency !== "KES"
        ? "M-Pesa accepts KES payments only."
        : !wholeKesPrice
          ? "M-Pesa requires a whole-number KES price."
          : isMpesaConfigured() ? null : "M-Pesa is not configured yet.",
    },
  ];
}

export function toMinorUnits(amount) {
  return Math.round(Number(amount) * 100);
}

export function normalizeKenyanPhone(value) {
  const digits = value.replace(/[\s()+.-]/g, "");
  const normalized = digits.startsWith("0") ? `254${digits.slice(1)}` : digits;
  return /^254[17]\d{8}$/.test(normalized) ? normalized : null;
}

function nairobiTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

async function providerJson(url, options, provider) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15_000) });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    if (provider === "Paystack" && /currency not supported by merchant/i.test(result?.message ?? "")) {
      const error = new Error("Paystack merchant account does not support the requested currency.");
      error.code = "PAYSTACK_CURRENCY_UNSUPPORTED";
      throw error;
    }
    const detail = typeof result?.message === "string"
      ? (config.paystackSecretKey
        ? result.message.replaceAll(config.paystackSecretKey, "[REDACTED]")
        : result.message).replace(/[\r\n]/g, " ").slice(0, 200)
      : "";
    throw new Error(
      `${provider} request failed with HTTP ${response.status}${detail ? `: ${detail}` : ""}.`,
    );
  }
  return result;
}

async function getMpesaAccessToken() {
  if (mpesaToken && mpesaToken.expiresAt > Date.now()) return mpesaToken.value;
  const baseUrl = config.mpesa.environment === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
  const credentials = Buffer.from(`${config.mpesa.consumerKey}:${config.mpesa.consumerSecret}`).toString("base64");
  const result = await providerJson(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { authorization: `Basic ${credentials}` } },
    "M-Pesa",
  );
  if (typeof result.access_token !== "string" || !Number.isFinite(Number(result.expires_in))) {
    throw new Error("M-Pesa did not return an access token.");
  }
  mpesaToken = {
    value: result.access_token,
    expiresAt: Date.now() + Math.max(0, Number(result.expires_in) - 60) * 1000,
  };
  return mpesaToken.value;
}

function mpesaRequestDetails(timestamp) {
  return {
    baseUrl: config.mpesa.environment === "production"
      ? "https://api.safaricom.co.ke"
      : "https://sandbox.safaricom.co.ke",
    timestamp,
    password: Buffer.from(
      `${config.mpesa.shortcode}${config.mpesa.passkey}${timestamp}`,
    ).toString("base64"),
  };
}

async function startMpesaPayment(payment, phone) {
  const accessToken = await getMpesaAccessToken();
  const { baseUrl, timestamp, password } = mpesaRequestDetails(nairobiTimestamp());
  const result = await providerJson(
    `${baseUrl}/mpesa/stkpush/v1/processrequest`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: config.mpesa.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: config.mpesa.transactionType,
        Amount: Number(payment.amount),
        PartyA: phone,
        PartyB: config.mpesa.shortcode,
        PhoneNumber: phone,
        CallBackURL: config.mpesa.callbackUrl,
        AccountReference: `AFX${String(payment.id).slice(-9)}`,
        TransactionDesc: "AFX Course",
      }),
    },
    "M-Pesa",
  );
  if (String(result.ResponseCode) !== "0" || !result.CheckoutRequestID) {
    throw new Error(result.ResponseDescription ?? "M-Pesa could not start the payment.");
  }
  return {
    transactionId: String(result.CheckoutRequestID),
    checkoutRequestId: String(result.CheckoutRequestID),
  };
}

async function startPaystackPayment(payment, email) {
  const frontendOrigin = config.frontendOrigin.split(",")[0].trim();
  const callback = new URL("/payment/return", frontendOrigin);
  callback.searchParams.set("reference", payment.provider_reference);
  const result = await providerJson(
    "https://api.paystack.co/transaction/initialize",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.paystackSecretKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: toMinorUnits(payment.amount),
        currency: payment.currency,
        ...(payment.currency === "KES" ? { channels: ["mobile_money"] } : {}),
        reference: payment.provider_reference,
        callback_url: callback.toString(),
        metadata: {
          user_id: String(payment.user_id),
          course_id: String(payment.course_id),
          course_price_amount: String(payment.course_price_amount),
          course_price_currency: payment.course_price_currency,
          exchange_rate: payment.exchange_rate === null ? "" : String(payment.exchange_rate),
          exchange_rate_date: payment.exchange_rate_date ?? "",
        },
      }),
    },
    "Paystack",
  );
  if (result.status !== true || !result.data?.authorization_url || !result.data?.access_code || !result.data?.reference) {
    throw new Error(result.message ?? "Paystack could not start the payment.");
  }
  if (result.data.reference !== payment.provider_reference) {
    throw new Error("Paystack returned a different payment reference.");
  }
  return {
    transactionId: result.data.access_code ? String(result.data.access_code) : null,
    accessCode: String(result.data.access_code),
    authorizationUrl: result.data.authorization_url,
  };
}

async function markPaymentFailed(paymentId, message) {
  await pool.execute(
    `UPDATE payments SET status = 'failed', error_message = ?
     WHERE id = ? AND status = 'pending'`,
    [message.slice(0, 1000), paymentId],
  );
}

async function completePayment(payment, confirmation) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[lockedPayment]] = await connection.execute(
      "SELECT * FROM payments WHERE id = ? FOR UPDATE",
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
    if (lockedPayment.status !== "pending" || !lockedPayment.course_id) {
      await connection.rollback();
      return false;
    }
    if (
      confirmation.currency !== lockedPayment.currency
      || confirmation.amountMinor !== toMinorUnits(lockedPayment.amount)
    ) {
      await connection.execute(
        "UPDATE payments SET status = 'failed', error_message = ? WHERE id = ?",
        ["The confirmed amount or currency did not match the checkout.", lockedPayment.id],
      );
      await connection.commit();
      return false;
    }

    const [[existingEnrollment]] = await connection.execute(
      "SELECT payment_status FROM course_enrollments WHERE user_id = ? AND course_id = ? FOR UPDATE",
      [lockedPayment.user_id, lockedPayment.course_id],
    );
    if (existingEnrollment?.payment_status === "free") {
      await connection.execute(
        "UPDATE payments SET status = 'failed', error_message = ? WHERE id = ?",
        ["An existing free enrollment already grants course access.", lockedPayment.id],
      );
      await connection.commit();
      return false;
    }

    await connection.execute(
      `UPDATE payments
       SET status = 'completed', provider_transaction_id = ?, completed_at = UTC_TIMESTAMP(),
           error_message = NULL
       WHERE id = ?`,
      [confirmation.transactionId, lockedPayment.id],
    );
    if (existingEnrollment) {
      await connection.execute(
        `UPDATE course_enrollments
         SET payment_status = 'completed', payment_amount = ?, payment_method = ?,
             transaction_id = ?, enrollment_status = 'active'
         WHERE user_id = ? AND course_id = ?`,
        [
          lockedPayment.amount,
          lockedPayment.provider,
          confirmation.transactionId,
          lockedPayment.user_id,
          lockedPayment.course_id,
        ],
      );
    } else {
      await connection.execute(
        `INSERT INTO course_enrollments
          (user_id, course_id, payment_status, payment_amount, payment_method, transaction_id, enrollment_status)
         VALUES (?, ?, 'completed', ?, ?, ?, 'active')`,
        [
          lockedPayment.user_id,
          lockedPayment.course_id,
          lockedPayment.amount,
          lockedPayment.provider,
          confirmation.transactionId,
        ],
      );
    }
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function loadPayment(reference) {
  const [[payment]] = await pool.execute(
    `SELECT id, user_id, course_id, amount, currency, provider, provider_reference,
            provider_transaction_id, status, callback_data
     FROM payments WHERE provider_reference = ?`,
    [reference],
  );
  return payment ?? null;
}

async function verifyPaystackPayment(payment) {
  const result = await providerJson(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.provider_reference)}`,
    { headers: { authorization: `Bearer ${config.paystackSecretKey}` } },
    "Paystack",
  );
  const transaction = result.data;
  if (result.status !== true || !transaction || transaction.reference !== payment.provider_reference) {
    throw new Error("Paystack could not verify this payment reference.");
  }
  if (transaction.status === "success") {
    const completed = await completePayment(payment, {
      currency: transaction.currency,
      amountMinor: Number(transaction.amount),
      transactionId: String(transaction.id),
    });
    if (!completed) {
      await markPaymentFailed(payment.id, "The confirmed amount or currency did not match the checkout.");
      return false;
    }
    return true;
  }
  if (["failed", "abandoned"].includes(transaction.status)) {
    await markPaymentFailed(payment.id, `Paystack payment ${transaction.status}.`);
  }
  return false;
}

function callbackPaymentDetails(callback) {
  const stkCallback = callback?.Body?.stkCallback;
  if (!stkCallback || typeof stkCallback.CheckoutRequestID !== "string") return null;
  const items = stkCallback.CallbackMetadata?.Item;
  const metadata = Array.isArray(items) ? Object.fromEntries(
    items.filter((item) => typeof item?.Name === "string").map((item) => [item.Name, item.Value]),
  ) : {};
  return {
    checkoutRequestId: stkCallback.CheckoutRequestID,
    resultCode: Number(stkCallback.ResultCode),
    amount: Number(metadata.Amount),
    receipt: typeof metadata.MpesaReceiptNumber === "string" ? metadata.MpesaReceiptNumber : "",
    resultDescription: typeof stkCallback.ResultDesc === "string" ? stkCallback.ResultDesc : "",
  };
}

async function verifyMpesaPayment(payment) {
  const details = payment.callback_data
    ? JSON.parse(payment.callback_data)
    : null;

  const accessToken = await getMpesaAccessToken();
  const { baseUrl, timestamp, password } = mpesaRequestDetails(nairobiTimestamp());
  const result = await providerJson(
    `${baseUrl}/mpesa/stkpushquery/v1/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: config.mpesa.shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: payment.provider_transaction_id,
      }),
    },
    "M-Pesa",
  );
  if (String(result.ResultCode) === "0") {
    if (details && Number.isFinite(details.amount) && details.amount !== Number(payment.amount)) {
      await markPaymentFailed(payment.id, "M-Pesa confirmed an amount that does not match the checkout.");
      return false;
    }
    return completePayment(payment, {
      currency: "KES",
      amountMinor: toMinorUnits(payment.amount),
      transactionId: details?.receipt || payment.provider_transaction_id,
    });
  }
  if (details?.resultCode !== 0 && result.ResultCode !== undefined) {
    await markPaymentFailed(payment.id, details.resultDescription || "M-Pesa payment was not completed.");
  }
  return false;
}

router.get("/methods", async (req, res) => {
  const currency = typeof req.query.currency === "string" ? req.query.currency.toUpperCase() : "";
  if (!supportedCurrencies.has(currency)) {
    res.status(400).json({ error: "Currency must be KES or USD." });
    return;
  }
  const amount = typeof req.query.amount === "string" ? Number(req.query.amount) : undefined;
  if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
    res.status(400).json({ error: "Amount must be a positive number." });
    return;
  }
  try {
    const quote = amount === undefined ? null : await getCoursePaymentQuote(currency, amount);
    const chargeCurrency = quote?.currency ?? (currency === "USD" ? "KES" : currency);
    res.json({
      methods: paymentMethods(currency, amount, chargeCurrency),
      conversion: currency === "USD" && quote
        ? {
            amount: quote.amount,
            currency: quote.currency,
            exchange_rate: quote.exchangeRate,
            rate_date: quote.rateDate,
          }
        : null,
    });
  } catch {
    res.status(503).json({ error: "Could not get the current USD/KES rate. Please retry shortly." });
  }
});

router.post("/paystack/webhook", async (req, res, next) => {
  if (!config.paystackSecretKey || !Buffer.isBuffer(req.rawBody)) {
    res.status(503).json({ error: "Paystack webhook is not configured." });
    return;
  }
  const signature = req.get("x-paystack-signature") ?? "";
  const expected = createHmac("sha512", config.paystackSecretKey).update(req.rawBody).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "hex");
  } catch {
    res.status(401).json({ error: "Invalid webhook signature." });
    return;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.status(401).json({ error: "Invalid webhook signature." });
    return;
  }

  if (
    ["charge.success", "charge.failed"].includes(req.body?.event)
    && typeof req.body.data?.reference === "string"
  ) {
    try {
      const payment = await loadPayment(req.body.data.reference);
      if (payment?.provider === "paystack" && payment.status === "pending") {
        await verifyPaystackPayment(payment);
      }
    } catch (error) {
      console.error("Could not verify Paystack webhook payment:", error);
      next(error);
      return;
    }
  }
  res.sendStatus(200);
});

router.post("/mpesa/callback", async (req, res, next) => {
  const details = callbackPaymentDetails(req.body);
  if (!details) {
    res.status(400).json({ error: "Invalid M-Pesa callback payload." });
    return;
  }
  try {
    const [[payment]] = await pool.execute(
      `SELECT id, provider_reference FROM payments
       WHERE provider = 'mpesa' AND provider_transaction_id = ? LIMIT 1`,
      [details.checkoutRequestId],
    );
    if (!payment) {
      res.json({ ResultCode: 0, ResultDesc: "Callback received." });
      return;
    }
    await pool.execute(
      "UPDATE payments SET callback_data = ? WHERE id = ? AND status = 'pending'",
      [JSON.stringify(details), payment.id],
    );
    const updatedPayment = await loadPayment(payment.provider_reference);
    if (updatedPayment?.status === "pending") await verifyMpesaPayment(updatedPayment);
    res.json({ ResultCode: 0, ResultDesc: "Callback received." });
  } catch (error) {
    next(error);
  }
});

router.post("/courses/:courseId/checkout", requireUser, checkoutLimiter, async (req, res, next) => {
  const courseId = req.params.courseId;
  if (!/^\d{1,20}$/.test(courseId)) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Select a valid payment method." });
    return;
  }

  try {
    const [[course]] = await pool.execute(
      `SELECT id, title, price, currency, is_free FROM courses
       WHERE id = ? AND status = 'published'`,
      [courseId],
    );
    if (!course) {
      res.status(404).json({ error: "Course not found." });
      return;
    }
    const amount = Number(course.price);
    const currency = String(course.currency).toUpperCase();
    if (course.is_free || amount <= 0) {
      res.status(400).json({ error: "This course is free. Enroll from the course catalog." });
      return;
    }
    if (!supportedCurrencies.has(currency)) {
      res.status(400).json({ error: "This course uses an unsupported payment currency." });
      return;
    }
    let quote;
    try {
      quote = await getCoursePaymentQuote(currency, amount);
    } catch {
      res.status(503).json({ error: "Could not get the current USD/KES rate. Please retry shortly." });
      return;
    }
    if (!Number.isSafeInteger(quote.amount) || quote.amount <= 0) {
      res.status(400).json({ error: "The converted course price is too small to charge in KES." });
      return;
    }
    if (!paymentMethods(currency, amount, quote.currency).find((method) => method.provider === parsed.data.provider)?.available) {
      res.status(503).json({
        error: parsed.data.provider === "mpesa" && currency !== "KES"
          ? "M-Pesa can only be used for courses priced in KES. Choose Paystack for this course."
          : `${parsed.data.provider === "mpesa" ? "M-Pesa" : "Paystack"} is not configured for this course yet.`,
      });
      return;
    }

    let phone = null;
    if (parsed.data.provider === "mpesa") {
      phone = parsed.data.phone ? normalizeKenyanPhone(parsed.data.phone) : null;
      if (!phone) {
        res.status(400).json({ error: "Enter a valid Kenyan mobile number, such as 0712345678." });
        return;
      }
      if (!Number.isInteger(quote.amount)) {
        res.status(400).json({ error: "M-Pesa requires a whole-number KES course price." });
        return;
      }
    }
    const reference = `afx-${randomBytes(16).toString("hex")}`;
    const connection = await pool.getConnection();
    let insertResult;
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [req.user.id]);
      const [[existingEnrollment]] = await connection.execute(
        "SELECT payment_status FROM course_enrollments WHERE user_id = ? AND course_id = ? FOR UPDATE",
        [req.user.id, course.id],
      );
      if (existingEnrollment) {
        await connection.rollback();
        res.status(409).json({ error: "You already have an enrollment for this course." });
        return;
      }
      const [[pendingPayment]] = await connection.execute(
        `SELECT id FROM payments
         WHERE user_id = ? AND course_id = ? AND status = 'pending'
           AND created_at >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE
         LIMIT 1 FOR UPDATE`,
        [req.user.id, course.id],
      );
      if (pendingPayment) {
        await connection.rollback();
        res.status(409).json({ error: "A payment for this course is already in progress. Check its status before trying again." });
        return;
      }
      const [result] = await connection.execute(
        `INSERT INTO payments (
           user_id, course_id, amount, currency, course_price_amount, course_price_currency,
           exchange_rate, exchange_rate_date, payment_method, provider, provider_reference
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          course.id,
          quote.amount,
          quote.currency,
          quote.originalAmount,
          quote.originalCurrency,
          quote.exchangeRate,
          quote.rateDate,
          parsed.data.provider,
          parsed.data.provider,
          reference,
        ],
      );
      insertResult = result;
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const payment = {
      id: insertResult.insertId,
      user_id: req.user.id,
      course_id: course.id,
      amount: quote.amount,
      currency: quote.currency,
      course_price_amount: quote.originalAmount,
      course_price_currency: quote.originalCurrency,
      exchange_rate: quote.exchangeRate,
      exchange_rate_date: quote.rateDate,
      provider: parsed.data.provider,
      provider_reference: reference,
    };

    try {
      if (parsed.data.provider === "mpesa") {
        const started = await startMpesaPayment(payment, phone);
        await pool.execute(
          "UPDATE payments SET provider_transaction_id = ? WHERE id = ?",
          [started.transactionId, payment.id],
        );
        res.status(202).json({
          payment: { reference, status: "pending", provider: payment.provider, course_id: course.id },
          message: "Check your phone and complete the M-Pesa prompt.",
        });
        return;
      }
      const started = await startPaystackPayment(payment, req.user.email);
      await pool.execute(
        "UPDATE payments SET provider_transaction_id = ? WHERE id = ?",
        [started.transactionId, payment.id],
      );
      res.status(201).json({
        payment: { reference, status: "pending", provider: payment.provider, course_id: course.id },
        access_code: started.accessCode,
        authorization_url: started.authorizationUrl,
      });
    } catch (providerError) {
      console.error(`${parsed.data.provider} checkout initialization failed:`, providerError);
      await markPaymentFailed(payment.id, "The payment provider could not start checkout.");
      if (providerError?.code === "PAYSTACK_CURRENCY_UNSUPPORTED") {
        res.status(422).json({
          error: `Your Paystack merchant account does not support ${quote.currency}. Ask Paystack to enable ${quote.currency}, or choose another payment currency.`,
        });
        return;
      }
      res.status(502).json({ error: "Could not start payment checkout. Please try again later." });
    }
  } catch (error) {
    next(error);
  }
});

router.get("/:reference/verify", requireUser, verificationLimiter, async (req, res, next) => {
  if (!referencePattern.test(req.params.reference)) {
    res.status(400).json({ error: "A valid payment reference is required." });
    return;
  }
  try {
    const payment = await loadPayment(req.params.reference);
    if (!payment || String(payment.user_id) !== String(req.user.id)) {
      res.status(404).json({ error: "Payment not found." });
      return;
    }
    if (payment.status === "pending") {
      try {
        if (payment.provider === "paystack" && config.paystackSecretKey) {
          await verifyPaystackPayment(payment);
        } else if (payment.provider === "mpesa" && isMpesaConfigured()) {
          await verifyMpesaPayment(payment);
        }
      } catch (providerError) {
        console.error(`Could not verify ${payment.provider} payment:`, providerError);
        res.status(502).json({ error: "Could not check payment status yet. Please try again shortly." });
        return;
      }
    }
    const [[updated]] = await pool.execute(
      "SELECT status, provider, course_id FROM payments WHERE id = ?",
      [payment.id],
    );
    res.json({ payment: { reference: req.params.reference, ...updated } });
  } catch (error) {
    next(error);
  }
});

export default router;
