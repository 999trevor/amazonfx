import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { Secret, TOTP } from "otpauth";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { checkUserAuth, createAccessToken, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { config } from "../config.js";

const router = Router();
const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128).refine((value) => new TextEncoder().encode(value).length <= 72),
});
const registrationSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(80),
});
const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
});
const passwordChangeSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(8).max(128).refine((value) => new TextEncoder().encode(value).length <= 72),
});
const passwordResetRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
});
const passwordResetSchema = z.object({
  token: z.string().min(32).max(128),
  newPassword: z.string().min(8).max(128).refine((value) => new TextEncoder().encode(value).length <= 72),
});
const googleSignInSchema = z.object({
  credential: z.string().min(1).max(8192),
  twoFactorCode: z.string().regex(/^\d{6}$/).optional(),
});
const dummyPasswordHash = await bcrypt.hash("amazonfx-invalid-sign-in", 12);
const googleClient = new OAuth2Client();
const sessionCookieOptions = {
  httpOnly: true,
  secure: config.nodeEnv === "production",
  sameSite: config.nodeEnv === "production" ? "none" : "strict",
  path: "/", // Cookie should be available at root level
  maxAge: 8 * 60 * 60 * 1000, // 8 hours
};
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again later." },
});

router.post("/register", authLimiter, async (req, res, next) => {
  const parsed = registrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please provide a name, a valid email, and a password of at least 8 characters and no more than 72 UTF-8 bytes.",
    });
    return;
  }

  try {
    const { name, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [name, email, passwordHash],
    );
    const user = { id: result.insertId, name, email, role: "member" };
    const tokenUser = { ...user, token_version: 0 };
    const token = createAccessToken(tokenUser);
    res.cookie("afx_session", token, sessionCookieOptions);
    res.status(201).json({ user, token });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "An account with that email already exists." });
      return;
    }
    next(error);
  }
});

router.post("/admin-login", authLimiter, async (req, res, next) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide a valid email and a password of at least 8 characters and no more than 72 UTF-8 bytes." });
    return;
  }

  try {
    const { email, password } = parsed.data;
    const [users] = await pool.execute(
      "SELECT id, name, email, password_hash, role, status, token_version, totp_secret, totp_enabled FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    const user = users[0];
    const matches = await bcrypt.compare(password, user?.password_hash ?? dummyPasswordHash);
    
    if (!user || !matches || user.status !== "active") {
      res.status(401).json({ error: "Email or password is incorrect." });
      return;
    }

    // Check if user is admin
    if (user.role !== "admin") {
      res.status(403).json({ error: "Admin privileges required." });
      return;
    }

    if (user.totp_enabled) {
      const code = typeof req.body.twoFactorCode === "string" ? req.body.twoFactorCode.trim() : "";
      if (!code) {
        res.status(202).json({ requiresTwoFactor: true });
        return;
      }
      const totp = new TOTP({ secret: Secret.fromBase32(user.totp_secret), digits: 6, period: 30 });
      if (totp.validate({ token: code, window: 1 }) === null) {
        res.status(401).json({ error: "The two-factor code is invalid." });
        return;
      }
    }

    const { password_hash: _passwordHash, status: _status, token_version: _tokenVersion, totp_secret: _totpSecret, totp_enabled: _totpEnabled, ...safeUser } = user;
    const token = createAccessToken({ ...safeUser, token_version: _tokenVersion });
    res.cookie("afx_session", token, sessionCookieOptions);
    res.json({ user: safeUser, token });
  } catch (error) {
    next(error);
  }
});

router.post("/login", authLimiter, async (req, res, next) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide a valid email and a password of at least 8 characters and no more than 72 UTF-8 bytes." });
    return;
  }

  try {
    const { email, password } = parsed.data;
    
    // Block admin email from regular login - admin must use /admin-login
    if (email === "trovenopige@gmail.com") {
      res.status(403).json({ error: "Admin accounts must use the admin login page." });
      return;
    }
    
    const [users] = await pool.execute(
      "SELECT id, name, email, password_hash, role, status, token_version, totp_secret, totp_enabled FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    const user = users[0];
    const matches = await bcrypt.compare(password, user?.password_hash ?? dummyPasswordHash);
    if (!user || !matches || user.status !== "active") {
      res.status(401).json({ error: "Email or password is incorrect." });
      return;
    }
    if (user.totp_enabled) {
      const code = typeof req.body.twoFactorCode === "string" ? req.body.twoFactorCode.trim() : "";
      if (!code) {
        res.status(202).json({ requiresTwoFactor: true });
        return;
      }
      const totp = new TOTP({ secret: Secret.fromBase32(user.totp_secret), digits: 6, period: 30 });
      if (totp.validate({ token: code, window: 1 }) === null) {
        res.status(401).json({ error: "The two-factor code is invalid." });
        return;
      }
    }
    const { password_hash: _passwordHash, status: _status, token_version: _tokenVersion, totp_secret: _totpSecret, totp_enabled: _totpEnabled, ...safeUser } = user;
    const token = createAccessToken({ ...safeUser, token_version: _tokenVersion });
    res.cookie("afx_session", token, sessionCookieOptions);
    res.json({ user: safeUser, token });
  } catch (error) {
    next(error);
  }
});

