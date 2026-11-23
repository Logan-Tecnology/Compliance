const pool = require('../config/database');
const env = require('../config/env');
const emailService = require('../services/emailService');
const auditService = require('../services/auditService');
const {
  isValidUuid,
  hashPassword,
  comparePassword,
  validatePasswordStrength,
  generateToken,
  hashToken,
  setSessionCookie,
  clearSessionCookie,
  createLoginFailureGuard,
} = require('../middlewares/auth');

const DUMMY_PASSWORD_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7H5j.0uI8pA7e7v6j.0uI8pA7e7v6jK';
const MAX_CONCURRENT_SESSIONS = 10;
const loginGuard = createLoginFailureGuard({ maxFailures: 5, windowMs: 15 * 60 * 1000 });

function extractClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim().slice(0, 64);
  return String(req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
}

function serializeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    position: user.position || '',
    clients: user.clients || [],
  };
}

async function login(req, res) {
  const { email, password, rememberMe } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const clientIp = extractClientIp(req);
  const lockStatus = loginGuard.isBlocked(normalizedEmail, clientIp);
  if (lockStatus.blocked) {
    await auditService.recordAudit({
      req,
      user: { email: normalizedEmail },
      module: 'autenticacao',
      action: 'login_locked',
      status: 'denied',
      metadata: { retryAfterSeconds: lockStatus.retryAfterSeconds },
    });
    return res.status(429).json({
      error: 'Muitas tentativas incorretas para esta conta. Aguarde alguns minutos e tente novamente.',
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, position, is_active
       FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [normalizedEmail]
    );
    const user = result.rows[0];
    if (!user || !user.is_active) {
      await comparePassword(String(password), DUMMY_PASSWORD_HASH).catch(() => {});
      loginGuard.recordFailure(normalizedEmail, clientIp);
      await auditService.recordAudit({
        req,
        user: user ? { id: user.id, full_name: user.full_name, email: user.email, role: user.role } : { email: normalizedEmail },
        module: 'autenticacao',
        action: 'login_failed',
        status: 'failed',
        metadata: { reason: user ? 'inactive_user' : 'invalid_credentials' },
      });
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }
    const valid = await comparePassword(String(password), user.password_hash);
    if (!valid) {
      loginGuard.recordFailure(normalizedEmail, clientIp);
      await auditService.recordAudit({
        req,
        user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role },
        module: 'autenticacao',
        action: 'login_failed',
        status: 'failed',
        metadata: { reason: 'wrong_password' },
      });
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    loginGuard.clearFailures(normalizedEmail, clientIp);

    const token = generateToken();
    const csrfToken = generateToken();
    const keepSignedIn = Boolean(rememberMe);
    const maxAgeDays = keepSignedIn ? 30 : 1;
    // Idle timeout: 12 horas em sessão normal; 7 dias sem atividade em "Manter conectado"
    const idleTimeoutMinutes = keepSignedIn ? 7 * 24 * 60 : 12 * 60;
    const userAgent = String(req.get('user-agent') || '').slice(0, 512) || null;

    await pool.query(
      `INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at, ip_address, user_agent, last_seen_at, idle_timeout_minutes)
       VALUES ($1, $2, $3, NOW() + ($4 || ' days')::interval, $5, $6, NOW(), $7)`,
      [user.id, hashToken(token), csrfToken, maxAgeDays, clientIp, userAgent, idleTimeoutMinutes]
    );

    // Mantém no máximo MAX_CONCURRENT_SESSIONS sessões ativas por usuário (remove as mais antigas)
    await pool.query(
      `DELETE FROM sessions
       WHERE id IN (
         SELECT id FROM sessions
         WHERE user_id = $1
         ORDER BY last_seen_at DESC, created_at DESC
         OFFSET $2
       )`,
      [user.id, MAX_CONCURRENT_SESSIONS]
    ).catch(() => {});

    setSessionCookie(res, token, keepSignedIn);
    const clients = await pool.query('SELECT client_id FROM user_clients WHERE user_id = $1', [user.id]);
    await auditService.recordAudit({
      req,
      clientId: clients.rows[0]?.client_id || null,
      user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role },
      module: 'autenticacao',
      action: 'login_success',
      metadata: { rememberMe: keepSignedIn },
    });
    return res.json({
      message: 'Login realizado com sucesso.',
      user: serializeUser({ ...user, clients: clients.rows.map((r) => r.client_id) }),
      csrfToken,
    });
  } catch (err) {
    console.error('[AUTH:login]', err);
    return res.status(500).json({ error: 'Erro ao realizar login.' });
  }
}

async function me(req, res) {
  return res.json({
    user: serializeUser(req.user),
    csrfToken: req.session.csrfToken,
  });
}

async function listSessions(req, res) {
  try {
    const result = await pool.query(
      `SELECT id, ip_address, user_agent, created_at, last_seen_at, expires_at
       FROM sessions
       WHERE user_id = $1
         AND expires_at > NOW()
         AND last_seen_at > NOW() - (idle_timeout_minutes || ' minutes')::interval
       ORDER BY last_seen_at DESC`,
      [req.user.id]
    );
    return res.json({
      success: true,
      sessions: result.rows.map((row) => ({
        ...row,
        current: row.id === req.session.id,
      })),
    });
  } catch (err) {
    console.error('[AUTH:listSessions]', err);
    return res.status(500).json({ error: 'Erro ao listar sessões ativas.' });
  }
}

