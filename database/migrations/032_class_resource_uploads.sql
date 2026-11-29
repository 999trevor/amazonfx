ALTER TABLE class_resources
  MODIFY COLUMN file_url VARCHAR(500) NULL,
  ADD COLUMN file_key VARCHAR(64) NULL AFTER file_url,
  ADD COLUMN file_name VARCHAR(120) NULL AFTER file_key;
