# Arquitetura — Logan Compliance separado

## Decisões aprovadas

| Tema | Decisão |
|---|---|
| Autenticação | Login, usuários, sessões e senhas próprios no banco do Compliance |
| Clientes/contratos | Replicados no banco do Compliance |
| Storage | Bucket/prefixo exclusivo (`compliance-logan` ou prefixo `compliance`) |
| Dados existentes | Migração do `compliance_client_state` atual |
| Rotas | Na raiz de `compliance.logan.com.br` |
| IA | Configuração própria (`ai_config`) |
| Docling | Compartilhado com o Gestor (`gestor-docling`) |

## Containers

```text
compliance-site (Nginx/SPA)  ──/api──►  compliance-api (Express)
                                             │
                                             ├── compliance-db (PostgreSQL)
                                             ├── R2/local (storage exclusivo)
                                             └── gestor-docling (PDF → Markdown, compartilhado)
                                             └── provedor de IA (config própria)
```

## Modelo de dados

- `users` — usuários locais (UUID, e-mail, hash bcrypt, papel).
- `sessions` — sessões com token hash + CSRF.
- `password_reset_tokens` — recuperação de senha.
- `clients` — empresas replicadas do Gestor (mesmos IDs).
- `contracts` — contratos replicados (mesmos IDs).
- `user_clients` — vínculo usuário ↔ cliente.
- `compliance_client_state` — estado SGI por cliente (JSONB).
- `ai_config` — credenciais de IA criptografadas.

Preservar os IDs de clientes/contratos/usuários é essencial porque o JSONB do Compliance referencia usuários (`ownerId`, `userId`, `responsavel`) e departamentos.

## Fluxo de autenticação

1. `POST /api/auth/login` valida e-mail/senha (bcrypt) e cria sessão.
2. Cookie `compliance_session` (HttpOnly) + `csrfToken` retornado ao frontend.
3. Requisições de escrita enviam `x-csrf-token`.
4. `GET /api/auth/me` reidrata a sessão.
5. `POST /api/auth/logout` remove a sessão.

## Isolamento por cliente

- O usuário só acessa clientes presentes em `user_clients`.
- Administradores acessam todos os clientes replicados.
- O frontend seleciona o cliente ativo e envia `clientId` nas rotas de Compliance.

## IA e Docling

- `POST /api/ai/generate` usa a `ai_config` local.
- `POST /api/documents/convert` envia PDFs/DOCX para o `compliance-docling`.
- O Docling compartilhado (`gestor-docling`) usa extração rápida de PDFs com camada de texto (`pypdfium2`) e OCR apenas para digitalizados, com limite de páginas e conversão serializada para evitar OOM. O diretório `docling-service/` permanece para uma instância dedicada opcional.