router.post("/google", authLimiter, async (req, res, next) => {
  if (!config.googleClientId) {
    res.status(503).json({ error: "Google sign-in has not been configured." });
    return;
  }

  const parsed = googleSignInSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "A valid Google credential is required." });
    return;
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: parsed.data.credential,
      audience: config.googleClientId,
    });
    payload = ticket.getPayload();
  } catch (error) {
    if (error && typeof error === "object" && error.name === "GaxiosError") {
      next(error);
      return;
    }
    res.status(401).json({ error: "The Google credential is invalid or expired." });
    return;
  }

  const parsedEmail = payload?.email
    ? credentialsSchema.shape.email.safeParse(payload.email)
    : null;
  if (!payload || payload.email_verified !== true || !payload.sub || !parsedEmail?.success) {
    res.status(401).json({ error: "Google must verify your email address before you can sign in." });
    return;
  }

  const email = parsedEmail.data;
  const name = (payload.name?.trim().slice(0, 80) || email.split("@")[0]).slice(0, 80);
  if (email === "trovenopige@gmail.com") {
    res.status(403).json({ error: "Admin accounts must use the admin login page." });
    return;
  }

  try {
    const findAccount = () => pool.execute(
      "SELECT id, name, email, role, status, token_version, totp_secret, totp_enabled FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    let [users] = await findAccount();
    let user = users[0];

    if (!user) {
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("base64url"), 12);
      try {
        const [result] = await pool.execute(
          "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
          [name, email, passwordHash],
        );
        user = {
          id: result.insertId,
          name,
          email,
          role: "member",
          status: "active",
          token_version: 0,
          totp_enabled: false,
        };
      } catch (error) {
        if (error?.code !== "ER_DUP_ENTRY") throw error;
        [users] = await findAccount();
        user = users[0];
        if (!user) throw error;
      }
    }

    if (user.status !== "active") {
      res.status(401).json({ error: "This account cannot sign in." });
      return;
    }
    if (user.role !== "member") {
      res.status(403).json({ error: "Admin accounts must use the admin login page." });
      return;
    }
    if (user.totp_enabled) {
      const code = parsed.data.twoFactorCode;
      if (!code) {
        res.status(202).json({ requiresTwoFactor: true });
        return;
      }
      const totp = new TOTP({ secret: Secret.fromBase32(user.totp_secret), digits: 6, period: 30 });
      if (totp.validate({ token: code, window: 1 }) === null) {
        res.status(401).json({ error: "The two-factor code is invalid." });
        return;
      }
    }

    const { status: _status, token_version: tokenVersion, totp_secret: _totpSecret, totp_enabled: _totpEnabled, ...safeUser } = user;
    const token = createAccessToken({ ...safeUser, token_version: tokenVersion });
    res.cookie("afx_session", token, sessionCookieOptions);
    res.json({ user: safeUser, token });
  } catch (error) {
    next(error);
  }
});

router.get("/me", requireUser, (req, res) => {
  // User is authenticated (requireUser middleware passed)
  res.json({ user: req.user });
});

// Check authentication status without requiring it (for frontend route guards)
router.get("/check-auth", checkUserAuth, (req, res) => {
  res.status(200).json({ authenticated: true, userId: String(req.user.id) });
});

router.patch("/password", requireUser, async (req, res, next) => {
  const parsed = passwordChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide the current password and a new password of at least 8 characters." });
    return;
  }
  try {
    const [users] = await pool.execute(
      "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    const user = users[0];
    if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.password_hash))) {
      res.status(401).json({ error: "The current password is incorrect." });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await pool.execute(
      "UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [passwordHash, req.user.id],
    );
    res.json({ message: "Password changed. Sign in again on this device.", requiresSignOut: true });
  } catch (error) {
    next(error);
  }
});

