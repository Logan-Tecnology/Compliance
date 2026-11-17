CREATE TABLE IF NOT EXISTS compliance_client_state (
  client_id VARCHAR(128) PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_client_state_updated_at ON compliance_client_state (updated_at);
