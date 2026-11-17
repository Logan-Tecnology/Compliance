# Migração do Gestor para o Compliance

## Pré-requisitos

- Banco do Gestor acessível (`OLD_DATABASE_URL`).
- Banco do Compliance criado (`NEW_DATABASE_URL`).
- `.env` do Compliance configurado (storage, IA, SMTP).
- Backup do banco do Gestor antes da migração.

## Execução

```bash
cd api
OLD_DATABASE_URL=postgresql://usuario:senha@host:5432/gestor \
NEW_DATABASE_URL=postgresql://usuario:senha@host:5432/compliance \
npm run migrate:from-gestor
```

O script:

1. Executa as migrations do Compliance.
2. Copia `clients` preservando IDs.
3. Copia `contracts` preservando IDs e ajusta a sequence.
4. Copia `users` com `password_hash` (bcrypt), papel mapeado e status.
5. Cria vínculos em `user_clients` a partir de `client_id`/`allowed_clients`.
6. Copia `compliance_client_state` (JSONB).
7. Copia `ai_config` (chave criptografada + IV/tag).

## Validação

```sql
SELECT count(*) FROM clients;
SELECT count(*) FROM users;
SELECT count(*) FROM user_clients;
SELECT client_id, updated_at FROM compliance_client_state ORDER BY updated_at DESC;
SELECT provider, model, updated_at FROM ai_config;
```

## Observações

- As senhas atuais continuam válidas (hash bcrypt copiado).
- Sessões não são migradas; os usuários fazem login novamente no subdomínio.
- Usuários `PERFIL_*` do Gestor são mapeados para `USER`, exceto ADMIN/GESTOR/AUDITOR.
- Novos clientes/contratos criados no Gestor após o cutover não aparecem automaticamente no Compliance; avalie uma sincronização periódica ou cadastro próprio.
