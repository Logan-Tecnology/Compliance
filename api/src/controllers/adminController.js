const crypto = require('crypto');
const pool = require('../config/database');
const { hashPassword, validatePasswordStrength } = require('../middlewares/auth');
const { sanitizeString } = require('../middlewares/validate');

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'cliente';
}

async function listClients(req, res) {
  try {
    const result = await pool.query('SELECT id, nome, cnpj, created_at FROM clients ORDER BY nome ASC');
    return res.json({ success: true, clients: result.rows });
  } catch (err) {
    console.error('[ADMIN:clients:list]', err);
    return res.status(500).json({ error: 'Erro ao listar clientes.' });
  }
}

async function createClient(req, res) {
  const nome = sanitizeString(req.body?.nome);
  const cnpj = sanitizeString(req.body?.cnpj) || null;
  if (!nome) return res.status(400).json({ error: 'Informe o nome da empresa/cliente.' });

  try {
    const id = sanitizeString(req.body?.id) || `${slugify(nome)}-${crypto.randomBytes(4).toString('hex')}`;
    const result = await pool.query(
      `INSERT INTO clients (id, nome, cnpj)
       VALUES ($1, $2, $3)
       RETURNING id, nome, cnpj, created_at`,
      [id, nome, cnpj]
    );
    await pool.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.user.id, id]
    );
    return res.status(201).json({ success: true, client: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Já existe um cliente com este identificador.' });
    console.error('[ADMIN:clients:create]', err);
    return res.status(500).json({ error: 'Erro ao criar cliente.' });
  }
}

async function listUsers(req, res) {
  try {
    const clientId = sanitizeString(req.query.client_id);
    const params = [];
    let where = '';
    if (clientId) {
      params.push(clientId);
      where = 'WHERE uc.client_id = $1';
    }
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.position, u.is_active, u.created_at,
              COALESCE(json_agg(uc.client_id) FILTER (WHERE uc.client_id IS NOT NULL), '[]') AS clients
       FROM users u
       LEFT JOIN user_clients uc ON uc.user_id = u.id
       ${where}
       GROUP BY u.id
       ORDER BY u.full_name ASC`,
      params
    );
    return res.json({ success: true, users: result.rows });
  } catch (err) {
    console.error('[ADMIN:users:list]', err);
    return res.status(500).json({ error: 'Erro ao listar usuários.' });
  }
}

async function createUser(req, res) {
  const fullName = sanitizeString(req.body?.full_name);
  const email = sanitizeString(req.body?.email).toLowerCase();
  const password = String(req.body?.password || '');
  const role = ['ADMIN', 'GESTOR', 'AUDITOR', 'USER'].includes(String(req.body?.role || '').toUpperCase())
    ? String(req.body.role).toUpperCase()
    : 'USER';
  const clientId = sanitizeString(req.body?.client_id);
  const position = sanitizeString(req.body?.position) || null;

  if (!fullName || !email || !password) return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
  const strength = validatePasswordStrength(password);
  if (!strength.valid) return res.status(400).json({ error: strength.message });

  try {
    if (clientId) {
      const client = await pool.query('SELECT id FROM clients WHERE id = $1', [clientId]);
      if (!client.rows.length) return res.status(400).json({ error: 'Cliente inválido.' });
    }
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, position)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, position, created_at`,
      [fullName, email, await hashPassword(password), role, position]
    );
    if (clientId) {
      await pool.query(
        'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [result.rows[0].id, clientId]
      );
    }
    return res.status(201).json({ success: true, user: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
    console.error('[ADMIN:users:create]', err);
    return res.status(500).json({ error: 'Erro ao criar usuário.' });
  }
}

async function linkUserToClient(req, res) {
  const { userId, clientId } = req.params;
  try {
    await pool.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, clientId]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error('[ADMIN:users:link]', err);
    return res.status(500).json({ error: 'Erro ao vincular usuário ao cliente.' });
  }
}

module.exports = {
  listClients,
  createClient,
  listUsers,
  createUser,
  linkUserToClient,
};
