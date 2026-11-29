-- Thread Views Tracking
-- Adds proper unique view tracking per user to prevent inflated view counts

-- Thread views table (track unique views per user)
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

-- Summary of changes:
-- ✅ New table:
--    - thread_views: Track unique user views with timestamps
--
-- ✅ Features:
--    - UNIQUE constraint prevents duplicate views from same user
--    - IP tracking for anonymous users
--    - Timestamp for analytics
--    - CASCADE delete on thread removal
--
-- ✅ Benefits:
--    - Accurate view counts
--    - Per-user view tracking
--    - Can reset views for analytics
--    - Can identify spam viewers
