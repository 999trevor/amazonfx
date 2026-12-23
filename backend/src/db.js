import mysql from "mysql2/promise";
import { config } from "./config.js";

const requiredTables = [
  "activity_metrics",
  "admin_audit_log",
  "announcements",
  "assignments",
  "certificates",
  "bot_products",
  "bot_payments",
  "bot_subscriptions",
  "bot_demo_videos",
  "classes",
  "class_enrollments",
  "class_livestreams",
  "class_ratings",
  "class_recordings",
  "class_resources",
  "community_guidelines_acceptance",
  "community_health",
  "community_chat_messages",
  "content_recommendations",
  "course_modules",
  "courses",
  "course_enrollments",
  "course_materials",
  "direct_messages",
  "discussion_replies",
  "discussion_threads",
  "email_delivery_log",
  "journal_trades",
  "lessons",
  "livestream_comments",
  "livestream_questions",
  "livestream_viewers",
  "message_conversations",
  "moderation_audit_log",
  "moderation_queue",
  "moderation_reports",
  "notifications",
  "notification_digest_queue",
  "payments",
  "posts",
  "post_bookmarks",
  "post_comments",
  "post_hashtags",
  "post_mentions",
  "post_moderation_log",
  "post_reactions",
  "post_reports",
  "quizzes",
  "quiz_answers",
  "quiz_attempts",
  "quiz_options",
  "quiz_questions",
  "reply_helpful_votes",
  "student_progress",
  "student_saved_courses",
  "student_saved_lessons",
  "student_submissions",
  "support_tickets",
  "support_ticket_messages",
  "thread_subscriptions",
  "thread_views",
  "trade_signals",
  "trending_content",
  "users",
  "user_badges",
  "user_engagement",
  "user_follows",
  "user_notification_preferences",
  "user_post_bans",
  "user_recommendations",
  "user_stats",
  "user_warnings",
];

