-- Phase 6: Analytics & Trending
-- Adds comprehensive analytics, trending content, and recommendation systems

-- Daily activity metrics
CREATE TABLE IF NOT EXISTS activity_metrics (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  metric_date DATE NOT NULL,
  total_users_active INT UNSIGNED DEFAULT 0,
  total_posts INT UNSIGNED DEFAULT 0,
  total_comments INT UNSIGNED DEFAULT 0,
  total_threads INT UNSIGNED DEFAULT 0,
  total_replies INT UNSIGNED DEFAULT 0,
  total_messages INT UNSIGNED DEFAULT 0,
  total_reactions INT UNSIGNED DEFAULT 0,
  avg_engagement_score DECIMAL(5, 2) DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_date (metric_date),
  KEY idx_date (metric_date DESC)
) ENGINE=InnoDB;

-- User engagement scoring
CREATE TABLE IF NOT EXISTS user_engagement (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  engagement_score DECIMAL(8, 2) DEFAULT 0,
  posts_count INT UNSIGNED DEFAULT 0,
  comments_count INT UNSIGNED DEFAULT 0,
  threads_created INT UNSIGNED DEFAULT 0,
  replies_count INT UNSIGNED DEFAULT 0,
  reactions_given INT UNSIGNED DEFAULT 0,
  helpful_votes_received INT UNSIGNED DEFAULT 0,
  messages_sent INT UNSIGNED DEFAULT 0,
  followers_count INT UNSIGNED DEFAULT 0,
  last_activity_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user (user_id),
  KEY idx_score (engagement_score DESC),
  KEY idx_activity (last_activity_at DESC),
  CONSTRAINT fk_engagement_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Trending content cache
CREATE TABLE IF NOT EXISTS trending_content (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  content_type ENUM('thread','reply','user','hashtag') NOT NULL,
  content_id BIGINT UNSIGNED,
  content_title VARCHAR(255),
  trending_score DECIMAL(10, 4) DEFAULT 0,
  view_count INT UNSIGNED DEFAULT 0,
  interaction_count INT UNSIGNED DEFAULT 0,
  trending_rank INT UNSIGNED,
  time_window ENUM('24h','7d','30d') NOT NULL DEFAULT '24h',
  calculated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_type_time (content_type, time_window),
  KEY idx_score (trending_score DESC),
  KEY idx_rank (trending_rank),
  KEY idx_calculated (calculated_at DESC)
) ENGINE=InnoDB;

-- User recommendations
CREATE TABLE IF NOT EXISTS user_recommendations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  recommended_user_id BIGINT UNSIGNED NOT NULL,
  recommendation_type ENUM('follow','collaborate','mentor') NOT NULL,
  score DECIMAL(8, 4) DEFAULT 0,
  reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  clicked_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rec (user_id, recommended_user_id, recommendation_type),
  KEY idx_user (user_id),
  KEY idx_score (score DESC),
  CONSTRAINT fk_rec_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_rec_recommended FOREIGN KEY (recommended_user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Content recommendations
CREATE TABLE IF NOT EXISTS content_recommendations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  content_type ENUM('thread','reply','topic') NOT NULL,
  content_id BIGINT UNSIGNED NOT NULL,
  recommendation_score DECIMAL(8, 4) DEFAULT 0,
  reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  clicked_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_content_rec (user_id, content_type, content_id),
  KEY idx_user (user_id),
  KEY idx_score (recommendation_score DESC),
  CONSTRAINT fk_content_rec_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Community health metrics
CREATE TABLE IF NOT EXISTS community_health (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  health_date DATE NOT NULL,
  moderation_cases INT UNSIGNED DEFAULT 0,
  user_warnings_issued INT UNSIGNED DEFAULT 0,
  content_removed INT UNSIGNED DEFAULT 0,
  users_banned INT UNSIGNED DEFAULT 0,
  reported_posts INT UNSIGNED DEFAULT 0,
  resolved_reports INT UNSIGNED DEFAULT 0,
  health_score DECIMAL(5, 2) DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_date (health_date),
  KEY idx_date (health_date DESC),
  KEY idx_score (health_score DESC)
) ENGINE=InnoDB;

-- Views for analytics

-- Top trending threads (24h)
CREATE OR REPLACE VIEW trending_threads_24h AS
SELECT 
  dt.id,
  dt.title,
  dt.description,
  COUNT(DISTINCT dr.id) as reply_count,
  COUNT(DISTINCT rv.id) as helpful_votes,
  COUNT(DISTINCT pm.id) as mention_count,
  COUNT(DISTINCT ts.id) as subscription_count,
  dt.created_at,
  dt.view_count as views,
  (COUNT(DISTINCT dr.id) * 2 + COUNT(DISTINCT rv.id) * 3 + COUNT(DISTINCT pm.id) * 1.5) as engagement_score
FROM discussion_threads dt
LEFT JOIN discussion_replies dr ON dt.id = dr.thread_id AND dr.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
LEFT JOIN reply_helpful_votes rv ON dr.id = rv.reply_id AND rv.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
LEFT JOIN post_mentions pm ON pm.post_type = 'thread' AND pm.post_id = dt.id AND pm.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
LEFT JOIN thread_subscriptions ts ON dt.id = ts.thread_id
WHERE dt.created_at > DATE_SUB(NOW(), INTERVAL 7 DAY)
GROUP BY dt.id
HAVING engagement_score > 0
ORDER BY engagement_score DESC
LIMIT 100;

-- Most active users (24h)
CREATE OR REPLACE VIEW active_users_24h AS
SELECT 
  u.id,
  u.name,
  COUNT(DISTINCT CASE WHEN dt.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dt.id END) as threads_created,
  COUNT(DISTINCT CASE WHEN dr.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dr.id END) as replies_created,
  COUNT(DISTINCT CASE WHEN dm.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dm.id END) as messages_sent,
  MAX(GREATEST(
    COALESCE(dt.created_at, '2000-01-01'),
    COALESCE(dr.created_at, '2000-01-01'),
    COALESCE(dm.created_at, '2000-01-01')
  )) as last_activity,
  (
    COUNT(DISTINCT CASE WHEN dt.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dt.id END) * 5 +
    COUNT(DISTINCT CASE WHEN dr.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dr.id END) * 3 +
    COUNT(DISTINCT CASE WHEN dm.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dm.id END) * 1
  ) as activity_score
FROM users u
LEFT JOIN discussion_threads dt ON u.id = dt.created_by
LEFT JOIN discussion_replies dr ON u.id = dr.user_id
LEFT JOIN direct_messages dm ON u.id = dm.sender_id
WHERE u.status = 'active'
GROUP BY u.id
HAVING activity_score > 0
ORDER BY activity_score DESC
LIMIT 100;

-- Popular topics by engagement
CREATE OR REPLACE VIEW popular_topics AS
SELECT 
  dt.category,
  COUNT(DISTINCT dt.id) as thread_count,
  SUM(dt.view_count) as total_views,
  COUNT(DISTINCT dr.id) as total_replies,
  AVG(dt.view_count) as avg_views,
  MAX(dt.created_at) as last_thread_date,
  (COUNT(DISTINCT dt.id) * 2 + COUNT(DISTINCT dr.id) * 1 + SUM(dt.view_count) * 0.01) as topic_score
FROM discussion_threads dt
LEFT JOIN discussion_replies dr ON dt.id = dr.thread_id
WHERE dt.created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)
GROUP BY dt.category
ORDER BY topic_score DESC;

-- Community engagement timeline
CREATE OR REPLACE VIEW community_engagement_timeline AS
SELECT 
  activity_date,
  SUM(threads_posted) as threads_posted,
  SUM(replies_posted) as replies_posted,
  SUM(messages_sent) as messages_sent,
  COUNT(DISTINCT user_id) as active_users,
  (SUM(threads_posted) * 10 + SUM(replies_posted) * 5 + SUM(messages_sent)) as daily_engagement
FROM (
  SELECT DATE(created_at) as activity_date, created_by as user_id,
         1 as threads_posted, 0 as replies_posted, 0 as messages_sent
  FROM discussion_threads
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
  UNION ALL
  SELECT DATE(created_at), user_id, 0, 1, 0
  FROM discussion_replies
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
  UNION ALL
  SELECT DATE(created_at), sender_id, 0, 0, 1
  FROM direct_messages
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
) activity
GROUP BY activity_date
ORDER BY activity_date DESC;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_activity_metrics_date ON activity_metrics(metric_date DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_score ON user_engagement(engagement_score DESC);
CREATE INDEX IF NOT EXISTS idx_trending_score_type ON trending_content(trending_score DESC, content_type);
CREATE INDEX IF NOT EXISTS idx_recommendations_user ON user_recommendations(user_id, score DESC);
CREATE INDEX IF NOT EXISTS idx_content_rec_user ON content_recommendations(user_id, recommendation_score DESC);
CREATE INDEX IF NOT EXISTS idx_community_health_date ON community_health(health_date DESC);

-- Summary of changes:
-- ✅ New tables:
--    - activity_metrics: Daily platform activity
--    - user_engagement: User engagement scores & stats
--    - trending_content: Trending content cache
--    - user_recommendations: Smart user recommendations
--    - content_recommendations: Smart content recommendations
--    - community_health: Moderation & community health tracking
--
-- ✅ Features:
--    - 3 time windows for trending (24h, 7d, 30d)
--    - 3 recommendation types (follow, collaborate, mentor)
--    - Engagement scoring algorithm
--    - Community health monitoring
--    - 5 analytics views for dashboards
--
-- ✅ Views:
--    - trending_threads_24h: Top threads by engagement
--    - active_users_24h: Most active users
--    - popular_topics: Topics by engagement
--    - community_engagement_timeline: 90-day activity chart
