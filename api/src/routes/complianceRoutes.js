const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs/promises');
const os = require('os');
const crypto = require('crypto');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf } = require('../middlewares/auth');
const { requireClientAccess } = require('../middlewares/clientAccess');
const complianceController = require('../controllers/complianceController');

const authenticate = createAuthMiddleware(pool);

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

// Rotas de sincronização de estado
router.get('/:clientId/state', authenticate, requireClientAccess(), complianceController.getState);
router.put('/:clientId/state', authenticate, requireClientAccess(), complianceController.saveState);
router.post('/:clientId/reset', authenticate, requireClientAccess(), complianceController.resetState);
router.post('/:clientId/invite', authenticate, requireClientAccess(), verifyCsrf, complianceController.sendInvite);
router.post('/:clientId/test-email', authenticate, requireClientAccess(), complianceController.testEmail);

// Rotas de Storage R2 separadas por pastas de cada cliente
router.post('/:clientId/upload', authenticate, requireClientAccess(), handleUpload, verifyCsrf, complianceController.uploadFile);
router.get('/:clientId/files', authenticate, requireClientAccess(), complianceController.listFiles);
router.get('/:clientId/file/:key(*)', authenticate, requireClientAccess(), complianceController.getFile);
router.delete('/:clientId/file/:key(*)', authenticate, requireClientAccess(), verifyCsrf, complianceController.deleteFile);

module.exports = router;
