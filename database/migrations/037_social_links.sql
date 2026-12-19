CREATE TABLE IF NOT EXISTS social_links (
  platform VARCHAR(24) NOT NULL,
  profile_url VARCHAR(1000) NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (platform)
) ENGINE=InnoDB;

INSERT INTO social_links (platform, profile_url, is_enabled) VALUES
  ('telegram', 'https://t.me/+e8n7MeMBD8E3ZmI0', TRUE),
  ('tiktok', 'https://www.tiktok.com/@amazonbernice0?_r=1&_t=ZS-9CM0P8CASOH', TRUE),
  ('whatsapp', 'https://wa.me/254783030414', TRUE)
ON DUPLICATE KEY UPDATE platform = VALUES(platform);
