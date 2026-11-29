-- Phase 2: Discussion Forums & Threads
-- Adds comprehensive forum system with threaded discussions and categories

-- Discussion threads table
CREATE TABLE IF NOT EXISTS discussion_threads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category ENUM('market_analysis','trading_strategies','news_and_events','tools_and_resources','general_discussion') NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  reply_count INT UNSIGNED NOT NULL DEFAULT 0,
  last_reply_at TIMESTAMP NULL DEFAULT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  KEY idx_category (category),
  KEY idx_created (created_at DESC),
  KEY idx_pinned (is_pinned),
  KEY idx_reply_count (reply_count DESC),
  CONSTRAINT fk_thread_creator FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Discussion replies table (supports nested replies)
CREATE TABLE IF NOT EXISTS discussion_replies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  reply_to_id BIGINT UNSIGNED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_solution BOOLEAN NOT NULL DEFAULT FALSE,
  helpful_count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_thread (thread_id),
  KEY idx_user (user_id),
  KEY idx_reply_to (reply_to_id),
  KEY idx_created (created_at),
  KEY idx_solution (is_solution),
  CONSTRAINT fk_reply_thread FOREIGN KEY (thread_id)
    REFERENCES discussion_threads (id) ON DELETE CASCADE,
  CONSTRAINT fk_reply_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reply_to_reply FOREIGN KEY (reply_to_id)
    REFERENCES discussion_replies (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Thread subscriptions (users watching for updates)
CREATE TABLE IF NOT EXISTS thread_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_subscription (thread_id, user_id),
  KEY idx_user (user_id),
  CONSTRAINT fk_sub_thread FOREIGN KEY (thread_id)
    REFERENCES discussion_threads (id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Reply helpful votes
CREATE TABLE IF NOT EXISTS reply_helpful_votes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reply_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vote (reply_id, user_id),
  CONSTRAINT fk_vote_reply FOREIGN KEY (reply_id)
    REFERENCES discussion_replies (id) ON DELETE CASCADE,
  CONSTRAINT fk_vote_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- View: Forum threads with engagement stats
CREATE OR REPLACE VIEW forum_threads_with_stats AS
SELECT 
  dt.id,
  dt.title,
  dt.description,
  dt.category,
  dt.created_by,
  u.name as creator_name,
  u.avatar_url as creator_avatar,
  dt.created_at,
  dt.updated_at,
  dt.view_count,
  dt.reply_count,
  dt.last_reply_at,
  dt.is_pinned,
  dt.is_locked,
  COUNT(DISTINCT ts.id) as subscriber_count,
  COUNT(DISTINCT dr.id) as reply_count_calc
FROM discussion_threads dt
JOIN users u ON dt.created_by = u.id
LEFT JOIN thread_subscriptions ts ON dt.id = ts.thread_id
LEFT JOIN discussion_replies dr ON dt.id = dr.thread_id
GROUP BY dt.id, dt.title, dt.description, dt.category, dt.created_by, u.name, u.avatar_url, 
         dt.created_at, dt.updated_at, dt.view_count, dt.reply_count, dt.last_reply_at, 
         dt.is_pinned, dt.is_locked;

-- View: Thread replies with user info and helpful count
CREATE OR REPLACE VIEW forum_replies_with_stats AS
SELECT 
  dr.id,
  dr.thread_id,
  dr.user_id,
  u.name as user_name,
  u.avatar_url as user_avatar,
  u.experience_level as user_level,
  dr.content,
  dr.reply_to_id,
  dr.created_at,
  dr.updated_at,
  dr.is_solution,
  COUNT(DISTINCT rhv.id) as helpful_count_calc,
  dr.helpful_count
FROM discussion_replies dr
JOIN users u ON dr.user_id = u.id
LEFT JOIN reply_helpful_votes rhv ON dr.id = rhv.reply_id
GROUP BY dr.id, dr.thread_id, dr.user_id, u.name, u.avatar_url, u.experience_level, 
         dr.content, dr.reply_to_id, dr.created_at, dr.updated_at, dr.is_solution, dr.helpful_count;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_threads_category_created ON discussion_threads(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_replies_thread_created ON discussion_replies(thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_threads_last_reply ON discussion_threads(last_reply_at DESC);

-- Summary of changes:
-- ✅ New tables:
--    - discussion_threads: Main forum threads with metadata
--    - discussion_replies: Replies to threads (supports nesting)
--    - thread_subscriptions: Track user subscriptions
--    - reply_helpful_votes: Track helpful votes on replies
--
-- ✅ Features:
--    - 5 forum categories (market analysis, strategies, news, tools, general)
--    - Nested replies (reply_to_id for threading)
--    - Solution marking (is_solution flag)
--    - Helpful votes with deduplication
--    - Thread pinning and locking
--    - View count tracking
--    - Subscription tracking
--
-- ✅ Relationships:
--    - All foreign keys CASCADE on user delete
--    - Thread delete cascades to replies and subscriptions
--    - Unique constraints prevent duplicate votes/subscriptions
