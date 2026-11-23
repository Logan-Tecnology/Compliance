function normalizeRole(role) {
  return String(role || '').trim().toUpperCase();
}

function isAdmin(user) {
  return Boolean(user && normalizeRole(user.role) === 'ADMIN');
}

function isManagerOrAdmin(user) {
  const role = normalizeRole(user?.role);
  return role === 'ADMIN' || role === 'GESTOR';
}

function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles.map(normalizeRole));
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Não autenticado.' });
    if (!allowed.has(normalizeRole(req.user.role))) {
      return res.status(403).json({
        error: 'Seu perfil não possui permissão para executar esta ação.',
        code: 'ROLE_FORBIDDEN',
      });
    }
    return next();
  };
}

function isClientAllowed(user, clientId) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  return Array.isArray(user.clients) && user.clients.map(String).includes(String(clientId));
}

function extractClientId(req) {
  return (
    req.params.clientId ||
    req.params.client_id ||
    req.query.clientId ||
    req.query.client_id ||
    req.body?.clientId ||
    req.body?.client_id ||
    null
  );
}

function requireClientAccess() {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Não autenticado.' });
    const clientId = extractClientId(req);
    if (!clientId) return res.status(400).json({ error: 'clientId é obrigatório.' });
    if (!isClientAllowed(req.user, clientId)) {
      return res.status(403).json({ error: 'Acesso restrito a outro cliente.', code: 'CLIENT_FORBIDDEN' });
    }
    return next();
  };
}

module.exports = {
  normalizeRole,
  isAdmin,
  isManagerOrAdmin,
  requireRole,
  isClientAllowed,
  requireClientAccess,
};
