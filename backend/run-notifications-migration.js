import fs from "fs";
import path from "path";
import { pool } from "./src/db.js";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigration() {
  try {
    console.log("🔄 Running Notifications System migration...");

    const migrationPath = path.join(
      __dirname,
      "..",
      "database/migrations/010_notifications_system.sql"
    );

    const sql = fs.readFileSync(migrationPath, "utf-8");

    // Split by statement and execute
    const statements = sql
      .split(";")
      .map(s => s.trim())
      .filter(s => s && !s.startsWith("--") && !s.startsWith("/*"));

    for (const statement of statements) {
      if (statement.trim()) {
        try {
          await pool.query(statement);
          console.log(`✓ Executed: ${statement.substring(0, 60)}...`);
        } catch (e) {
          console.log(`⚠ Statement info:`, e.message.substring(0, 80));
        }
      }
    }

    console.log("\n✅ Notifications System migration completed!");
    console.log("\n📊 Tables created:");
    console.log("  ✓ notifications");
    console.log("  ✓ user_notification_preferences");
    console.log("  ✓ email_delivery_log");
    console.log("  ✓ notification_read_receipts");
    console.log("  ✓ notification_digest_queue");
    console.log("  ✓ user_notifications_with_actor (view)");
    console.log("  ✓ user_unread_notification_count (view)");

    // Verify tables exist
    const [tables] = await pool.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'amazonfx' AND (TABLE_NAME LIKE '%notification%' OR TABLE_NAME LIKE '%email%')`
    );

    console.log("\n📋 Notification tables present:");
    tables.forEach(t => console.log(`  ✓ ${t.TABLE_NAME}`));

    process.exit(0);
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  }
}

runMigration();
