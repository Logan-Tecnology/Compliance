const crypto = require('crypto');
const pool = require('../config/database');
const { isValidUuid, hashPassword, validatePasswordStrength } = require('../middlewares/auth');
const { sanitizeString } = require('../middlewares/validate');
const auditService = require('../services/auditService');

const VALID_ROLES = new Set(['ADMIN', 'GESTOR', 'AUDITOR', 'USER']);
const CLIENT_ID_REGEX = /^[a-zA-Z0-9._-]{2,100}$/;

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

  const requestedId = sanitizeString(req.body?.id);
  if (requestedId && !CLIENT_ID_REGEX.test(requestedId)) {
    return res.status(400).json({ error: 'Identificador de cliente inválido. Use apenas letras, números, ponto, hífen ou sublinhado.' });
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const id = requestedId || `${slugify(nome)}-${crypto.randomBytes(4).toString('hex')}`;
    const result = await dbClient.query(
      `INSERT INTO clients (id, nome, cnpj)
       VALUES ($1, $2, $3)
       RETURNING id, nome, cnpj, created_at`,
      [id, nome, cnpj]
    );
    await dbClient.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.user.id, id]
    );
    await dbClient.query('COMMIT');

    await auditService.recordAudit({
      req,
      clientId: id,
      module: 'admin',
      action: 'client_created',
      resourceType: 'client',
      resourceId: id,
      metadata: { nome, cnpj },
    });

    return res.status(201).json({ success: true, client: result.rows[0] });
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') return res.status(409).json({ error: 'Já existe um cliente com este identificador.' });
    console.error('[ADMIN:clients:create]', err);
    return res.status(500).json({ error: 'Erro ao criar cliente.' });
  } finally {
    dbClient.release();
  }
}

