-- 007_scale_sessions_and_revisions.sql
-- Escala para 100+ usuários simultâneos:
-- 1) Metadados e idle timeout em sessions
-- 2) Histórico normalizado de revisões documentais (document_revisions) fora do JSONB
-- 3) Comprovantes de leitura / termo de ciência (document_read_receipts) append-only

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS ip_address VARCHAR(64);

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS idle_timeout_minutes INTEGER NOT NULL DEFAULT 720;

CREATE INDEX IF NOT EXISTS idx_sessions_user_last_seen ON sessions (user_id, last_seen_at DESC);

-- Revisões documentais normalizadas (evita inchar o JSONB com snapshots de conteúdo)
CREATE TABLE IF NOT EXISTS document_revisions (
  id BIGSERIAL PRIMARY KEY,
  client_id VARCHAR(128) NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  document_id VARCHAR(128) NOT NULL,
  document_code VARCHAR(64),
  version INTEGER NOT NULL,
  status VARCHAR(64) NOT NULL,
  title TEXT NOT NULL,
  content_snapshot TEXT,
  content_sha256 VARCHAR(64),
  acted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  acted_by_name VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_document_revisions_client_doc
  ON document_revisions (client_id, document_id, created_at DESC);

-- Comprovantes imutáveis de ciência/leitura documental (ISO 7.5)
CREATE TABLE IF NOT EXISTS document_read_receipts (
  id BIGSERIAL PRIMARY KEY,
  client_id VARCHAR(128) NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  document_id VARCHAR(128) NOT NULL,
  document_version INTEGER NOT NULL DEFAULT 1,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_address VARCHAR(64),
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (client_id, document_id, document_version, user_id)
);

CREATE INDEX IF NOT EXISTS idx_doc_read_receipts_client_doc
  ON document_read_receipts (client_id, document_id);
