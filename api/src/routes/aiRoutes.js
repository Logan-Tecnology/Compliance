const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf } = require('../middlewares/auth');
const aiController = require('../controllers/aiController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);

function requireAdmin(req, res, next) {
  if (req.user?.role === 'ADMIN') return next();
  return res.status(403).json({ error: 'Apenas administradores podem alterar a configuração de IA.' });
}

router.get('/config', authenticate, aiController.getConfig);
router.post('/config', authenticate, requireAdmin, verifyCsrf, aiController.saveConfig);
router.post('/test', authenticate, requireAdmin, verifyCsrf, aiController.testConnection);
router.post('/generate', authenticate, verifyCsrf, aiController.generate);

module.exports = router;
