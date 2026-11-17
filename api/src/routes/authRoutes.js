const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf, rateLimiter } = require('../middlewares/auth');
const authController = require('../controllers/authController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);

router.post('/login', rateLimiter({ maxAttempts: 8, windowMs: 15 * 60 * 1000 }), authController.login);
router.get('/me', authenticate, authController.me);
router.post('/logout', authenticate, verifyCsrf, authController.logout);
router.post('/change-password', authenticate, verifyCsrf, authController.changePassword);
router.post('/forgot-password', rateLimiter({ maxAttempts: 5, windowMs: 15 * 60 * 1000 }), authController.forgotPassword);
router.post('/reset-password', rateLimiter({ maxAttempts: 8, windowMs: 15 * 60 * 1000 }), authController.resetPassword);

module.exports = router;
