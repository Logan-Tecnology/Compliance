const crypto = require('crypto');
const pool = require('../config/database');
const env = require('../config/env');
const emailService = require('./emailService');
const { hashPassword, generateToken, hashToken } = require('../middlewares/auth');

const ROLE_MAP = {
  Administrador: 'ADMIN',
  Gestor: 'GESTOR',
  Auditor: 'AUDITOR',
  'Usuário': 'USER',
  Usuario: 'USER',
  ADMIN: 'ADMIN',
  GESTOR: 'GESTOR',
  AUDITOR: 'AUDITOR',
  USER: 'USER',
};

function isValidEmail(email) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || ''));
}

function mapRole(roleLabel) {
  return ROLE_MAP[String(roleLabel || 'Usuário')] || 'USER';
}

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Cria o usuário, vincula ao cliente e envia o e-mail com o link de definição de senha.
 * Enforce estrito de privilégios: apenas ADMIN pode criar outro ADMIN; apenas ADMIN/GESTOR podem convidar.
 */
async function inviteUser({ clientId, email, fullName, roleLabel, inviterName, inviterRole }) {
  const normalizedInviterRole = String(inviterRole || '').trim().toUpperCase();
  if (!['ADMIN', 'GESTOR'].includes(normalizedInviterRole)) {
    throw httpError('Apenas administradores e gestores podem convidar novos usuários.', 403);
  }

  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isValidEmail(normalizedEmail)) throw httpError('Informe um e-mail válido.', 400);

  const role = mapRole(roleLabel);
  if (role === 'ADMIN' && normalizedInviterRole !== 'ADMIN') {
    throw httpError('Apenas administradores podem convidar usuários com papel Administrador.', 403);
  }

  const clientRes = await pool.query('SELECT id, nome FROM clients WHERE id = $1', [clientId]);
  if (!clientRes.rows.length) throw httpError('Cliente não encontrado.', 404);
  const companyName = clientRes.rows[0].nome;

  const existing = await pool.query(
    'SELECT id, full_name, email, role FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [normalizedEmail]
  );
  if (existing.rows.length) return { status: 'exists', user: existing.rows[0] };

  const name = String(fullName || '').trim() || normalizedEmail.split('@')[0];
  const randomPassword = `${crypto.randomBytes(24).toString('hex')}Aa1!`;
  const passwordHash = await hashPassword(randomPassword);
  const token = generateToken();
  const tokenHash = hashToken(token);

  const dbClient = await pool.connect();
  let user;
  let tokenId;
  try {
    await dbClient.query('BEGIN');
    const userRes = await dbClient.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, full_name, email, role`,
      [name, normalizedEmail, passwordHash, role]
    );
    user = userRes.rows[0];

    await dbClient.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [user.id, clientId]
    );

    const tokenRes = await dbClient.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + interval '7 days')
       RETURNING id`,
      [user.id, tokenHash]
    );
    tokenId = tokenRes.rows[0].id;
    await dbClient.query('COMMIT');
  } catch (txErr) {
    await dbClient.query('ROLLBACK').catch(() => {});
    if (txErr.code === '23505') return { status: 'exists', user: { email: normalizedEmail } };
    throw txErr;
  } finally {
    dbClient.release();
  }

  const inviteUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await emailService.sendInviteEmail(normalizedEmail, inviteUrl, {
      companyName,
      role: roleLabel,
      inviterName: inviterName || 'Administrador',
    });
  } catch {
    await pool.query('DELETE FROM password_reset_tokens WHERE id = $1', [tokenId]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]).catch(() => {});
    throw httpError('Não foi possível enviar o e-mail do convite. Verifique a configuração de e-mail.', 502);
  }

  return { status: 'sent', user };
}

module.exports = { inviteUser, isValidEmail, mapRole };
