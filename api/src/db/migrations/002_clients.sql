CREATE TABLE IF NOT EXISTS clients (
  id VARCHAR(128) PRIMARY KEY,
  nome VARCHAR(255) NOT NULL,
  cnpj VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contracts (
  id SERIAL PRIMARY KEY,
  client_id VARCHAR(128) NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  numero_contrato VARCHAR(128) NOT NULL,
  tipo_servico VARCHAR(255) NOT NULL,
  data_inicio DATE,
  status VARCHAR(64) DEFAULT 'ativo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contracts_client ON contracts (client_id);

CREATE TABLE IF NOT EXISTS user_clients (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id VARCHAR(128) NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_user_clients_client ON user_clients (client_id);
