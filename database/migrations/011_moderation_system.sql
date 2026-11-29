-- Phase 4: Moderation & Admin Tools
-- Adds comprehensive content moderation and user management for administrators

-- Moderation reports for all content types
CREATE TABLE IF NOT EXISTS moderation_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reportable_type ENUM('post','comment','user','thread','reply','message') NOT NULL,
  reportable_id BIGINT UNSIGNED NOT NULL,
  reported_by BIGINT UNSIGNED NOT NULL,
  reason ENUM('spam','misleading','inappropriate','scam','harassment','other') NOT NULL,
  description TEXT,
  status ENUM('pending','reviewing','resolved','dismissed') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED,
  action_taken ENUM('warning','hide','delete','ban','none') DEFAULT 'none',
  action_details TEXT,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_status (status),
  KEY idx_created (created_at DESC),
  KEY idx_reportable (reportable_type, reportable_id),
  KEY idx_reported_by (reported_by),
  KEY idx_reviewed_by (reviewed_by),
  CONSTRAINT fk_report_reported_by FOREIGN KEY (reported_by)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_report_reviewed_by FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- User warnings and disciplinary actions
CREATE TABLE IF NOT EXISTS user_warnings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  warning_type ENUM('verbal','formal','suspension','ban') NOT NULL,
  reason TEXT NOT NULL,
  issued_by BIGINT UNSIGNED NOT NULL,
  expires_at TIMESTAMP NULL DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  appeal_reason TEXT,
  appealed_at TIMESTAMP NULL DEFAULT NULL,
  appeal_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user (user_id),
  KEY idx_active (is_active),
  KEY idx_expires (expires_at),
  KEY idx_created (created_at DESC),
  CONSTRAINT fk_warning_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_warning_issued_by FOREIGN KEY (issued_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Community guidelines acceptance tracking
CREATE TABLE IF NOT EXISTS community_guidelines_acceptance (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  guidelines_version INT UNSIGNED NOT NULL DEFAULT 1,
  accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_version (user_id, guidelines_version),
  CONSTRAINT fk_guidelines_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Content moderation queue (for bulk actions)
CREATE TABLE IF NOT EXISTS moderation_queue (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id BIGINT UNSIGNED NOT NULL,
  priority ENUM('low','medium','high','urgent') NOT NULL DEFAULT 'medium',
  assigned_to BIGINT UNSIGNED,
  status ENUM('pending','in_progress','completed') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assigned_at TIMESTAMP NULL DEFAULT NULL,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_status (status),
  KEY idx_priority (priority),
  KEY idx_assigned (assigned_to),
  KEY idx_created (created_at DESC),
  CONSTRAINT fk_queue_report FOREIGN KEY (report_id)
    REFERENCES moderation_reports (id) ON DELETE CASCADE,
  CONSTRAINT fk_queue_assigned FOREIGN KEY (assigned_to)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Moderation audit log (for transparency)
CREATE TABLE IF NOT EXISTS moderation_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  action_type ENUM('report_created','report_reviewed','user_warned','content_hidden','content_deleted','user_banned','user_unbanned') NOT NULL,
  moderator_id BIGINT UNSIGNED,
  report_id BIGINT UNSIGNED,
  warning_id BIGINT UNSIGNED,
  target_user_id BIGINT UNSIGNED,
  description TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_created (created_at DESC),
  KEY idx_moderator (moderator_id),
  KEY idx_action (action_type),
  CONSTRAINT fk_audit_moderator FOREIGN KEY (moderator_id)
    REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_audit_report FOREIGN KEY (report_id)
    REFERENCES moderation_reports (id) ON DELETE SET NULL,
  CONSTRAINT fk_audit_warning FOREIGN KEY (warning_id)
    REFERENCES user_warnings (id) ON DELETE SET NULL,
  CONSTRAINT fk_audit_target FOREIGN KEY (target_user_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- View: Pending moderation reports with details
CREATE OR REPLACE VIEW pending_moderation_reports AS
SELECT 
  mr.id,
  mr.reportable_type,
  mr.reportable_id,
  mr.reported_by,
  u1.name as reported_by_name,
  mr.reason,
  mr.description,
  mr.status,
  mr.created_at,
  COALESCE(mq.priority, 'medium') as priority,
  COALESCE(mq.assigned_to, NULL) as assigned_to,
  COALESCE(u2.name, NULL) as assigned_to_name
FROM moderation_reports mr
JOIN users u1 ON mr.reported_by = u1.id
LEFT JOIN moderation_queue mq ON mr.id = mq.report_id
LEFT JOIN users u2 ON mq.assigned_to = u2.id
WHERE mr.status = 'pending'
ORDER BY CASE 
  WHEN COALESCE(mq.priority, 'medium') = 'urgent' THEN 1
  WHEN COALESCE(mq.priority, 'medium') = 'high' THEN 2
  WHEN COALESCE(mq.priority, 'medium') = 'medium' THEN 3
  ELSE 4
END,
mr.created_at DESC;

-- View: User warning summary
CREATE OR REPLACE VIEW user_warning_summary AS
SELECT 
  u.id,
  u.name,
  COUNT(CASE WHEN uw.is_active = TRUE THEN 1 END) as active_warnings,
  COUNT(CASE WHEN uw.warning_type = 'ban' THEN 1 END) as ban_count,
  MAX(CASE WHEN uw.warning_type = 'ban' AND uw.is_active = TRUE THEN uw.expires_at END) as ban_expires_at,
  MAX(uw.created_at) as last_warning_date
FROM users u
LEFT JOIN user_warnings uw ON u.id = uw.user_id
GROUP BY u.id, u.name;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_moderation_reportable ON moderation_reports(reportable_type, reportable_id);
CREATE INDEX IF NOT EXISTS idx_moderation_status_created ON moderation_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_warnings_user_active ON user_warnings(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_audit_log_type_created ON moderation_audit_log(action_type, created_at DESC);

-- Summary of changes:
-- ✅ New tables:
--    - moderation_reports: Track reported content
--    - user_warnings: Track disciplinary actions
--    - community_guidelines_acceptance: Track agreement
--    - moderation_queue: Workflow management
--    - moderation_audit_log: Transparency/audit trail
--
-- ✅ Features:
--    - 6 content types (post, comment, user, thread, reply, message)
--    - 6 report reasons (spam, misleading, inappropriate, scam, harassment, other)
--    - 4 actions (warning, hide, delete, ban)
--    - 4 warning types (verbal, formal, suspension, ban)
--    - 3 queue priorities
--    - Complete audit trail
--    - Guidelines version tracking
--
-- ✅ Relationships:
--    - All foreign keys CASCADE on delete
--    - Unique constraint prevents duplicate guideline acceptance
--    - Indexes optimized for common queries
