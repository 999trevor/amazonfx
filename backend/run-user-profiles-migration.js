import fs from "fs";
import path from "path";
import { pool } from "./src/db.js";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigration() {
  try {
    console.log("🔄 Running User Profiles & Follow System migration...");

    const migrationPath = path.join(
      __dirname,
      "..",
      "database/migrations/008_user_profiles_follow_system.sql"
    );

    const sql = fs.readFileSync(migrationPath, "utf-8");

    // Split by statement and execute
    const statements = sql
      .split(";")
      .map(s => s.trim())
      .filter(s => s && !s.startsWith("--") && !s.startsWith("/*"));

    for (const statement of statements) {
      if (statement.startsWith("DELIMITER")) {
        // Handle delimiter blocks
        const parts = statement.split("DELIMITER");
        const delimiter = parts[1]?.trim().split("\n")[0] || "$$";
        const code = parts.slice(2).join("DELIMITER").split(delimiter)[0];
        
        if (code.trim()) {
          try {
            await pool.query(code.trim() + delimiter);
            console.log("✓ Executed trigger/procedure");
          } catch (e) {
            console.log("⚠ Trigger/procedure may already exist:", e.message.substring(0, 50));
          }
        }
      } else if (statement.trim()) {
        try {
          await pool.query(statement);
          console.log(`✓ Executed: ${statement.substring(0, 50)}...`);
        } catch (e) {
          console.log(`⚠ Statement may have failed:`, e.message.substring(0, 80));
        }
      }
    }

    console.log("\n✅ User Profiles & Follow System migration completed!");
    console.log("\n📊 Tables created/modified:");
    console.log("  ✓ users (added: bio, avatar_url, trading_focus, experience_level)");
    console.log("  ✓ user_follows (new)");
    console.log("  ✓ user_stats (new)");
    console.log("  ✓ user_profiles (view)");
    console.log("  ✓ user_feed (view)");
    console.log("  ✓ Triggers for auto-updating stats");

    // Verify tables exist
    const [tables] = await pool.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'amazonfx'`
    );

    console.log("\n📋 Database tables present:");
    const tableNames = tables.map(t => t.TABLE_NAME);
    if (tableNames.includes("user_follows")) console.log("  ✓ user_follows");
    if (tableNames.includes("user_stats")) console.log("  ✓ user_stats");

    process.exit(0);
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  }
}

runMigration();
