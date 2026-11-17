/**
 * Migra os dados do módulo Compliance do banco do Gestor para o banco próprio.
 *
 * Uso:
 *   OLD_DATABASE_URL=postgresql://.../gestor \
 *   NEW_DATABASE_URL=postgresql://.../compliance \
 *   node scripts/migrate-from-gestor.js
 *
 * Também aceita DATABASE_URL como destino (NEW_DATABASE_URL tem prioridade).
 * Preserva IDs de clientes/contratos/usuários para manter referências do JSONB.
 */

const { Pool } = require('pg');

const OLD_URL = process.env.OLD_DATABASE_URL;
const NEW_URL = process.env.NEW_DATABASE_URL || process.env.DATABASE_URL;

if (!OLD_URL || !NEW_URL) {
  console.error('Defina OLD_DATABASE_URL (Gestor) e NEW_DATABASE_URL (Compliance).');
  process.exit(1);
}

process.env.DATABASE_URL = NEW_URL;

const newPool = new Pool({ connectionString: NEW_URL });
const oldPool = new Pool({ connectionString: OLD_URL });

function mapRole(role) {
  const value = String(role || '').toUpperCase();
  if (value === 'ADMIN') return 'ADMIN';
  if (value === 'GESTOR') return 'GESTOR';
  if (value === 'AUDITOR') return 'AUDITOR';
  return 'USER';
}

async function copyClients() {
  const result = await oldPool.query('SELECT id, nome, cnpj FROM clients ORDER BY id');
  for (const row of result.rows) {
    await newPool.query(
      `INSERT INTO clients (id, nome, cnpj)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, cnpj = EXCLUDED.cnpj, updated_at = NOW()`,
      [row.id, row.nome, row.cnpj || null]
    );
  }
  return result.rowCount;
}

async function copyContracts() {
  let rows = [];
  try {
    rows = (await oldPool.query('SELECT id, client_id, numero_contrato, tipo_servico, data_inicio, status FROM contracts ORDER BY id')).rows;
  } catch (err) {
    console.warn('[migrate] Contratos não migrados:', err.message);
    return 0;
  }
  for (const row of rows) {
    const exists = await newPool.query('SELECT 1 FROM clients WHERE id = $1', [row.client_id]);
    if (!exists.rows.length) continue;
    await newPool.query(
      `INSERT INTO contracts (id, client_id, numero_contrato, tipo_servico, data_inicio, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET
         numero_contrato = EXCLUDED.numero_contrato,
         tipo_servico = EXCLUDED.tipo_servico,
         data_inicio = EXCLUDED.data_inicio,
         status = EXCLUDED.status,
         updated_at = NOW()`,
      [row.id, row.client_id, row.numero_contrato, row.tipo_servico, row.data_inicio, row.status || 'ativo']
    );
  }
  if (rows.length) {
    await newPool.query(`SELECT setval('contracts_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM contracts), 1))`);
  }
  return rows.length;
}

async function copyUsers() {
  let rows = [];
  try {
    rows = (await oldPool.query(
      `SELECT id, full_name, email, password_hash, role, position, is_active, client_id, allowed_clients
       FROM users ORDER BY created_at`
    )).rows;
  } catch (err) {
    console.warn('[migrate] Usuários não migrados:', err.message);
    return 0;
  }

  for (const row of rows) {
    await newPool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, position, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role,
         position = EXCLUDED.position,
         is_active = EXCLUDED.is_active,
         updated_at = NOW()`,
      [row.id, row.full_name, String(row.email).toLowerCase(), row.password_hash, mapRole(row.role), row.position || null, row.is_active !== false]
    );
  }
  return rows.length;
}

async function copyUserClients() {
  const users = await oldPool.query('SELECT id, role, client_id, allowed_clients FROM users');
  const clients = await newPool.query('SELECT id FROM clients');
  const allClientIds = clients.rows.map((row) => row.id);
  let total = 0;

  for (const user of users.rows) {
    let allowed = [];
    if (Array.isArray(user.allowed_clients) && user.allowed_clients.length) {
      allowed = user.allowed_clients.map(String);
    } else if (user.client_id) {
      allowed = [String(user.client_id)];
    } else if (mapRole(user.role) === 'ADMIN' || mapRole(user.role) === 'GESTOR') {
      allowed = allClientIds;
    }

    for (const clientId of allowed) {
      if (!allClientIds.includes(String(clientId))) continue;
      await newPool.query(
        'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [user.id, String(clientId)]
      );
      total += 1;
    }
  }
  return total;
}

async function copyComplianceState() {
  const result = await oldPool.query('SELECT client_id, data, created_at, updated_at FROM compliance_client_state ORDER BY client_id');
  let total = 0;
  for (const row of result.rows) {
    const exists = await newPool.query('SELECT 1 FROM clients WHERE id = $1', [row.client_id]);
    if (!exists.rows.length) {
      console.warn(`[migrate] Estado ignorado (cliente ausente): ${row.client_id}`);
      continue;
    }
    await newPool.query(
      `INSERT INTO compliance_client_state (client_id, data, created_at, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (client_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [row.client_id, row.data, row.created_at, row.updated_at]
    );
    total += 1;
  }
  return total;
}

async function copyAiConfig() {
  try {
    const result = await oldPool.query(`SELECT * FROM ai_config WHERE id = 'default' LIMIT 1`);
    if (!result.rows.length) return 0;
    const row = result.rows[0];
    await newPool.query(
      `INSERT INTO ai_config (id, provider, model, encrypted_api_key, iv, auth_tag, endpoint, temperature, max_tokens, custom_settings, updated_at)
       VALUES ('default', $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (id) DO UPDATE SET
         provider = EXCLUDED.provider,
         model = EXCLUDED.model,
         encrypted_api_key = EXCLUDED.encrypted_api_key,
         iv = EXCLUDED.iv,
         auth_tag = EXCLUDED.auth_tag,
         endpoint = EXCLUDED.endpoint,
         temperature = EXCLUDED.temperature,
         max_tokens = EXCLUDED.max_tokens,
         custom_settings = EXCLUDED.custom_settings,
         updated_at = NOW()`,
      [row.provider, row.model, row.encrypted_api_key, row.iv, row.auth_tag, row.endpoint, row.temperature, row.max_tokens, JSON.stringify(row.custom_settings || {})]
    );
    return 1;
  } catch (err) {
    console.warn('[migrate] ai_config não migrada:', err.message);
    return 0;
  }
}

async function main() {
  const { initDb } = require('../src/db/initDb');
  await initDb();

  console.log('[migrate] Copiando clientes...');
  const clients = await copyClients();
  console.log('[migrate] Copiando contratos...');
  const contracts = await copyContracts();
  console.log('[migrate] Copiando usuários...');
  const users = await copyUsers();
  console.log('[migrate] Vinculando usuários a clientes...');
  const links = await copyUserClients();
  console.log('[migrate] Copiando estado do Compliance...');
  const states = await copyComplianceState();
  console.log('[migrate] Copiando configuração de IA...');
  const ai = await copyAiConfig();

  console.log('\nResumo da migração:');
  console.log({ clients, contracts, users, links, states, aiConfig: ai });
}

main()
  .catch((err) => {
    console.error('[migrate] Falha:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await oldPool.end().catch(() => {});
    await newPool.end().catch(() => {});
  });
