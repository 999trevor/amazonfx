-- Migration 016: Enhance Classes System
-- Adds instructor management, attendance tracking, and class enrollment support
-- Date: October 29, 2026

-- Add new columns to classes table
ALTER TABLE classes ADD COLUMN instructor_id BIGINT UNSIGNED NULL AFTER duration_minutes;
ALTER TABLE classes ADD COLUMN max_capacity INT UNSIGNED DEFAULT 50 AFTER instructor_id;
ALTER TABLE classes ADD COLUMN difficulty_level ENUM('beginner', 'intermediate', 'advanced', 'professional') DEFAULT 'beginner' AFTER max_capacity;
ALTER TABLE classes ADD COLUMN meeting_url VARCHAR(500) NULL AFTER difficulty_level;
ALTER TABLE classes ADD COLUMN zoom_link VARCHAR(500) NULL AFTER meeting_url;
ALTER TABLE classes ADD COLUMN tags VARCHAR(255) NULL AFTER zoom_link;

-- Add indexes for performance
ALTER TABLE classes ADD KEY idx_classes_instructor (instructor_id);
ALTER TABLE classes ADD KEY idx_classes_difficulty (difficulty_level);

-- Create class_enrollments table to track user enrollment/registration
CREATE TABLE IF NOT EXISTS class_enrollments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attendance_status ENUM('registered', 'attended', 'missed', 'excused') DEFAULT 'registered',
  attended_at TIMESTAMP NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_class_enrollment (user_id, class_id),
  KEY idx_enrollments_user (user_id),
  KEY idx_enrollments_class (class_id),
  KEY idx_enrollments_status (attendance_status),
  CONSTRAINT fk_class_enrollments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_class_enrollments_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create class_recordings table for storing recorded class videos
CREATE TABLE IF NOT EXISTS class_recordings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  video_url VARCHAR(500) NOT NULL,
  duration_minutes INT UNSIGNED DEFAULT 0,
  file_size_mb DECIMAL(10, 2) NULL,
  upload_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  available_to_users BOOLEAN DEFAULT TRUE,
  view_count INT UNSIGNED DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_recordings_class (class_id),
  KEY idx_recordings_available (available_to_users),
  CONSTRAINT fk_recordings_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create class_resources table for attachments and materials
CREATE TABLE IF NOT EXISTS class_resources (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  resource_name VARCHAR(255) NOT NULL,
  resource_url VARCHAR(500) NOT NULL,
  resource_type ENUM('pdf', 'document', 'spreadsheet', 'link', 'image', 'video') DEFAULT 'document',
  file_size_mb DECIMAL(10, 2) NULL,
  upload_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_resources_class (class_id),
  CONSTRAINT fk_resources_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create class_ratings table for student feedback
CREATE TABLE IF NOT EXISTS class_ratings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  rating INT UNSIGNED NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback TEXT NULL,
  rated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_class_rating (user_id, class_id),
  KEY idx_ratings_class (class_id),
  KEY idx_ratings_user (user_id),
  CONSTRAINT fk_ratings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ratings_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Add foreign key constraint for instructor_id (references users table)
ALTER TABLE classes ADD CONSTRAINT fk_classes_instructor FOREIGN KEY (instructor_id) REFERENCES users(id) ON DELETE SET NULL;

-- Update status enum to include 'in_progress'
ALTER TABLE classes MODIFY status ENUM('scheduled', 'in_progress', 'cancelled', 'completed') NOT NULL DEFAULT 'scheduled';

-- Create indexes for improved query performance
ALTER TABLE classes ADD KEY idx_classes_status_start_instructor (status, starts_at, instructor_id);
ALTER TABLE class_enrollments ADD KEY idx_enrollments_class_status (class_id, attendance_status);

-- Create view for class statistics
CREATE OR REPLACE VIEW class_statistics AS
SELECT 
  c.id,
  c.title,
  c.instructor_id,
  COALESCE(COUNT(DISTINCT ce.user_id), 0) as enrolled_count,
  COALESCE(SUM(CASE WHEN ce.attendance_status = 'attended' THEN 1 ELSE 0 END), 0) as attended_count,
  COALESCE(SUM(CASE WHEN ce.attendance_status = 'missed' THEN 1 ELSE 0 END), 0) as missed_count,
  ROUND(COALESCE(AVG(cr.rating), 0), 2) as avg_rating,
  COALESCE(COUNT(DISTINCT cr.id), 0) as total_ratings,
  c.max_capacity,
  ROUND((COALESCE(COUNT(DISTINCT ce.user_id), 0) / c.max_capacity) * 100, 2) as capacity_percent
FROM classes c
LEFT JOIN class_enrollments ce ON c.id = ce.class_id
LEFT JOIN class_ratings cr ON c.id = cr.class_id
GROUP BY c.id, c.title, c.instructor_id, c.max_capacity;

-- Add data if needed (sample data disabled by default, uncomment to use)
-- INSERT INTO classes (title, description, starts_at, duration_minutes, instructor_id, max_capacity, difficulty_level) 
-- VALUES (
--   'Advanced Technical Analysis',
--   'Deep dive into market structure and smart money concepts',
--   DATE_ADD(NOW(), INTERVAL 3 DAY),
--   120,
--   1,
--   50,
--   'advanced'
-- );