const requiredColumns = {
  users: [
    "id",
    "public_id",
    "name",
    "email",
    "password_hash",
    "role",
    "status",
    "token_version",
    "created_at",
    "last_login_at",
    "updated_at",
  ],
  bot_products: [
    "id",
    "slug",
    "name",
    "description",
    "monthly_price",
    "currency",
    "platform_compatibility",
    "setup_information",
    "specifications",
    "test_type",
    "test_period",
    "test_methodology",
    "test_data_source",
    "cost_assumptions",
    "risk_disclosure",
    "demo_video_url",
    "demo_video_file_key",
    "demo_video_file_name",
    "performance_report_url",
    "package_file_key",
    "package_file_name",
    "listing_status",
    "created_at",
    "updated_at",
  ],
  bot_payments: [
    "id",
    "user_id",
    "bot_id",
    "amount",
    "currency",
    "provider",
    "provider_reference",
    "provider_transaction_id",
    "status",
    "error_message",
    "created_at",
    "completed_at",
  ],
  bot_subscriptions: [
    "id",
    "user_id",
    "bot_id",
    "status",
    "starts_at",
    "ends_at",
    "last_payment_id",
    "created_at",
    "updated_at",
  ],
  bot_demo_videos: ["id", "bot_id", "title", "description", "video_url", "position", "created_at", "updated_at"],
  support_tickets: ["id", "user_id", "subject", "category", "status", "created_at", "updated_at"],
  support_ticket_messages: ["id", "ticket_id", "sender_id", "sender_role", "message", "created_at"],
  courses: [
    "id",
    "title",
    "description",
    "level",
    "estimated_minutes",
    "status",
    "price",
    "currency",
    "is_free",
    "category",
    "thumbnail_url",
    "cover_image_url",
    "is_featured",
    "instructor_id",
    "requirements",
    "learning_outcomes",
  ],
  course_enrollments: [
    "user_id",
    "course_id",
    "enrolled_at",
    "completed_at",
    "payment_status",
    "payment_amount",
    "payment_method",
    "transaction_id",
    "enrollment_status",
  ],
  lessons: ["id", "course_id", "module_id", "title", "content", "position"],
  course_modules: ["id", "course_id", "title", "position"],
  student_saved_courses: ["user_id", "course_id", "saved_at"],
  student_saved_lessons: ["user_id", "lesson_id", "saved_at"],
  journal_trades: ["id", "user_id", "symbol", "direction", "entry_price", "result", "opened_at"],
  classes: ["id", "title", "starts_at", "duration_minutes", "status", "instructor_id", "max_capacity"],
  class_enrollments: ["id", "user_id", "class_id", "attendance_status"],
  class_resources: [
    "id",
    "class_id",
    "title",
    "description",
    "file_type",
    "file_url",
    "file_key",
    "file_name",
    "download_count",
    "is_public",
  ],
  class_livestreams: ["id", "class_id", "scheduled_start_at", "scheduled_end_at", "stream_status"],
  class_ratings: ["user_id", "class_id", "rating", "feedback"],
  payments: ["user_id", "course_id", "amount", "currency", "payment_method", "status", "provider", "provider_transaction_id", "provider_reference"],
  posts: ["id", "user_id", "content", "moderation_status", "report_count"],
  discussion_threads: ["id", "title", "category", "created_by"],
  discussion_replies: ["id", "thread_id", "user_id", "content"],
  community_chat_messages: ["id", "room_id", "sender_id", "content", "moderation_status", "created_at"],
  notifications: ["id", "user_id", "actor_id", "type", "related_id", "related_type", "title", "message", "is_read", "created_at", "read_at"],
  user_notification_preferences: [
    "user_id",
    "notify_comments",
    "notify_reactions",
    "notify_follows",
    "notify_thread_replies",
    "notify_mentions",
    "notify_solutions",
    "notify_messages",
    "notify_announcements",
    "notify_signals",
    "notify_support",
    "email_digest",
  ],
  trade_signals: ["id", "symbol", "direction", "entry_price", "stop_loss", "take_profit", "timeframe", "analysis", "status", "created_by", "created_at", "updated_at", "closed_at"],
};

export const pool = mysql.createPool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.name,
  user: config.database.user,
  password: config.database.password,
  waitForConnections: true,
  connectionLimit: config.database.connectionLimit,
  queueLimit: config.database.queueLimit,
  connectTimeout: 10_000,
  ssl: process.env.NODE_ENV === "production"
    ? { minVersion: "TLSv1.2" }
    : undefined,
  charset: "utf8mb4",
  timezone: "Z",
});

export async function checkDatabase() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    const tablePlaceholders = requiredTables.map(() => "?").join(", ");
    const [tables] = await connection.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name IN (${tablePlaceholders})`,
      requiredTables,
    );
    const existingTables = new Set(tables.map((table) => table.table_name));
    const missingTables = requiredTables.filter((table) => !existingTables.has(table));

    const requiredColumnTables = Object.keys(requiredColumns);
    const columnPlaceholders = requiredColumnTables.map(() => "?").join(", ");
    const [columns] = await connection.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name IN (${columnPlaceholders})`,
      requiredColumnTables,
    );
    const existingColumns = new Map();
    for (const column of columns) {
      if (!existingColumns.has(column.table_name)) existingColumns.set(column.table_name, new Set());
      existingColumns.get(column.table_name).add(column.column_name);
    }

    const missingColumns = requiredColumnTables.flatMap((table) =>
      requiredColumns[table]
        .filter((column) => !existingColumns.get(table)?.has(column))
        .map((column) => `${table}.${column}`),
    );

    if (missingTables.length || missingColumns.length) {
      const missing = [
        ...missingTables.map((table) => `table ${table}`),
        ...missingColumns.map((column) => `column ${column}`),
      ];
      throw new Error(`Database schema is incomplete; apply the migrations. Missing ${missing.join(", ")}.`);
    }
  } finally {
    connection.release();
  }
}
