const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf, rateLimiter } = require('../middlewares/auth');
const aiController = require('../controllers/aiController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);
const aiGenerateLimiter = rateLimiter({
  maxAttempts: 30,
  windowMs: 15 * 60 * 1000,
  keyGenerator: (req) => `ai-generate:${req.user?.id || req.ip || 'anon'}`,
});

function requireAdmin(req, res, next) {
  if (req.user?.role === 'ADMIN') return next();
  return res.status(403).json({ error: 'Apenas administradores podem gerenciar a configuração de IA.' });
}

router.get('/config', authenticate, requireAdmin, aiController.getConfig);
router.post('/config', authenticate, requireAdmin, verifyCsrf, aiController.saveConfig);
router.post('/test', authenticate, requireAdmin, verifyCsrf, aiController.testConnection);
router.post('/generate', authenticate, verifyCsrf, aiGenerateLimiter, aiController.generate);

module.exports = router;
