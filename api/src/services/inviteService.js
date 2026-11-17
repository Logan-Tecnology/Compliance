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
 * Retorna { status: 'sent', user } ou { status: 'exists', user }.
 */
async function inviteUser({ clientId, email, fullName, roleLabel, inviterName }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isValidEmail(normalizedEmail)) throw httpError('Informe um e-mail válido.', 400);

  const clientRes = await pool.query('SELECT id, nome FROM clients WHERE id = $1', [clientId]);
  if (!clientRes.rows.length) throw httpError('Cliente não encontrado.', 404);
  const companyName = clientRes.rows[0].nome;

  const existing = await pool.query(
    'SELECT id, full_name, email, role FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [normalizedEmail]
  );
  if (existing.rows.length) return { status: 'exists', user: existing.rows[0] };

  const name = String(fullName || '').trim() || normalizedEmail.split('@')[0];
  const role = mapRole(roleLabel);
  const randomPassword = `${crypto.randomBytes(24).toString('hex')}Aa1!`;

  const userRes = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id, full_name, email, role`,
    [name, normalizedEmail, await hashPassword(randomPassword), role]
  );
  const user = userRes.rows[0];

  await pool.query(
    'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [user.id, clientId]
  );

  const token = generateToken();
  const tokenRes = await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + interval '7 days')
     RETURNING id`,
    [user.id, hashToken(token)]
  );

  const inviteUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await emailService.sendInviteEmail(normalizedEmail, inviteUrl, {
      companyName,
      role: roleLabel,
      inviterName: inviterName || 'Administrador',
    });
  } catch (mailErr) {
    await pool.query('DELETE FROM password_reset_tokens WHERE id = $1', [tokenRes.rows[0].id]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]).catch(() => {});
    throw httpError('Não foi possível enviar o e-mail do convite. Verifique a configuração de e-mail.', 502);
  }

  return { status: 'sent', user };
}

/**
 * Rede de segurança para clientes antigos em cache: convites gravados no estado
 * com status "convite" disparam o envio do e-mail no próximo salvamento.
 */
async function processPendingInvites(clientId, data, inviterName) {
  const pending = Array.isArray(data?.users)
    ? data.users.filter((u) => u && u.status === 'convite' && isValidEmail(u.email))
    : [];
  for (const invite of pending) {
    try {
      const result = await inviteUser({
        clientId,
        email: invite.email,
        fullName: invite.name,
        roleLabel: invite.role,
        inviterName,
      });
      if (result.status === 'sent') {
        console.log(`[INVITE:state] convite enviado para ${invite.email}`);
      }
    } catch (err) {
      console.error(`[INVITE:state] falha para ${invite.email}:`, err.message);
    }
  }
}

module.exports = { inviteUser, processPendingInvites, isValidEmail, mapRole };
