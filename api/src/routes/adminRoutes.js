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
router.get('/users', adminController.listUsers);
router.post('/users', verifyCsrf, adminController.createUser);
router.post('/users/:userId/clients/:clientId', verifyCsrf, adminController.linkUserToClient);

module.exports = router;
