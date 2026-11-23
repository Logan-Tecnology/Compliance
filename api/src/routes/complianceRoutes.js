const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs/promises');
const os = require('os');
const crypto = require('crypto');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf, rateLimiter } = require('../middlewares/auth');
const { requireClientAccess, requireRole } = require('../middlewares/clientAccess');
const complianceController = require('../controllers/complianceController');

const authenticate = createAuthMiddleware(pool);

const userKey = (prefix) => (req) => `${prefix}:${req.user?.id || req.ip || 'anon'}`;
const inviteLimiter = rateLimiter({ maxAttempts: 25, windowMs: 15 * 60 * 1000, keyGenerator: userKey('invite') });
const emailTestLimiter = rateLimiter({ maxAttempts: 10, windowMs: 15 * 60 * 1000, keyGenerator: userKey('test-email') });
const uploadLimiter = rateLimiter({ maxAttempts: 60, windowMs: 15 * 60 * 1000, keyGenerator: userKey('upload') });

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, _file, cb) => cb(null, `compliance-upload-${crypto.randomUUID()}`)
  }),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});

function handleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    const cleanup = () => {
      if (req.file?.path) {
        fs.unlink(req.file.path).catch(() => {});
      }
    };
    res.once('finish', cleanup);
    res.once('close', cleanup);
    if (err) {
      cleanup();
      return res.status(400).json({
        error: err.code === 'LIMIT_FILE_SIZE' ? 'O arquivo deve ter até 50 MB.' : 'Falha ao receber arquivo.'
      });
    }
    if (res.destroyed) {
      cleanup();
      return;
    }
    next();
  });
}

// Rotas de sincronização de estado (PUT completo + PATCH granular por seção sem conflito 409)
router.get('/:clientId/state', authenticate, requireClientAccess(), complianceController.getState);
router.put('/:clientId/state', authenticate, requireClientAccess(), verifyCsrf, complianceController.saveState);
router.patch('/:clientId/state', authenticate, requireClientAccess(), verifyCsrf, complianceController.patchState);
router.post('/:clientId/reset', authenticate, requireClientAccess(), requireRole('ADMIN'), verifyCsrf, complianceController.resetState);

// Operações atômicas de alta concorrência (100+ colaboradores simultâneos, sem conflito 409)
router.post('/:clientId/documents/:docId/acknowledge', authenticate, requireClientAccess(), verifyCsrf, complianceController.acknowledgeDocument);
router.get('/:clientId/documents/:docId/revisions', authenticate, requireClientAccess(), complianceController.listDocumentRevisions);
router.post('/:clientId/tasks/:taskId/complete', authenticate, requireClientAccess(), verifyCsrf, complianceController.completeTask);
router.post('/:clientId/trainings/:trainingId/submit', authenticate, requireClientAccess(), verifyCsrf, complianceController.submitTraining);
router.post('/:clientId/delegations/:delegationId/deliver', authenticate, requireClientAccess(), verifyCsrf, complianceController.deliverDelegation);

// Trilha de auditoria imutável do cliente (PostgreSQL append-only)
router.get('/:clientId/audit-logs', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR', 'AUDITOR'), complianceController.listAuditLogs);

// Gestão real de usuários do cliente (sincronizada com PostgreSQL + revogação de sessões)
router.post('/:clientId/invite', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, inviteLimiter, complianceController.sendInvite);
router.patch('/:clientId/users/:userId', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, complianceController.updateClientUser);
router.post('/:clientId/users/:userId/resend-access', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, inviteLimiter, complianceController.resendUserAccess);

// SMTP do cliente (criptografado em repouso)
router.get('/:clientId/smtp', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), complianceController.getSmtpConfig);
router.put('/:clientId/smtp', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, complianceController.saveSmtpConfig);
router.post('/:clientId/test-email', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, emailTestLimiter, complianceController.testEmail);

// Rotas de Storage R2 separadas por pastas de cada cliente (CSRF + magic bytes)
router.post('/:clientId/upload', authenticate, requireClientAccess(), verifyCsrf, uploadLimiter, handleUpload, complianceController.uploadFile);
router.get('/:clientId/files', authenticate, requireClientAccess(), complianceController.listFiles);
router.get('/:clientId/file/:key(*)', authenticate, requireClientAccess(), complianceController.getFile);
router.delete('/:clientId/file/:key(*)', authenticate, requireClientAccess(), requireRole('ADMIN', 'GESTOR'), verifyCsrf, complianceController.deleteFile);

module.exports = router;
