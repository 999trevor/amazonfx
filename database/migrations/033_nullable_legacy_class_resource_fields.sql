-- Resource creation now uses title/file_url/file_key; keep legacy columns nullable.
ALTER TABLE class_resources
  MODIFY COLUMN resource_name VARCHAR(255) NULL,
  MODIFY COLUMN resource_url VARCHAR(500) NULL;