router.get("/security-status", requireUser, async (req, res, next) => {
  try {
    const [users] = await pool.execute(
      "SELECT totp_enabled FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    res.json({ enabled: Boolean(users[0]?.totp_enabled) });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/setup", requireUser, async (req, res, next) => {
  try {
    const secret = Secret.fromHex(crypto.randomBytes(20).toString("hex"));
    const totp = new TOTP({
      issuer: "AmazonFX",
      label: req.user.email,
      secret,
      digits: 6,
      period: 30,
    });
    await pool.execute(
      "UPDATE users SET totp_pending_secret = ? WHERE id = ?",
      [secret.base32, req.user.id],
    );
    res.json({
      secret: secret.base32,
      otpauthUrl: totp.toString(),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/verify", requireUser, async (req, res, next) => {
  const code = typeof req.body.code === "string" ? req.body.code.trim() : "";
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: "Enter the six-digit authenticator code." });
    return;
  }
  try {
    const [users] = await pool.execute(
      "SELECT totp_pending_secret FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    const pendingSecret = users[0]?.totp_pending_secret;
    if (!pendingSecret) {
      res.status(400).json({ error: "Start two-factor setup before verifying a code." });
      return;
    }
    const totp = new TOTP({ secret: Secret.fromBase32(pendingSecret), digits: 6, period: 30 });
    if (totp.validate({ token: code, window: 1 }) === null) {
      res.status(401).json({ error: "The authenticator code is incorrect." });
      return;
    }
    await pool.execute(
      "UPDATE users SET totp_secret = ?, totp_pending_secret = NULL, totp_enabled = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [pendingSecret, req.user.id],
    );
    res.json({ enabled: true, message: "Two-factor authentication is enabled." });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/disable", requireUser, async (req, res, next) => {
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (password.length < 8) {
    res.status(400).json({ error: "Enter your password to disable two-factor authentication." });
    return;
  }
  try {
    const [users] = await pool.execute(
      "SELECT password_hash, totp_secret, totp_enabled FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    const user = users[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      res.status(401).json({ error: "The password is incorrect." });
      return;
    }
    await pool.execute(
      "UPDATE users SET totp_secret = NULL, totp_pending_secret = NULL, totp_enabled = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [req.user.id],
    );
    res.json({ enabled: false, message: "Two-factor authentication is disabled." });
  } catch (error) {
    next(error);
  }
});

router.post("/password-reset/request", authLimiter, async (req, res, next) => {
  const parsed = passwordResetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  try {
    const [users] = await pool.execute(
      "SELECT id, email FROM users WHERE email = ? AND status = 'active' LIMIT 1",
      [parsed.data.email],
    );
    const user = users[0];
    if (user && config.smtp.host && config.smtp.user && config.smtp.from) {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await pool.execute(
        "UPDATE users SET password_reset_token_hash = ?, password_reset_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?",
        [tokenHash, user.id],
      );
      const transporter = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.secure,
        auth: { user: config.smtp.user, pass: config.smtp.password },
      });
      const resetUrl = `${config.frontendOrigin.split(",")[0].trim()}/reset-password?token=${encodeURIComponent(token)}`;
      await transporter.sendMail({
        from: config.smtp.from,
        to: user.email,
        subject: "Reset your AmazonFX password",
        text: `Use this link to reset your AmazonFX password. It expires in 30 minutes:\n\n${resetUrl}`,
        html: `<p>Use the link below to reset your AmazonFX password. It expires in 30 minutes.</p><p><a href="${resetUrl}">Reset password</a></p>`,
      });
    }
    res.json({ message: "If an account exists for that email, password reset instructions have been sent." });
  } catch (error) {
    next(error);
  }
});

router.post("/password-reset/confirm", async (req, res, next) => {
  const parsed = passwordResetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "The reset link or new password is invalid." });
    return;
  }
  try {
    const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
    const [users] = await pool.execute(
      "SELECT id FROM users WHERE password_reset_token_hash = ? AND password_reset_expires_at > NOW() AND status = 'active' LIMIT 1",
      [tokenHash],
    );
    const user = users[0];
    if (!user) {
      res.status(400).json({ error: "This password reset link is invalid or has expired." });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await pool.execute(
      "UPDATE users SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL, token_version = token_version + 1 WHERE id = ?",
      [passwordHash, user.id],
    );
    res.json({ message: "Password reset successfully. You can now sign in." });
  } catch (error) {
    next(error);
  }
});

router.patch("/me", requireUser, async (req, res, next) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide a valid name and email address." });
    return;
  }

  try {
    const { name, email } = parsed.data;
    await pool.execute(
      "UPDATE users SET name = ?, email = ? WHERE id = ?",
      [name, email, req.user.id],
    );
    const [users] = await pool.execute(
      "SELECT id, name, email, role FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    const user = users[0];
    if (!user) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    res.json({ user });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "An account with that email already exists." });
      return;
    }
    next(error);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie("afx_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(0),
  });

  res.status(204).end();
});

export default  router;
