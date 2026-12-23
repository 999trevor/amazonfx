import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { checkDatabase } from "./db.js";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import adminDashboard from "./routes/admin-dashboard.js";
import adminStudents from "./routes/admin-students.js";
import adminCourses from "./routes/admin-courses.js";
import adminEnrollments from "./routes/admin-enrollments.js";
import adminCommunity from "./routes/admin-community.js";
import classRoutes from "./routes/classes.js";
import classesApi from "./routes/classes-api.js";
import classResourcesApi from "./routes/class-resources.js";
import courseRoutes from "./routes/courses.js";
import courseAssessments from "./routes/course-assessments.js";
import journalRoutes from "./routes/journal.js";
import communityRoutes from "./routes/community.js";
import communityChatRoutes from "./routes/community-chat.js";
import userProfileRoutes from "./routes/user-profiles.js";
import forumRoutes from "./routes/forums.js";
import notificationRoutes from "./routes/notifications.js";
import moderationRoutes from "./routes/moderation.js";
import socialRoutes from "./routes/social.js";
import analyticsRoutes from "./routes/analytics.js";
import marketRoutes from "./routes/markets.js";
import signalRoutes from "./routes/signals.js";
import paymentRoutes from "./routes/payments.js";
import botRoutes from "./routes/bots.js";
import adminBotRoutes from "./routes/admin-bots.js";
import supportRoutes from "./routes/support.js";
import adminSupportRoutes from "./routes/admin-support.js";
import adminNotificationRoutes from "./routes/admin-notifications.js";
import socialLinkRoutes from "./routes/social-links.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      frameSrc: ["'self'", "https://www.youtube-nocookie.com", "https://player.vimeo.com"],
    },
  },
}));
app.use(cors({
  origin: config.frontendOrigin.split(",").map((origin) => origin.trim()),
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type"],
  credentials: true,
}));
app.use(express.json({
  limit: "16kb",
  verify(req, _res, buffer) {
    if (["/api/payments/paystack/webhook", "/api/bots/paystack/webhook"].includes(req.originalUrl)) {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/ready", async (_req, res) => {
  try {
    await checkDatabase();
    res.json({ status: "ready" });
  } catch (error) {
    console.error("MySQL readiness check failed:", error);
    res.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin-dashboard", adminDashboard);
app.use("/api/admin-students", adminStudents);
app.use("/api/admin-courses", adminCourses);
app.use("/api/admin-enrollments", adminEnrollments);
app.use("/api/admin/community", adminCommunity);
app.use("/api/classes", classesApi);
app.use("/api/classes", classResourcesApi);
app.use("/api/courses", courseRoutes);
app.use("/api/courses", courseAssessments);
app.use("/api/journal", journalRoutes);
app.use("/api/community", communityRoutes);
app.use("/api/community/chat", communityChatRoutes);
app.use("/api/users", userProfileRoutes);
app.use("/api/forums", forumRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/moderation", moderationRoutes);
app.use("/api/social", socialRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/markets", marketRoutes);
app.use("/api/signals", signalRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/bots", botRoutes);
app.use("/api/admin/bots", adminBotRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/admin/support", adminSupportRoutes);
app.use("/api/admin/notifications", adminNotificationRoutes);
app.use("/api/social-links", socialLinkRoutes);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((error, _req, res, _next) => {
  console.error("Unhandled API error:", error);
  if (res.headersSent) return;
  if (error?.message === "Queue limit reached." || error?.message === "No connections available.") {
    res.set("Retry-After", "1");
    res.status(503).json({ error: "The service is busy. Please retry shortly." });
    return;
  }
  if (error?.type === "entity.too.large") {
    res.status(413).json({ error: "The uploaded file exceeds the allowed size limit." });
    return;
  }
  res.status(500).json({ error: "An unexpected server error occurred." });
});