async function revokeSession(req, res) {
  const { sessionId } = req.params;
  if (!isValidUuid(sessionId)) return res.status(400).json({ error: 'Identificador de sessão inválido.' });
  try {
    const del = await pool.query(
      'DELETE FROM sessions WHERE id = $1 AND user_id = $2',
      [sessionId, req.user.id]
    );
    if (!del.rowCount) return res.status(404).json({ error: 'Sessão não encontrada.' });
    if (sessionId === req.session.id) clearSessionCookie(res);
    await auditService.recordAudit({
      req,
      clientId: req.user?.clients?.[0] || null,
      module: 'autenticacao',
      action: 'session_revoked',
      resourceType: 'session',
      resourceId: sessionId,
    });
    return res.json({ success: true, message: 'Sessão encerrada.' });
  } catch (err) {
    console.error('[AUTH:revokeSession]', err);
    return res.status(500).json({ error: 'Erro ao encerrar sessão.' });
  }
}

async function logout(req, res) {
  try {
    if (req.session?.id) await pool.query('DELETE FROM sessions WHERE id = $1', [req.session.id]);
    await auditService.recordAudit({
      req,
      clientId: req.user?.clients?.[0] || null,
      module: 'autenticacao',
      action: 'logout',
    });
    clearSessionCookie(res);
    return res.json({ message: 'Sessão encerrada.' });
  } catch (err) {
    console.error('[AUTH:logout]', err);
    clearSessionCookie(res);
    return res.json({ message: 'Sessão encerrada.' });
  }
}

async function changePassword(req, res) {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (newPassword !== confirmPassword) return res.status(400).json({ error: 'As senhas não conferem.' });
  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) return res.status(400).json({ error: strength.message });

  try {
    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Usuário não encontrado.' });
    const valid = await comparePassword(currentPassword || '', result.rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Senha atual incorreta.' });

    const newHash = await hashPassword(newPassword);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, req.user.id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [req.user.id, req.session.id]);
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
    await auditService.recordAudit({
      req,
      clientId: req.user?.clients?.[0] || null,
      module: 'autenticacao',
      action: 'password_changed',
    });
    return res.json({ message: 'Senha alterada com sucesso.' });
  } catch (err) {
    console.error('[AUTH:changePassword]', err);
    return res.status(500).json({ error: 'Erro ao alterar senha.' });
  }
}

async function forgotPassword(req, res) {
  const { email } = req.body || {};
  const generic = { message: 'Se o e-mail estiver cadastrado, você receberá um link de redefinição.' };
  if (!email) return res.json(generic);

  try {
    const result = await pool.query('SELECT id, full_name, email FROM users WHERE LOWER(email) = LOWER($1) AND is_active = true', [String(email).trim()]);
    if (!result.rows.length) return res.json(generic);

    const user = result.rows[0];
    const token = generateToken();
    // Invalida links anteriores não utilizados antes de emitir um novo
    await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [user.id]);
    await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + interval '30 minutes')`,
      [user.id, hashToken(token)]
    );
    const resetUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await emailService.sendPasswordResetEmail(user.email, resetUrl, user.full_name).catch((err) => {
      console.warn('[AUTH:forgotPassword:email]', err.message);
    });
    await auditService.recordAudit({
      req,
      user: { id: user.id, full_name: user.full_name, email: user.email },
      module: 'autenticacao',
      action: 'password_reset_requested',
    });
    return res.json(generic);
  } catch (err) {
    console.error('[AUTH:forgotPassword]', err);
    return res.json(generic);
  }
}

async function resetPassword(req, res) {
  const { token, newPassword, confirmPassword } = req.body || {};
  if (!token) return res.status(400).json({ error: 'Token inválido.' });
  if (newPassword !== confirmPassword) return res.status(400).json({ error: 'As senhas não conferem.' });
  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) return res.status(400).json({ error: strength.message });

  const newHash = await hashPassword(newPassword);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const claimed = await client.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING id, user_id`,
      [hashToken(token)]
    );
    if (!claimed.rows.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Link inválido ou expirado.' });
    }

    const row = claimed.rows[0];
    await client.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, row.user_id]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [row.user_id]);
    await client.query('COMMIT');
    await auditService.recordAudit({
      req,
      user: { id: row.user_id },
      module: 'autenticacao',
      action: 'password_reset_completed',
      resourceType: 'user',
      resourceId: row.user_id,
    });
    return res.json({ message: 'Senha redefinida com sucesso.' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[AUTH:resetPassword]', err);
    return res.status(500).json({ error: 'Erro ao redefinir senha.' });
  } finally {
    client.release();
  }
}

module.exports = {
  login,
  me,
  listSessions,
  revokeSession,
  logout,
  changePassword,
  forgotPassword,
  resetPassword,
};
