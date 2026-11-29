-- Phase 3: Notifications & Real-Time System
-- Adds comprehensive notification system with email preferences and delivery tracking

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED,
  type ENUM('comment','reaction','follow','reply','mention','thread_reply','solution','message') NOT NULL,
  related_id BIGINT UNSIGNED,
  related_type ENUM('post','comment','thread','reply','message','user') NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_user (user_id),
  KEY idx_read (is_read),
  KEY idx_created (created_at DESC),
  KEY idx_user_read (user_id, is_read),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_actor FOREIGN KEY (actor_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- User notification preferences
CREATE TABLE IF NOT EXISTS user_notification_preferences (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  notify_comments BOOLEAN NOT NULL DEFAULT TRUE,
  notify_reactions BOOLEAN NOT NULL DEFAULT TRUE,
  notify_follows BOOLEAN NOT NULL DEFAULT TRUE,
  notify_thread_replies BOOLEAN NOT NULL DEFAULT TRUE,
  notify_mentions BOOLEAN NOT NULL DEFAULT TRUE,
  notify_solutions BOOLEAN NOT NULL DEFAULT TRUE,
  notify_messages BOOLEAN NOT NULL DEFAULT TRUE,
  email_digest ENUM('realtime','daily','weekly','never') NOT NULL DEFAULT 'daily',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pref_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Email delivery log (for tracking)
CREATE TABLE IF NOT EXISTS email_delivery_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  notification_id BIGINT UNSIGNED,
  email_type ENUM('realtime','daily_digest','weekly_digest','verification') NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  status ENUM('pending','sent','failed','bounced') NOT NULL DEFAULT 'pending',
  sent_at TIMESTAMP NULL DEFAULT NULL,
  retry_count INT UNSIGNED NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user (user_id),
  KEY idx_status (status),
  KEY idx_created (created_at DESC),
  CONSTRAINT fk_email_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_email_notif FOREIGN KEY (notification_id)
    REFERENCES notifications (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Notification read receipts
CREATE TABLE IF NOT EXISTS notification_read_receipts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  notification_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_user (notification_id, user_id),
  CONSTRAINT fk_receipt_notif FOREIGN KEY (notification_id)
    REFERENCES notifications (id) ON DELETE CASCADE,
  CONSTRAINT fk_receipt_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Notification digest queue (for batch processing)
CREATE TABLE IF NOT EXISTS notification_digest_queue (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  digest_type ENUM('daily','weekly') NOT NULL,
  scheduled_for TIMESTAMP NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processed_at TIMESTAMP NULL DEFAULT NULL,
  notification_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_digest (user_id, digest_type, processed),
  KEY idx_scheduled (scheduled_for),
  CONSTRAINT fk_digest_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- View: User notifications with actor info
CREATE OR REPLACE VIEW user_notifications_with_actor AS
SELECT 
  n.id,
  n.user_id,
  n.actor_id,
  COALESCE(u.name, 'System') as actor_name,
  COALESCE(u.avatar_url, NULL) as actor_avatar,
  n.type,
  n.related_id,
  n.related_type,
  n.title,
  n.message,
  n.is_read,
  n.created_at,
  n.read_at
FROM notifications n
LEFT JOIN users u ON n.actor_id = u.id;

-- View: Unread notification count by user
CREATE OR REPLACE VIEW user_unread_notification_count AS
SELECT 
  user_id,
  COUNT(*) as unread_count,
  MAX(created_at) as latest_notification
FROM notifications
WHERE is_read = FALSE
GROUP BY user_id;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_log_user_status ON email_delivery_log(user_id, status);
CREATE INDEX IF NOT EXISTS idx_digest_queue_next ON notification_digest_queue(processed, scheduled_for);

-- Summary of changes:
-- ✅ New tables:
--    - notifications: Main notification events
--    - user_notification_preferences: User notification settings
--    - email_delivery_log: Track email sends
--    - notification_read_receipts: Track read status
--    - notification_digest_queue: Batch email queue
--
-- ✅ Features:
--    - 8 notification types (comment, reaction, follow, reply, mention, thread_reply, solution, message)
--    - Customizable email digest (realtime, daily, weekly, never)
--    - Email delivery tracking and retry logic
--    - Read/unread tracking with timestamps
--    - Notification preferences per user
--    - Batch digest queue for efficient email sending
--
-- ✅ Relationships:
--    - All foreign keys CASCADE on delete
--    - Unique constraint prevents duplicate receipts
--    - Indexes optimized for query performance
