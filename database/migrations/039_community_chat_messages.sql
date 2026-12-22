CREATE TABLE IF NOT EXISTS community_chat_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id ENUM(
    'global',
    'general_discussion',
    'market_analysis',
    'trading_strategies',
    'news_and_events',
    'tools_and_resources'
  ) NOT NULL,
  sender_id BIGINT UNSIGNED NOT NULL,
  content VARCHAR(2000) NOT NULL,
  moderation_status ENUM('approved', 'hidden') NOT NULL DEFAULT 'approved',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_community_chat_room_status_cursor (room_id, moderation_status, id),
  KEY idx_community_chat_sender_created (sender_id, created_at),
  CONSTRAINT fk_community_chat_sender FOREIGN KEY (sender_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE moderation_reports
  MODIFY COLUMN reportable_type ENUM(
    'post',
    'comment',
    'user',
    'thread',
    'reply',
    'message',
    'chat_message'
  ) NOT NULL;
