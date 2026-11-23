const express = require('express');
const multer = require('multer');
const fs = require('fs/promises');
const os = require('os');
const crypto = require('crypto');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf, rateLimiter } = require('../middlewares/auth');
const documentService = require('../services/documentService');
const { validateUploadedFile } = require('../services/fileValidationService');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);
const convertLimiter = rateLimiter({
  maxAttempts: 20,
  windowMs: 15 * 60 * 1000,
  keyGenerator: (req) => `doc-convert:${req.user?.id || req.ip || 'anon'}`,
});

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, _file, cb) => cb(null, `compliance-convert-${crypto.randomUUID()}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function handleConvertUpload(req, res, next) {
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
        error: err.code === 'LIMIT_FILE_SIZE' ? 'O arquivo deve ter até 50 MB.' : 'Falha ao receber arquivo.',
      });
    }
    if (res.destroyed) {
      cleanup();
      return;
    }
    next();
  });
}

router.post('/convert', authenticate, verifyCsrf, convertLimiter, handleConvertUpload, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  const extension = req.file.originalname.split('.').pop()?.toLowerCase();
  if (!new Set(['pdf', 'doc', 'docx', 'txt']).has(extension)) {
    return res.status(415).json({ error: 'Formato não suportado. Use PDF, DOC, DOCX ou TXT.' });
  }
  const magic = await validateUploadedFile({
    filename: req.file.originalname,
    providedMimeType: req.file.mimetype,
    filePath: req.file.path,
  });
  if (!magic.valid) {
    return res.status(415).json({ error: magic.error });
  }
  try {
    const buffer = await fs.readFile(req.file.path);
    const markdown = await documentService.convertToMarkdown(buffer, req.file.originalname, req.file.mimetype);
    return res.json({ success: true, filename: req.file.originalname, size: req.file.size, markdown });
  } catch (err) {
    console.error('[DOCUMENTS:convert]', err);
    return res.status(502).json({ error: 'Falha ao converter o documento.' });
  }
});

module.exports = router;
