-- Admin Community Feed Management
-- Adds admin controls for community posts: approval, pinning, banning, editing

-- Add columns to posts table for admin controls
ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS pinned_by BIGINT UNSIGNED DEFAULT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS edited_by BIGINT UNSIGNED DEFAULT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS original_content TEXT DEFAULT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS moderation_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS moderation_notes TEXT DEFAULT NULL;

-- Create user_post_bans table (users banned from posting)
CREATE TABLE IF NOT EXISTS user_post_bans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  banned_by BIGINT UNSIGNED NOT NULL,
  reason VARCHAR(255),
  banned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_ban (user_id),
  KEY idx_user (user_id),
  KEY idx_expires (expires_at),
  CONSTRAINT fk_ban_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_ban_admin FOREIGN KEY (banned_by)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Create post_moderation_log table (audit trail for admin actions)
CREATE TABLE IF NOT EXISTS post_moderation_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id BIGINT UNSIGNED NOT NULL,
  admin_id BIGINT UNSIGNED NOT NULL,
  action VARCHAR(50) NOT NULL,
  reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_post (post_id),
  KEY idx_admin (admin_id),
  KEY idx_created (created_at DESC),
  CONSTRAINT fk_log_post FOREIGN KEY (post_id)
    REFERENCES posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_log_admin FOREIGN KEY (admin_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_posts_approved ON posts(is_approved);
CREATE INDEX IF NOT EXISTS idx_posts_pinned ON posts(is_pinned);
CREATE INDEX IF NOT EXISTS idx_posts_moderation ON posts(moderation_status);
CREATE INDEX IF NOT EXISTS idx_posts_created_pinned ON posts(is_pinned DESC, created_at DESC);

-- Summary of changes:
-- ✅ Posts table enhancements:
--    - is_approved: Track approval status
--    - is_pinned: Pin important posts
--    - pinned_by/pinned_at: Track who pinned and when
--    - edited_by/edited_at: Track edit history
--    - original_content: Store original content before edits
--    - moderation_status: pending, approved, rejected
--    - moderation_notes: Admin notes on moderation
--
-- ✅ New tables:
--    - user_post_bans: Track banned users
--    - post_moderation_log: Audit trail for all admin actions
--
-- ✅ Features enabled:
--    - Admin can view all posts (approved + pending)
--    - Admin can delete posts
--    - Admin can approve/reject posts (moderation queue)
--    - Admin can ban users from posting
--    - Admin can pin important posts
--    - Admin can edit posts and see original content
--    - Admin can view reported posts
--    - Full audit logging of all actions
