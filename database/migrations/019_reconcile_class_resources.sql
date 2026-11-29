-- Align class resource columns with the admin and user API contracts.
-- Migration 017 created the legacy resource_name/resource_url columns; the
-- application and migration 018 use the title/file_url contract.

ALTER TABLE class_resources
  ADD COLUMN IF NOT EXISTS title VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS description TEXT NULL,
  ADD COLUMN IF NOT EXISTS file_type ENUM('pdf', 'document', 'image', 'video', 'spreadsheet', 'other') NULL,
  ADD COLUMN IF NOT EXISTS file_url VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS download_count INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS uploaded_by BIGINT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

UPDATE class_resources
SET title = resource_name
WHERE title IS NULL;

UPDATE class_resources
SET file_url = resource_url
WHERE file_url IS NULL;

UPDATE class_resources
SET file_type = CASE
  WHEN resource_type = 'link' THEN 'other'
  ELSE resource_type
END
WHERE file_type IS NULL;

ALTER TABLE class_resources
  MODIFY COLUMN title VARCHAR(255) NOT NULL,
  MODIFY COLUMN file_type ENUM('pdf', 'document', 'image', 'video', 'spreadsheet', 'other') NOT NULL DEFAULT 'document',
  MODIFY COLUMN file_url VARCHAR(500) NOT NULL;
