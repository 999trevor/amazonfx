CREATE TABLE IF NOT EXISTS bot_products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  monthly_price DECIMAL(10, 2) NOT NULL DEFAULT 100.00,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  platform_compatibility VARCHAR(255) NOT NULL DEFAULT 'To be confirmed',
  setup_information TEXT NOT NULL,
  listing_status ENUM('published', 'hidden') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bot_products_slug (slug)
);

INSERT INTO bot_products
  (slug, name, description, monthly_price, currency, platform_compatibility, setup_information, listing_status)
VALUES
  ('ema-scalper', 'EMA SCALPER', 'Product strategy and operating details are being prepared.', 100.00, 'USD', 'To be confirmed', 'Setup and delivery details are being prepared.', 'published'),
  ('gradle-ai', 'GRADLE AI', 'Product strategy and operating details are being prepared.', 100.00, 'USD', 'To be confirmed', 'Setup and delivery details are being prepared.', 'published')
ON DUPLICATE KEY UPDATE slug = VALUES(slug);
