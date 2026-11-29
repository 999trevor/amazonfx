ALTER TABLE bot_products
  ADD COLUMN test_type ENUM('not_provided', 'backtest', 'demo_forward_test', 'live_verified')
    NOT NULL DEFAULT 'not_provided' AFTER specifications,
  ADD COLUMN test_period VARCHAR(120) NOT NULL DEFAULT 'Not provided' AFTER test_type,
  ADD COLUMN test_methodology TEXT NULL AFTER test_period,
  ADD COLUMN test_data_source VARCHAR(255) NOT NULL DEFAULT 'Not provided' AFTER test_methodology,
  ADD COLUMN cost_assumptions VARCHAR(500) NOT NULL DEFAULT 'Not provided' AFTER test_data_source,
  ADD COLUMN risk_disclosure TEXT NULL AFTER cost_assumptions,
  ADD COLUMN performance_report_url VARCHAR(1000) NULL AFTER risk_disclosure;
