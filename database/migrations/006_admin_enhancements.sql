-- Add audit logging table for administrative actions
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_user_id BIGINT UNSIGNED NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  details JSON NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_admin (admin_user_id),
  KEY idx_audit_created (created_at DESC),
  KEY idx_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_audit_admin_user FOREIGN KEY (admin_user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Add last_login tracking to users
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP NULL AFTER created_at,
ADD COLUMN IF NOT EXISTS status ENUM('active', 'suspended', 'deleted') NOT NULL DEFAULT 'active' AFTER role;

-- Add featured flag to courses
ALTER TABLE courses
ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE AFTER is_free,
ADD COLUMN IF NOT EXISTS cover_image_url VARCHAR(500) NULL AFTER is_featured;

-- Add progress tracking to course_enrollments
ALTER TABLE course_enrollments
ADD COLUMN IF NOT EXISTS progress_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER completed_at,
ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMP NULL AFTER progress_percent;

-- Add currency field to courses
ALTER TABLE courses
ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'USD' AFTER price;

-- Create payments table for proper payment tracking
CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  payment_method VARCHAR(50) NOT NULL,
  status ENUM('pending', 'completed', 'failed', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending',
  provider VARCHAR(50) NULL,
  provider_transaction_id VARCHAR(255) NULL,
  provider_reference VARCHAR(255) NULL,
  callback_data JSON NULL,
  error_message TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY idx_payments_user (user_id),
  KEY idx_payments_status (status),
  KEY idx_payments_created (created_at DESC),
  KEY idx_payments_provider_ref (provider_reference),
  CONSTRAINT fk_payments_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Add moderation fields to posts
ALTER TABLE posts
ADD COLUMN IF NOT EXISTS moderation_status ENUM('pending', 'approved', 'removed') NOT NULL DEFAULT 'approved' AFTER report_count,
ADD COLUMN IF NOT EXISTS moderated_by BIGINT UNSIGNED NULL AFTER moderation_status,
ADD COLUMN IF NOT EXISTS moderation_reason TEXT NULL AFTER moderated_by,
ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMP NULL AFTER moderation_reason;

-- Create announcements table
CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_by BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  announcement_type ENUM('platform', 'course', 'maintenance', 'update') NOT NULL DEFAULT 'platform',
  target_audience ENUM('all', 'students', 'enrolled_only') NOT NULL DEFAULT 'all',
  course_id BIGINT UNSIGNED NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_announcements_active (is_active, published_at),
  CONSTRAINT fk_announcements_creator FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_announcements_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_course_enrollments_status ON course_enrollments(payment_status);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_posts_moderation ON posts(moderation_status, created_at DESC);

