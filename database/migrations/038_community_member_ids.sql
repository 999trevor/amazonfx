ALTER TABLE users
  ADD COLUMN IF NOT EXISTS public_id VARCHAR(27) NULL AFTER id;

UPDATE users
SET public_id = CONCAT('FX-', UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 24)))
WHERE public_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_public_id ON users (public_id);

ALTER TABLE users
  MODIFY COLUMN public_id VARCHAR(27) NOT NULL;
