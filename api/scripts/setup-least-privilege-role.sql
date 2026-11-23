-- setup-least-privilege-role.sql
-- Cria usuário PostgreSQL de menor privilégio (sem Superuser, sem CreateDB/CreateRole/BypassRLS)
-- para uso exclusivo da aplicação compliance-api em produção.
--
-- Uso (substitua SENHA_FORTE_AQUI antes de executar como superuser):
--   docker exec -i compliance-db psql -U compliance -d compliance -v app_password="'SENHA_FORTE_AQUI'" < api/scripts/setup-least-privilege-role.sql

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'compliance_app') THEN
    CREATE ROLE compliance_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END $$;

ALTER ROLE compliance_app WITH PASSWORD :app_password;
REVOKE ALL ON DATABASE compliance FROM PUBLIC;
GRANT CONNECT ON DATABASE compliance TO compliance_app;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO compliance_app;

-- Permissões DML apenas nas tabelas operacionais (sem DDL/DROP/TRUNCATE)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  users,
  sessions,
  password_reset_tokens,
  clients,
  contracts,
  user_clients,
  compliance_client_state,
  ai_config,
  client_smtp_config
TO compliance_app;

-- audit_logs, document_revisions e document_read_receipts são estritamente APPEND-ONLY (somente SELECT e INSERT)
REVOKE ALL ON audit_logs FROM compliance_app;
GRANT SELECT, INSERT ON audit_logs TO compliance_app;
GRANT SELECT, INSERT ON document_revisions, document_read_receipts TO compliance_app;

-- schema_migrations somente leitura para a aplicação
GRANT SELECT ON schema_migrations TO compliance_app;

-- Sequences necessárias para INSERT (BIGSERIAL / SERIAL)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO compliance_app;
