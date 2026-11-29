UPDATE classes
SET max_capacity = 50
WHERE max_capacity IS NULL;

ALTER TABLE classes
  MODIFY max_capacity INT UNSIGNED NOT NULL DEFAULT 50;
