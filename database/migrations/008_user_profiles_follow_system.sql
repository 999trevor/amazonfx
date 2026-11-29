-- Phase 1: User Profiles & Follow System
-- Adds social features: profiles, follows, and user statistics

-- Enhance users table with profile fields
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio VARCHAR(500);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);
ALTER TABLE users ADD COLUMN IF NOT EXISTS trading_focus ENUM('forex','crypto','indices','commodities','mixed') DEFAULT 'mixed';
ALTER TABLE users ADD COLUMN IF NOT EXISTS experience_level ENUM('beginner','intermediate','advanced','expert') DEFAULT 'beginner';

-- User follow relationships
CREATE TABLE IF NOT EXISTS user_follows (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  follower_id BIGINT UNSIGNED NOT NULL,
  following_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_follow (follower_id, following_id),
  KEY idx_follower (follower_id),
  KEY idx_following (following_id),
  CONSTRAINT fk_follows_follower FOREIGN KEY (follower_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_follows_following FOREIGN KEY (following_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- User statistics tracking
CREATE TABLE IF NOT EXISTS user_stats (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  post_count INT UNSIGNED NOT NULL DEFAULT 0,
  comment_count INT UNSIGNED NOT NULL DEFAULT 0,
  reaction_count INT UNSIGNED NOT NULL DEFAULT 0,
  follower_count INT UNSIGNED NOT NULL DEFAULT 0,
  following_count INT UNSIGNED NOT NULL DEFAULT 0,
  helpful_posts INT UNSIGNED NOT NULL DEFAULT 0,
  last_active_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_stats_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_user_stats_follower ON user_stats(follower_count DESC);
CREATE INDEX IF NOT EXISTS idx_user_stats_active ON user_stats(last_active_at DESC);

-- Summary of changes:
-- ✅ New tables:
--    - user_follows: Follow relationships between users
--    - user_stats: User statistics and activity tracking
--
-- ✅ Enhanced users table:
--    - bio (500 chars)
--    - avatar_url
--    - trading_focus (forex, crypto, indices, commodities, mixed)
--    - experience_level (beginner, intermediate, advanced, expert)
--
-- ✅ Relationships:
--    - All foreign keys CASCADE on delete
--    - Unique constraint prevents duplicate follows
--    - Stats auto-initialized when needed
