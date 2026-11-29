-- Phase 5: Social Features
-- Adds @mentions, hashtags, direct messaging, and reputation badges

-- Post mentions (tagging other users in content)
CREATE TABLE IF NOT EXISTS post_mentions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_type ENUM('thread','reply','message') NOT NULL,
  post_id BIGINT UNSIGNED NOT NULL,
  mentioned_user_id BIGINT UNSIGNED NOT NULL,
  mentioned_by BIGINT UNSIGNED NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mention (post_type, post_id, mentioned_user_id),
  KEY idx_mentioned_user (mentioned_user_id, is_read),
  KEY idx_created (created_at DESC),
  CONSTRAINT fk_mention_mentioned FOREIGN KEY (mentioned_user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_mention_by FOREIGN KEY (mentioned_by)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Hashtags for categorizing content
CREATE TABLE IF NOT EXISTS post_hashtags (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_type ENUM('thread','reply','message') NOT NULL,
  post_id BIGINT UNSIGNED NOT NULL,
  hashtag VARCHAR(100) NOT NULL COLLATE utf8mb4_unicode_ci,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hashtag (hashtag),
  KEY idx_post (post_type, post_id),
  KEY idx_created (created_at DESC),
  UNIQUE KEY uq_post_hashtag (post_type, post_id, hashtag)
) ENGINE=InnoDB;

-- Direct messages between users
CREATE TABLE IF NOT EXISTS direct_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_conversation (conversation_id, created_at DESC),
  KEY idx_sender (sender_id),
  KEY idx_is_read (is_read),
  CONSTRAINT fk_message_conversation FOREIGN KEY (conversation_id)
    REFERENCES message_conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_message_sender FOREIGN KEY (sender_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Message conversations (participants)
CREATE TABLE IF NOT EXISTS message_conversations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_1_id BIGINT UNSIGNED NOT NULL,
  user_2_id BIGINT UNSIGNED NOT NULL,
  last_message_at TIMESTAMP NULL DEFAULT NULL,
  user_1_archived BOOLEAN NOT NULL DEFAULT FALSE,
  user_2_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_conversation (user_1_id, user_2_id),
  KEY idx_user_1 (user_1_id),
  KEY idx_user_2 (user_2_id),
  KEY idx_last_message (last_message_at DESC),
  CONSTRAINT fk_conv_user_1 FOREIGN KEY (user_1_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_user_2 FOREIGN KEY (user_2_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_users_different CHECK (user_1_id != user_2_id)
) ENGINE=InnoDB;

-- User reputation badges
CREATE TABLE IF NOT EXISTS user_badges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  badge_type ENUM('helpfulness','participation','knowledge','community','moderator') NOT NULL,
  badge_name VARCHAR(100) NOT NULL,
  badge_description TEXT,
  earned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_badge (user_id, badge_type, badge_name),
  KEY idx_user (user_id),
  KEY idx_type (badge_type),
  KEY idx_earned (earned_at DESC),
  CONSTRAINT fk_badge_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Views
CREATE OR REPLACE VIEW active_conversations AS
SELECT 
  mc.id,
  mc.user_1_id,
  u1.name as user_1_name,
  mc.user_2_id,
  u2.name as user_2_name,
  mc.last_message_at,
  (SELECT COUNT(*) FROM direct_messages WHERE conversation_id = mc.id AND is_read = FALSE) as unread_count,
  (SELECT content FROM direct_messages WHERE conversation_id = mc.id ORDER BY created_at DESC LIMIT 1) as last_message,
  mc.created_at
FROM message_conversations mc
JOIN users u1 ON mc.user_1_id = u1.id
JOIN users u2 ON mc.user_2_id = u2.id
WHERE mc.user_1_archived = FALSE AND mc.user_2_archived = FALSE
ORDER BY COALESCE(mc.last_message_at, mc.created_at) DESC;

CREATE OR REPLACE VIEW trending_hashtags AS
SELECT 
  ph.hashtag,
  COUNT(DISTINCT ph.post_id) as usage_count,
  MAX(ph.created_at) as last_used,
  COUNT(DISTINCT CASE WHEN ph.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN ph.post_id END) as usage_24h
FROM post_hashtags ph
GROUP BY ph.hashtag
HAVING usage_count >= 2
ORDER BY usage_24h DESC, usage_count DESC
LIMIT 100;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_mentions_user_read ON post_mentions(mentioned_user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_mentions_post ON post_mentions(post_type, post_id);
CREATE INDEX IF NOT EXISTS idx_hashtags_trending ON post_hashtags(hashtag, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_user ON message_conversations(user_1_id, user_2_id);
CREATE INDEX IF NOT EXISTS idx_badges_user_type ON user_badges(user_id, badge_type);

-- Summary of changes:
-- ✅ New tables:
--    - post_mentions: @mentions with read tracking
--    - post_hashtags: Hashtag tagging system
--    - direct_messages: DM content
--    - message_conversations: DM participants
--    - user_badges: Reputation badges
--
-- ✅ Features:
--    - Mention notifications with read status
--    - Hashtag trending
--    - 1-to-1 messaging
--    - Archive functionality
--    - 5 badge types (helpfulness, participation, knowledge, community, moderator)
--
-- ✅ Views:
--    - active_conversations: List with unread counts
--    - trending_hashtags: Real-time trending
