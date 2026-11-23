const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf } = require('../middlewares/auth');
const adminController = require('../controllers/adminController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);

function requireAdmin(req, res, next) {
  if (req.user?.role === 'ADMIN') return next();
  return res.status(403).json({ error: 'Apenas administradores podem acessar esta área.' });
}

router.use(authenticate, requireAdmin);
router.get('/clients', adminController.listClients);
router.post('/clients', verifyCsrf, adminController.createClient);
router.patch('/clients/:clientId', verifyCsrf, adminController.updateClient);
router.get('/users', adminController.listUsers);
router.post('/users', verifyCsrf, adminController.createUser);
router.patch('/users/:userId', verifyCsrf, adminController.updateUser);
router.post('/users/:userId/revoke-sessions', verifyCsrf, adminController.revokeUserSessions);
router.post('/users/:userId/clients/:clientId', verifyCsrf, adminController.linkUserToClient);
router.delete('/users/:userId/clients/:clientId', verifyCsrf, adminController.unlinkUserFromClient);
router.get('/audit-logs', adminController.listAuditLogs);

module.exports = router;
