ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS course_price_amount DECIMAL(10, 2) NULL AFTER currency,
  ADD COLUMN IF NOT EXISTS course_price_currency VARCHAR(3) NULL AFTER course_price_amount,
  ADD COLUMN IF NOT EXISTS exchange_rate DECIMAL(18, 8) NULL AFTER course_price_currency,
  ADD COLUMN IF NOT EXISTS exchange_rate_date DATE NULL AFTER exchange_rate;
