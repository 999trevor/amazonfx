ALTER TABLE notifications
  MODIFY COLUMN type ENUM(
    'comment',
    'reaction',
    'follow',
    'reply',
    'mention',
    'thread_reply',
    'solution',
    'message',
    'announcement',
    'signal',
    'support'
  ) NOT NULL,
  MODIFY COLUMN related_type ENUM(
    'post',
    'comment',
    'thread',
    'reply',
    'message',
    'user',
    'announcement',
    'signal',
    'support_ticket'
  ) NOT NULL;

ALTER TABLE user_notification_preferences
  ADD COLUMN notify_announcements BOOLEAN NOT NULL DEFAULT TRUE AFTER notify_messages,
  ADD COLUMN notify_signals BOOLEAN NOT NULL DEFAULT TRUE AFTER notify_announcements,
  ADD COLUMN notify_support BOOLEAN NOT NULL DEFAULT TRUE AFTER notify_signals;

CREATE INDEX idx_notifications_user_type_created
  ON notifications (user_id, type, created_at);
