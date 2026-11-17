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
];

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

async function initDb() {
  const client = await pool.connect();
  try {
    for (const file of MIGRATIONS) {
      const fullPath = path.join(__dirname, 'migrations', file);
      if (!fs.existsSync(fullPath)) continue;
      await client.query(fs.readFileSync(fullPath, 'utf8'));
      console.log(`[DB] Migração ${file} executada.`);
    }
    await seedInitialAdmin(client);
    console.log(`[DB] ${env.appName} conectado e pronto.`);
  } finally {
    client.release();
  }
}

module.exports = { initDb };
