# Logan Compliance

Módulo **SGI / Compliance** da Suíte Logan, separado em aplicação, banco de dados, storage e IA próprios, com Docling compartilhado com o Gestor.

- **Domínio:** https://compliance.logan.com.br
- **Frontend:** React + Vite + Tailwind, rotas na raiz (`/documents`, `/audits`, `/norms`...)
- **Backend:** Node.js + Express
- **Banco:** PostgreSQL próprio (`compliance`)
- **Storage:** bucket/prefixo exclusivo do Compliance
- **IA:** configuração própria (`ai_config`)
- **Docling:** compartilhado com o Gestor (`gestor-docling`) para leitura de PDFs
- **Autenticação:** login, usuários, sessões e senhas próprios

## Estrutura

```text
.
├── api/                 # API Express + PostgreSQL
│   ├── src/
│   │   ├── config/      # env, database
│   │   ├── db/          # migrations + initDb
│   │   ├── middlewares/ # auth, CSRF, client access
│   │   ├── services/    # compliance, storage, IA, Docling, e-mail
│   │   ├── controllers/
│   │   └── routes/
│   └── scripts/
│       └── migrate-from-gestor.js
├── app/                 # SPA React
│   └── src/
│       ├── components/compliance/
│       ├── data/compliance/
│       ├── pages/compliance/
│       ├── services/
│       └── store/
├── docling-service/     # instância dedicada opcional (por padrão usa gestor-docling)
├── docker-compose.yml
├── nginx.conf
└── .env.example
```

## Desenvolvimento

### API

```bash
cd api
npm install
cp ../.env.example ../.env
# ajuste DATABASE_URL e demais variáveis
npm run migrate
npm start
```

### Frontend

```bash
cd app
npm install
API_PROXY_TARGET=http://localhost:3100 npm run dev
```

## Deploy

1. Crie o `.env` a partir de `.env.example`.
2. Suba os containers:
   ```bash
   docker compose up -d --build
   ```
3. Verifique a saúde:
   ```bash
   curl https://compliance.logan.com.br/api/health
   ```
4. Crie o primeiro administrador no `.env` (`ADMIN_INITIAL_*`) ou migre os usuários do Gestor.

O Traefik publica `compliance.logan.com.br` com TLS automático (`mytlschallenge`). O DNS do subdomínio já aponta para o servidor.

## Migração do Gestor

O script copia clientes, contratos, usuários (com hash de senha), vínculos usuário-cliente, estado do Compliance e configuração de IA:

```bash
cd api
OLD_DATABASE_URL=postgresql://.../gestor \
NEW_DATABASE_URL=postgresql://.../compliance \
npm run migrate:from-gestor
```

Detalhes em [`docs/migracao-gestor.md`](docs/migracao-gestor.md).

## Segurança

- Sessões no PostgreSQL com cookie `HttpOnly` e CSRF.
- Senhas com bcrypt (12 rounds) e política de senha forte.
- Isolamento por cliente (`user_clients`) em todas as rotas de Compliance.
- Uploads restritos ao prefixo `compliance/<clientId>/`.
- Chaves de IA criptografadas com AES-256-GCM.
- Cabeçalhos de segurança no Nginx.

## Próximos passos

- Portal do parceiro/contador (múltiplos clientes) e convites de usuários.
- Sincronização opcional de novos clientes/contratos do Gestor.
- Métricas de uso e auditoria de acessos.
- Testes automatizados de API e E2E do frontend.
