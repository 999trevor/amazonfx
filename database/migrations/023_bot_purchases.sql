ALTER TABLE bot_products
  ADD COLUMN specifications TEXT NULL AFTER setup_information,
  ADD COLUMN package_file_key VARCHAR(100) NULL AFTER specifications,
  ADD COLUMN package_file_name VARCHAR(255) NULL AFTER package_file_key;

UPDATE bot_products
SET specifications = 'Verified specifications pending administrator review.'
WHERE specifications IS NULL;

CREATE TABLE bot_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  bot_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  provider VARCHAR(20) NOT NULL DEFAULT 'paystack',
  provider_reference VARCHAR(80) NOT NULL,
  provider_transaction_id VARCHAR(100) NULL,
  status ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  error_message TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bot_payments_reference (provider_reference),
  KEY idx_bot_payments_user_bot_status (user_id, bot_id, status),
  CONSTRAINT fk_bot_payments_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bot_payments_bot FOREIGN KEY (bot_id)
    REFERENCES bot_products (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE bot_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  bot_id BIGINT UNSIGNED NOT NULL,
  status ENUM('active', 'expired') NOT NULL DEFAULT 'active',
  starts_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at DATETIME NOT NULL,
  last_payment_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bot_subscription_user_bot (user_id, bot_id),
  KEY idx_bot_subscriptions_expiry (status, ends_at),
  CONSTRAINT fk_bot_subscriptions_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bot_subscriptions_bot FOREIGN KEY (bot_id)
    REFERENCES bot_products (id) ON DELETE RESTRICT,
  CONSTRAINT fk_bot_subscriptions_payment FOREIGN KEY (last_payment_id)
    REFERENCES bot_payments (id) ON DELETE RESTRICT
) ENGINE=InnoDB;
