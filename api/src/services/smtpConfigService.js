const pool = require('../config/database');
const cryptoService = require('./cryptoService');
const { assertSafeExternalHost } = require('./urlSafetyService');

const DEFAULT_PUBLIC_SMTP = {
  enabled: false,
  host: '',
  port: '587',
  security: 'STARTTLS (porta 587)',
  user: '',
  from: '',
  hasPassword: false,
};

function sanitizePort(portValue) {
  const num = parseInt(String(portValue || '587'), 10);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return 587;
  return num;
}

function serializePublicRow(row) {
  if (!row) return { ...DEFAULT_PUBLIC_SMTP };
  return {
    enabled: Boolean(row.enabled),
    host: row.host || '',
    port: String(row.port || 587),
    security: row.security || 'STARTTLS (porta 587)',
    user: row.smtp_user || '',
    from: row.from_address || '',
    hasPassword: Boolean(row.encrypted_password),
  };
}

async function getClientSmtpPublic(clientId) {
  const result = await pool.query(
    `SELECT enabled, host, port, security, smtp_user, encrypted_password, from_address
     FROM client_smtp_config
     WHERE client_id = $1
     LIMIT 1`,
    [clientId]
  );
  return serializePublicRow(result.rows[0]);
}

async function getClientSmtpSecret(clientId) {
  const result = await pool.query(
    `SELECT enabled, host, port, security, smtp_user, encrypted_password, iv, auth_tag, from_address
     FROM client_smtp_config
     WHERE client_id = $1
     LIMIT 1`,
    [clientId]
  );
  const row = result.rows[0];
  if (!row) return null;
  let password = '';
  if (row.encrypted_password && row.iv && row.auth_tag) {
    password = cryptoService.decryptText(row.encrypted_password, row.iv, row.auth_tag) || '';
  }
  return {
    enabled: Boolean(row.enabled),
    host: row.host || '',
    port: String(row.port || 587),
    security: row.security || 'STARTTLS (porta 587)',
    user: row.smtp_user || '',
    password,
    from: row.from_address || '',
    hasPassword: Boolean(row.encrypted_password),
  };
}

async function saveClientSmtp(clientId, config = {}, { skipHostValidation = false } = {}) {
  const enabled = Boolean(config.enabled);
  const host = String(config.host || '').trim();
  const port = sanitizePort(config.port);
  const security = String(config.security || (port === 465 ? 'SSL/TLS (porta 465)' : 'STARTTLS (porta 587)')).slice(0, 64);
  const user = String(config.user || '').trim();
  const from = String(config.from || '').trim();
  const rawPassword = typeof config.password === 'string' ? config.password : '';

  if (enabled) {
    if (!host || !user || !from) {
      const err = new Error('Preencha host, usuário e remetente para ativar o SMTP próprio.');
      err.status = 400;
      throw err;
    }
    if (!skipHostValidation) {
      await assertSafeExternalHost(host, 'Host SMTP');
    }
  } else if (host && !skipHostValidation) {
    await assertSafeExternalHost(host, 'Host SMTP');
  }

  const existingRes = await pool.query(
    'SELECT encrypted_password, iv, auth_tag FROM client_smtp_config WHERE client_id = $1 LIMIT 1',
    [clientId]
  );
  const existing = existingRes.rows[0];

  let encryptedPassword = existing?.encrypted_password || null;
  let iv = existing?.iv || null;
  let authTag = existing?.auth_tag || null;

  if (rawPassword) {
    const enc = cryptoService.encryptText(rawPassword);
    encryptedPassword = enc.encrypted;
    iv = enc.iv;
    authTag = enc.authTag;
  }

  const saved = await pool.query(
    `INSERT INTO client_smtp_config
       (client_id, enabled, host, port, security, smtp_user, encrypted_password, iv, auth_tag, from_address, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
     ON CONFLICT (client_id) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       host = EXCLUDED.host,
       port = EXCLUDED.port,
       security = EXCLUDED.security,
       smtp_user = EXCLUDED.smtp_user,
       encrypted_password = EXCLUDED.encrypted_password,
       iv = EXCLUDED.iv,
       auth_tag = EXCLUDED.auth_tag,
       from_address = EXCLUDED.from_address,
       updated_at = NOW()
     RETURNING enabled, host, port, security, smtp_user, encrypted_password, from_address`,
    [clientId, enabled, host || null, port, security, user || null, encryptedPassword, iv, authTag, from || null]
  );

  return serializePublicRow(saved.rows[0]);
}

async function migrateLegacySmtpIfNeeded(clientId, smtpData) {
  if (!smtpData || typeof smtpData !== 'object') return false;
  const hasLegacyPassword = typeof smtpData.password === 'string' && smtpData.password.trim().length > 0;
  if (!hasLegacyPassword) return false;

  try {
    await saveClientSmtp(clientId, smtpData, { skipHostValidation: true });
  } catch (err) {
    console.warn(`[SMTP:migrate] Falha ao migrar SMTP legado do cliente ${clientId}:`, err.message);
  }
  return true;
}

module.exports = {
  DEFAULT_PUBLIC_SMTP,
  getClientSmtpPublic,
  getClientSmtpSecret,
  saveClientSmtp,
  migrateLegacySmtpIfNeeded,
};
