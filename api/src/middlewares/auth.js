const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

const BCRYPT_SALT_ROUNDS = 12;

function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

function validatePasswordStrength(password) {
  if (!password || typeof password !== 'string') return { valid: false, message: 'A senha é obrigatória.' };
  if (password.length < 8) return { valid: false, message: 'A senha deve conter no mínimo 8 caracteres.' };
  if (!/[a-z]/.test(password)) return { valid: false, message: 'A senha deve conter pelo menos uma letra minúscula.' };
  if (!/[A-Z]/.test(password)) return { valid: false, message: 'A senha deve conter pelo menos uma letra maiúscula.' };
  if (!/[0-9]/.test(password)) return { valid: false, message: 'A senha deve conter pelo menos um número.' };
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos um caractere especial.' };
  }
  return { valid: true };
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function setSessionCookie(res, token, rememberMe = false) {
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  res.cookie(env.cookie.name, token, {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    domain: env.cookie.domain,
    path: '/',
    maxAge,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(env.cookie.name, {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    domain: env.cookie.domain,
    path: '/',
  });
}

function rateLimiter({ maxAttempts = 10, windowMs = 15 * 60 * 1000, maxBuckets = 10000, keyGenerator = null } = {}) {
  const buckets = new Map();

  const prune = (now) => {
    for (const [k, b] of buckets.entries()) {
      if (b.expiresAt <= now) buckets.delete(k);
    }
  };

  const timer = setInterval(() => prune(Date.now()), Math.min(windowMs, 5 * 60 * 1000));
  if (typeof timer.unref === 'function') timer.unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = keyGenerator
      ? String(keyGenerator(req))
      : (req.ip || req.socket?.remoteAddress || 'anon');

    const bucket = buckets.get(key);
    if (!bucket || bucket.expiresAt <= now) {
      if (buckets.size >= maxBuckets) {
        prune(now);
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) buckets.delete(oldestKey);
        }
      }
      buckets.set(key, { count: 1, expiresAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxAttempts) {
      return res.status(429).json({ error: 'Muitas tentativas. Tente novamente em alguns minutos.' });
    }
    return next();
  };
}

function createAuthMiddleware(pool) {
  return async function authenticate(req, res, next) {
    try {
      const token = req.cookies?.[env.cookie.name];
      if (!token) return res.status(401).json({ error: 'Não autenticado.' });

      const tokenHash = hashToken(token);
      const result = await pool.query(
        `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
                u.id, u.full_name, u.email, u.role, u.position, u.is_active
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.is_active = true
         LIMIT 1`,
        [tokenHash]
      );
      if (!result.rows.length) {
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Sessão expirada.' });
      }

      const row = result.rows[0];
      const clients = await pool.query('SELECT client_id FROM user_clients WHERE user_id = $1', [row.id]);
      req.user = {
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        role: row.role,
        position: row.position,
        clients: clients.rows.map((r) => r.client_id),
      };
      req.session = { id: row.session_id, csrfToken: row.csrf_token };
      req.sessionToken = token;
      return next();
    } catch (err) {
      console.error('[AUTH] Falha ao validar sessão:', err.message);
      return res.status(500).json({ error: 'Erro ao validar autenticação.' });
    }
  };
}

function verifyCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const provided = req.get('x-csrf-token');
  if (!req.session?.csrfToken || !timingSafeStringEqual(provided, req.session.csrfToken)) {
    return res.status(403).json({ error: 'Token CSRF inválido.', code: 'CSRF_INVALID' });
  }
  return next();
}

module.exports = {
  hashPassword,
  comparePassword,
  validatePasswordStrength,
  generateToken,
  hashToken,
  timingSafeStringEqual,
  setSessionCookie,
  clearSessionCookie,
  rateLimiter,
  createAuthMiddleware,
  verifyCsrf,
};
