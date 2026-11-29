CREATE UNIQUE INDEX uq_payments_provider_reference
  ON payments (provider, provider_reference);

CREATE INDEX idx_payments_provider_transaction
  ON payments (provider, provider_transaction_id);
