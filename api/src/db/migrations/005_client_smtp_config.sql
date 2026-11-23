CREATE TABLE IF NOT EXISTS client_smtp_config (
  client_id VARCHAR(128) PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  host VARCHAR(255),
  port INTEGER NOT NULL DEFAULT 587,
  security VARCHAR(64) NOT NULL DEFAULT 'STARTTLS (porta 587)',
  smtp_user VARCHAR(255),
  encrypted_password TEXT,
  iv VARCHAR(64),
  auth_tag VARCHAR(64),
  from_address VARCHAR(255),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
