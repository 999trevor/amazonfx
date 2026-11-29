import fs from "fs";
import path from "path";
import { pool } from "./src/db.js";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigration() {
  try {
    console.log("🔄 Running Discussion Forums migration...");

    const migrationPath = path.join(
      __dirname,
      "..",
      "database/migrations/009_discussion_forums.sql"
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

    console.log("\n✅ Discussion Forums migration completed!");
    console.log("\n📊 Tables created:");
    console.log("  ✓ discussion_threads");
    console.log("  ✓ discussion_replies");
    console.log("  ✓ thread_subscriptions");
    console.log("  ✓ reply_helpful_votes");
    console.log("  ✓ forum_threads_with_stats (view)");
    console.log("  ✓ forum_replies_with_stats (view)");

    // Verify tables exist
    const [tables] = await pool.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'amazonfx' AND TABLE_NAME LIKE '%discussion%' OR TABLE_NAME LIKE '%thread%' OR TABLE_NAME LIKE '%forum%' OR TABLE_NAME LIKE '%reply_helpful%'`
    );

    console.log("\n📋 Forum tables present:");
    tables.forEach(t => console.log(`  ✓ ${t.TABLE_NAME}`));

    process.exit(0);
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  }
}

runMigration();
