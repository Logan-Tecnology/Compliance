const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const env = require('../config/env');
const { hashPassword } = require('../middlewares/auth');

const MIGRATIONS = [
  '001_auth.sql',
  '002_clients.sql',
  '003_compliance_state.sql',
  '004_ai_config.sql',
  '005_client_smtp_config.sql',
  '006_governance_and_integrity.sql',
  '007_scale_sessions_and_revisions.sql',
];

async function ensureSchemaMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function seedInitialAdmin(client) {
  const email = process.env.ADMIN_INITIAL_EMAIL;
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  if (!email || !password) return;

  const existing = await client.query('SELECT id FROM users LIMIT 1');
  if (existing.rows.length > 0) return;

  const name = process.env.ADMIN_INITIAL_NAME || 'Administrador';
  const hash = await hashPassword(password);
  await client.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')`,
    [name, String(email).toLowerCase().trim(), hash]
  );
  console.log('[DB] Administrador inicial criado:', email);
}

async function cleanupExpiredTokens() {
  try {
    const [sessionsRes, resetsRes] = await Promise.all([
      pool.query(`DELETE FROM sessions WHERE expires_at < NOW() OR last_seen_at < NOW() - (idle_timeout_minutes || ' minutes')::interval`),
      pool.query(`DELETE FROM password_reset_tokens WHERE expires_at < NOW() - interval '7 days' OR (used_at IS NOT NULL AND used_at < NOW() - interval '7 days')`),
    ]);
    if (sessionsRes.rowCount > 0 || resetsRes.rowCount > 0) {
      console.log(`[DB:cleanup] Removidos ${sessionsRes.rowCount} sessão(ões) expirada(s) e ${resetsRes.rowCount} token(s) antigo(s).`);
    }
  } catch (err) {
    console.error('[DB:cleanup] Falha ao limpar tokens expirados:', err.message);
  }
}

async function initDb() {
  const client = await pool.connect();
  try {
    // Em modo menor privilégio (compliance_app), se schema_migrations já existir e todas estiverem aplicadas, não tenta DDL.
    let applied = new Set();
    try {
      const existingApplied = await client.query('SELECT filename FROM schema_migrations');
      applied = new Set(existingApplied.rows.map((r) => r.filename));
    } catch {
      await ensureSchemaMigrationsTable(client);
    }

    const pending = MIGRATIONS.filter((file) => !applied.has(file));
    if (pending.length > 0) {
      await ensureSchemaMigrationsTable(client);
      for (const file of pending) {
        const fullPath = path.join(__dirname, 'migrations', file);
        if (!fs.existsSync(fullPath)) continue;
        const sql = fs.readFileSync(fullPath, 'utf8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query(
            'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING',
            [file]
          );
          await client.query('COMMIT');
          console.log(`[DB] Migração ${file} aplicada e registrada.`);
        } catch (migErr) {
          await client.query('ROLLBACK').catch(() => {});
          throw migErr;
        }
      }
    } else {
      console.log(`[DB] Todas as ${MIGRATIONS.length} migrações já estão aplicadas.`);
    }

    await seedInitialAdmin(client);
    console.log(`[DB] ${env.appName} conectado e pronto.`);
  } finally {
    client.release();
  }
}

module.exports = { initDb, cleanupExpiredTokens };
