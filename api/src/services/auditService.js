const pool = require('../config/database');

function extractRequestMeta(req) {
  if (!req) return { ip: null, userAgent: null };
  const forwarded = req.headers?.['x-forwarded-for'];
  const ip = typeof forwarded === 'string' && forwarded.trim()
    ? forwarded.split(',')[0].trim().slice(0, 64)
    : (req.ip || req.socket?.remoteAddress || null);
  const userAgent = typeof req.get === 'function' ? req.get('user-agent') : req.headers?.['user-agent'] || null;
  return {
    ip: ip ? String(ip).slice(0, 64) : null,
    userAgent: userAgent ? String(userAgent).slice(0, 512) : null,
  };
}

/**
 * Grava evento na trilha de auditoria imutável (audit_logs).
 * Nunca interrompe o fluxo principal em caso de falha transitória de escrita.
 */
async function recordAudit({
  req = null,
  clientId = null,
  user = null,
  module,
  action,
  resourceType = null,
  resourceId = null,
  status = 'success',
  metadata = {},
}) {
  try {
    const actor = user || req?.user || null;
    const { ip, userAgent } = extractRequestMeta(req);
    const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};

    await pool.query(
      `INSERT INTO audit_logs
         (client_id, user_id, user_name, user_email, user_role, module, action, resource_type, resource_id, status, ip_address, user_agent, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
      [
        clientId ? String(clientId) : null,
        actor?.id || null,
        actor?.full_name || actor?.name || null,
        actor?.email || null,
        actor?.role || null,
        String(module || 'sistema').slice(0, 64),
        String(action || 'evento').slice(0, 128),
        resourceType ? String(resourceType).slice(0, 64) : null,
        resourceId ? String(resourceId).slice(0, 255) : null,
        String(status || 'success').slice(0, 32),
        ip,
        userAgent,
        JSON.stringify(safeMetadata),
      ]
    );
  } catch (err) {
    console.error('[AUDIT] Falha ao registrar evento de auditoria:', err.message);
  }
}

async function listAuditLogs({
  clientId,
  module = '',
  userEmail = '',
  from = '',
  to = '',
  search = '',
  page = 1,
  pageSize = 25,
}) {
  const safePage = Math.max(1, parseInt(String(page || 1), 10) || 1);
  const safePageSize = Math.min(100, Math.max(1, parseInt(String(pageSize || 25), 10) || 25));
  const offset = (safePage - 1) * safePageSize;

  const conditions = [];
  const params = [];

  if (clientId) {
    params.push(String(clientId));
    conditions.push(`client_id = $${params.length}`);
  }
  if (module) {
    params.push(String(module));
    conditions.push(`module = $${params.length}`);
  }
  if (userEmail) {
    params.push(String(userEmail).toLowerCase());
    conditions.push(`LOWER(user_email) = $${params.length}`);
  }
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    params.push(`${from}T00:00:00Z`);
    conditions.push(`created_at >= $${params.length}::timestamptz`);
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    params.push(`${to}T23:59:59.999Z`);
    conditions.push(`created_at <= $${params.length}::timestamptz`);
  }
  if (search) {
    params.push(`%${String(search).trim()}%`);
    const idx = params.length;
    conditions.push(`(action ILIKE $${idx} OR module ILIKE $${idx} OR COALESCE(resource_id, '') ILIKE $${idx} OR COALESCE(user_email, '') ILIKE $${idx})`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRes, rowsRes, facetsRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM audit_logs ${where}`, params),
    pool.query(
      `SELECT id, client_id, user_id, user_name, user_email, user_role, module, action,
              resource_type, resource_id, status, ip_address, metadata, created_at
       FROM audit_logs
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safePageSize, offset]
    ),
    pool.query(
      `SELECT
         ARRAY_REMOVE(ARRAY_AGG(DISTINCT module ORDER BY module), NULL) AS modules,
         ARRAY_REMOVE(ARRAY_AGG(DISTINCT user_email ORDER BY user_email), NULL) AS users
       FROM audit_logs
       ${clientId ? 'WHERE client_id = $1' : ''}`,
      clientId ? [String(clientId)] : []
    ),
  ]);

  const total = countRes.rows[0]?.total || 0;
  return {
    items: rowsRes.rows,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
    facets: {
      modules: facetsRes.rows[0]?.modules || [],
      users: facetsRes.rows[0]?.users || [],
    },
  };
}

module.exports = {
  recordAudit,
  listAuditLogs,
};
