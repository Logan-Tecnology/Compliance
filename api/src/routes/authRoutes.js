const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf, rateLimiter } = require('../middlewares/auth');
const authController = require('../controllers/authController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);

// Teto alto por IP (compatível com 100+ funcionários no mesmo NAT corporativo);
// o bloqueio estrito de força bruta (5 falhas / 15 min) é aplicado por conta/e-mail no controller.
router.post('/login', rateLimiter({ maxAttempts: 150, windowMs: 15 * 60 * 1000 }), authController.login);
router.get('/me', authenticate, authController.me);
router.get('/sessions', authenticate, authController.listSessions);
router.delete('/sessions/:sessionId', authenticate, verifyCsrf, authController.revokeSession);
router.post('/logout', authenticate, verifyCsrf, authController.logout);
router.post('/change-password', authenticate, verifyCsrf, authController.changePassword);
router.post('/forgot-password', rateLimiter({ maxAttempts: 15, windowMs: 15 * 60 * 1000 }), authController.forgotPassword);
router.post('/reset-password', rateLimiter({ maxAttempts: 15, windowMs: 15 * 60 * 1000 }), authController.resetPassword);

module.exports = router;
