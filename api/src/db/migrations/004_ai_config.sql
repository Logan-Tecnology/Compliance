CREATE TABLE IF NOT EXISTS ai_config (
  id VARCHAR(64) PRIMARY KEY,
  provider VARCHAR(64) NOT NULL,
  model VARCHAR(128) NOT NULL,
  encrypted_api_key TEXT,
  iv VARCHAR(64),
  auth_tag VARCHAR(64),
  endpoint TEXT,
  temperature NUMERIC(3,2) DEFAULT 0.7,
  max_tokens INTEGER DEFAULT 4096,
  custom_settings JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
