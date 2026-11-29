import { pool } from "./src/db.js";

async function runMigration() {
  try {
    console.log("Running thread views migration...");
    
    const migration = `
CREATE TABLE IF NOT EXISTS thread_views (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED,
  ip_address VARCHAR(45),
  viewed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_view (thread_id, user_id),
  KEY idx_thread (thread_id),
  KEY idx_viewed (viewed_at DESC),
  CONSTRAINT fk_view_thread FOREIGN KEY (thread_id)
    REFERENCES discussion_threads (id) ON DELETE CASCADE,
  CONSTRAINT fk_view_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;
    `;
    
    await pool.execute(migration);
    console.log("✅ Migration completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  }
}

runMigration();
