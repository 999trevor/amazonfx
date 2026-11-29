CREATE TABLE IF NOT EXISTS trade_signals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  symbol VARCHAR(31) NOT NULL,
  direction ENUM('BUY', 'SELL') NOT NULL,
  entry_price DECIMAL(20, 8) NOT NULL,
  stop_loss DECIMAL(20, 8) NOT NULL,
  take_profit DECIMAL(20, 8) NOT NULL,
  timeframe ENUM('1m', '5m', '15m', '1h', '4h', '1d') NOT NULL,
  analysis TEXT NOT NULL,
  status ENUM('active', 'tp_hit', 'sl_hit', 'closed', 'cancelled') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_trade_signals_created_at (created_at),
  KEY idx_trade_signals_status_created_at (status, created_at),
  CONSTRAINT fk_trade_signals_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
