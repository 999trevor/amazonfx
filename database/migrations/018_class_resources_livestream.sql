-- ============================================================
-- Migration 018: Class Resources & Live Stream Management
-- ============================================================
-- Adds support for downloadable class resources and live stream scheduling

-- Table for class resources (PDFs, slides, materials)
CREATE TABLE IF NOT EXISTS class_resources (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  file_type ENUM('pdf', 'document', 'image', 'video', 'spreadsheet', 'other') NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  file_size_mb DECIMAL(10, 2),
  download_count INT UNSIGNED DEFAULT 0,
  is_public BOOLEAN DEFAULT TRUE,
  uploaded_by BIGINT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_class_id (class_id),
  KEY idx_file_type (file_type),
  KEY idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table for live stream sessions
CREATE TABLE IF NOT EXISTS class_livestreams (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  
  -- Scheduling
  scheduled_start_at DATETIME NOT NULL,
  scheduled_end_at DATETIME NOT NULL,
  
  -- Live stream details
  stream_url VARCHAR(500),
  stream_provider ENUM('youtube', 'twitch', 'custom', 'jitsi', 'zoom') DEFAULT 'custom',
  stream_key VARCHAR(255),
  stream_status ENUM('scheduled', 'live', 'ended', 'cancelled') DEFAULT 'scheduled',
  
  -- Engagement
  viewer_count INT UNSIGNED DEFAULT 0,
  max_viewers INT UNSIGNED,
  recording_available BOOLEAN DEFAULT FALSE,
  recording_url VARCHAR(500),
  
  -- Management
  is_public BOOLEAN DEFAULT TRUE,
  allow_comments BOOLEAN DEFAULT TRUE,
  allow_q_and_a BOOLEAN DEFAULT TRUE,
  created_by BIGINT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_class_id (class_id),
  KEY idx_scheduled_start_at (scheduled_start_at),
  KEY idx_stream_status (stream_status),
  KEY idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table for tracking livestream viewers
CREATE TABLE IF NOT EXISTS livestream_viewers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  livestream_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  left_at TIMESTAMP NULL,
  watch_duration_seconds INT UNSIGNED DEFAULT 0,
  
  FOREIGN KEY (livestream_id) REFERENCES class_livestreams(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_viewer (livestream_id, user_id, joined_at),
  KEY idx_livestream_id (livestream_id),
  KEY idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table for livestream comments/chat
CREATE TABLE IF NOT EXISTS livestream_comments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  livestream_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  message TEXT NOT NULL,
  is_pinned BOOLEAN DEFAULT FALSE,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_by BIGINT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (livestream_id) REFERENCES class_livestreams(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_livestream_id (livestream_id),
  KEY idx_user_id (user_id),
  KEY idx_created_at (created_at),
  KEY idx_is_pinned (is_pinned)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table for Q&A during livestreams
CREATE TABLE IF NOT EXISTS livestream_questions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  livestream_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  answered_by BIGINT UNSIGNED,
  is_featured BOOLEAN DEFAULT FALSE,
  vote_count INT UNSIGNED DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  answered_at TIMESTAMP NULL,
  
  FOREIGN KEY (livestream_id) REFERENCES class_livestreams(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (answered_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_livestream_id (livestream_id),
  KEY idx_is_featured (is_featured),
  KEY idx_answered_at (answered_at),
  KEY idx_vote_count (vote_count DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add new columns to classes table for livestream configuration
ALTER TABLE classes ADD COLUMN IF NOT EXISTS 
  enable_livestream BOOLEAN DEFAULT FALSE AFTER zoom_link;

ALTER TABLE classes ADD COLUMN IF NOT EXISTS 
  livestream_provider ENUM('youtube', 'twitch', 'custom', 'jitsi', 'zoom') DEFAULT 'custom' AFTER enable_livestream;

ALTER TABLE classes ADD COLUMN IF NOT EXISTS 
  has_downloadable_resources BOOLEAN DEFAULT FALSE AFTER livestream_provider;

-- Create index on classes for livestream queries
CREATE INDEX IF NOT EXISTS idx_classes_livestream ON classes(enable_livestream, starts_at);

-- Add statistics view for livestreams
CREATE OR REPLACE VIEW livestream_statistics AS
SELECT 
  ls.id,
  ls.class_id,
  c.title as class_title,
  ls.title as stream_title,
  COUNT(DISTINCT lv.user_id) as unique_viewers,
  MAX(lv.watch_duration_seconds) as max_watch_duration,
  AVG(lv.watch_duration_seconds) as avg_watch_duration,
  COUNT(DISTINCT lc.id) as total_comments,
  COUNT(DISTINCT lq.id) as total_questions,
  COUNT(DISTINCT CASE WHEN lq.answered_at IS NOT NULL THEN lq.id END) as answered_questions,
  SUM(lq.vote_count) as total_question_votes,
  ls.stream_status,
  ls.created_at
FROM class_livestreams ls
LEFT JOIN classes c ON ls.class_id = c.id
LEFT JOIN livestream_viewers lv ON ls.id = lv.livestream_id
LEFT JOIN livestream_comments lc ON ls.id = lc.livestream_id AND lc.is_deleted = FALSE
LEFT JOIN livestream_questions lq ON ls.id = lq.livestream_id
GROUP BY ls.id, ls.class_id, c.title, ls.title, ls.stream_status, ls.created_at;

COMMIT;