async function updateClient(req, res) {
  const { clientId } = req.params;
  const nome = sanitizeString(req.body?.nome);
  const cnpj = req.body?.cnpj !== undefined ? (sanitizeString(req.body?.cnpj) || null) : undefined;
  if (!nome) return res.status(400).json({ error: 'Informe o nome da empresa/cliente.' });

  try {
    const result = await pool.query(
      `UPDATE clients
       SET nome = $1,
           cnpj = COALESCE($2, cnpj),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, nome, cnpj, updated_at`,
      [nome, cnpj === undefined ? null : cnpj, clientId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Cliente não encontrado.' });

    await auditService.recordAudit({
      req,
      clientId,
      module: 'admin',
      action: 'client_updated',
      resourceType: 'client',
      resourceId: clientId,
      metadata: { nome, cnpj },
    });

    return res.json({ success: true, client: result.rows[0] });
  } catch (err) {
    console.error('[ADMIN:clients:update]', err);
    return res.status(500).json({ error: 'Erro ao atualizar cliente.' });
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
  const requestedRole = String(req.body?.role || 'USER').toUpperCase();
  const role = VALID_ROLES.has(requestedRole) ? requestedRole : 'USER';
  const clientId = sanitizeString(req.body?.client_id);
  const position = sanitizeString(req.body?.position) || null;

  if (!fullName || !email || !password) return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
  const strength = validatePasswordStrength(password);
  if (!strength.valid) return res.status(400).json({ error: strength.message });

  const passwordHash = await hashPassword(password);
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    if (clientId) {
      const client = await dbClient.query('SELECT id FROM clients WHERE id = $1', [clientId]);
      if (!client.rows.length) {
        await dbClient.query('ROLLBACK');
        return res.status(400).json({ error: 'Cliente inválido.' });
      }
    }
    const result = await dbClient.query(
      `INSERT INTO users (full_name, email, password_hash, role, position)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, position, is_active, created_at`,
      [fullName, email, passwordHash, role, position]
    );
    if (clientId) {
      await dbClient.query(
        'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [result.rows[0].id, clientId]
      );
    }
    await dbClient.query('COMMIT');

    await auditService.recordAudit({
      req,
      clientId: clientId || null,
      module: 'admin',
      action: 'user_created',
      resourceType: 'user',
      resourceId: result.rows[0].id,
      metadata: { email, role, clientId: clientId || null },
    });

    return res.status(201).json({ success: true, user: result.rows[0] });
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
    console.error('[ADMIN:users:create]', err);
    return res.status(500).json({ error: 'Erro ao criar usuário.' });
  } finally {
    dbClient.release();
  }
}

async function updateUser(req, res) {
  const { userId } = req.params;
  if (!isValidUuid(userId)) return res.status(400).json({ error: 'ID de usuário inválido.' });
  const fullName = req.body?.full_name !== undefined ? sanitizeString(req.body.full_name) : undefined;
  const position = req.body?.position !== undefined ? (sanitizeString(req.body.position) || null) : undefined;
  const requestedRole = req.body?.role !== undefined ? String(req.body.role).toUpperCase() : undefined;
  const isActive = typeof req.body?.is_active === 'boolean' ? req.body.is_active : undefined;

  if (requestedRole !== undefined && !VALID_ROLES.has(requestedRole)) {
    return res.status(400).json({ error: 'Papel inválido.' });
  }
  if (fullName !== undefined && !fullName) {
    return res.status(400).json({ error: 'O nome completo não pode ficar vazio.' });
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const currentRes = await dbClient.query(
      'SELECT id, full_name, email, role, position, is_active FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (!currentRes.rows.length) {
      await dbClient.query('ROLLBACK');
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    const current = currentRes.rows[0];
    const nextRole = requestedRole ?? current.role;
    const nextActive = isActive ?? current.is_active;

    // Impede desativar ou rebaixar o último administrador ativo da plataforma
    if (current.role === 'ADMIN' && current.is_active && (nextRole !== 'ADMIN' || !nextActive)) {
      const adminsRes = await dbClient.query(
        "SELECT COUNT(*)::int AS total FROM users WHERE role = 'ADMIN' AND is_active = true AND id <> $1",
        [userId]
      );
      if ((adminsRes.rows[0]?.total || 0) < 1) {
        await dbClient.query('ROLLBACK');
        return res.status(400).json({ error: 'A plataforma precisa manter pelo menos um administrador ativo.' });
      }
    }

    const updated = await dbClient.query(
      `UPDATE users
       SET full_name = $1,
           role = $2,
           position = $3,
           is_active = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, full_name, email, role, position, is_active, updated_at`,
      [fullName ?? current.full_name, nextRole, position !== undefined ? position : current.position, nextActive, userId]
    );

    let revokedSessions = 0;
    if (!nextActive || nextRole !== current.role) {
      const del = await dbClient.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      revokedSessions = del.rowCount || 0;
    }

    await dbClient.query('COMMIT');

    await auditService.recordAudit({
      req,
      module: 'admin',
      action: !nextActive && current.is_active ? 'user_deactivated' : (nextActive && !current.is_active ? 'user_reactivated' : 'user_updated'),
      resourceType: 'user',
      resourceId: userId,
      metadata: {
        email: current.email,
        previousRole: current.role,
        newRole: nextRole,
        previousActive: current.is_active,
        newActive: nextActive,
        revokedSessions,
      },
    });

    return res.json({ success: true, user: updated.rows[0], revokedSessions });
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    console.error('[ADMIN:users:update]', err);
    return res.status(500).json({ error: 'Erro ao atualizar usuário.' });
  } finally {
    dbClient.release();
  }
}

async function revokeUserSessions(req, res) {
  const { userId } = req.params;
  if (!isValidUuid(userId)) return res.status(400).json({ error: 'ID de usuário inválido.' });
  try {
    const del = await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await auditService.recordAudit({
      req,
      module: 'admin',
      action: 'user_sessions_revoked',
      resourceType: 'user',
      resourceId: userId,
      metadata: { revokedSessions: del.rowCount || 0 },
    });
    return res.json({ success: true, revokedSessions: del.rowCount || 0 });
  } catch (err) {
    console.error('[ADMIN:users:revokeSessions]', err);
    return res.status(500).json({ error: 'Erro ao revogar sessões do usuário.' });
  }
}

async function linkUserToClient(req, res) {
  const { userId, clientId } = req.params;
  if (!isValidUuid(userId)) return res.status(400).json({ error: 'ID de usuário inválido.' });
  try {
    await pool.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, clientId]
    );
    await auditService.recordAudit({
      req,
      clientId,
      module: 'admin',
      action: 'user_client_linked',
      resourceType: 'user',
      resourceId: userId,
      metadata: { clientId },
    });
    return res.json({ success: true });
  } catch (err) {
    console.error('[ADMIN:users:link]', err);
    return res.status(500).json({ error: 'Erro ao vincular usuário ao cliente.' });
  }
}

async function unlinkUserFromClient(req, res) {
  const { userId, clientId } = req.params;
  if (!isValidUuid(userId)) return res.status(400).json({ error: 'ID de usuário inválido.' });
  try {
    await pool.query('DELETE FROM user_clients WHERE user_id = $1 AND client_id = $2', [userId, clientId]);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'admin',
      action: 'user_client_unlinked',
      resourceType: 'user',
      resourceId: userId,
      metadata: { clientId },
    });
    return res.json({ success: true });
  } catch (err) {
    console.error('[ADMIN:users:unlink]', err);
    return res.status(500).json({ error: 'Erro ao desvincular usuário do cliente.' });
  }
}

async function listAuditLogs(req, res) {
  try {
    const data = await auditService.listAuditLogs({
      clientId: sanitizeString(req.query.client_id) || null,
      module: sanitizeString(req.query.module),
      userEmail: sanitizeString(req.query.user_email),
      from: sanitizeString(req.query.from),
      to: sanitizeString(req.query.to),
      search: sanitizeString(req.query.q),
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[ADMIN:auditLogs:list]', err);
    return res.status(500).json({ error: 'Erro ao carregar trilha de auditoria.' });
  }
}

module.exports = {
  listClients,
  createClient,
  updateClient,
  listUsers,
  createUser,
  updateUser,
  revokeUserSessions,
  linkUserToClient,
  unlinkUserFromClient,
  listAuditLogs,
};
