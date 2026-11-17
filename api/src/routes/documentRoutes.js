const express = require('express');
const multer = require('multer');
const pool = require('../config/database');
const { createAuthMiddleware, verifyCsrf } = require('../middlewares/auth');
const documentService = require('../services/documentService');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

router.post('/convert', authenticate, upload.single('file'), verifyCsrf, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  const extension = req.file.originalname.split('.').pop()?.toLowerCase();
  if (!new Set(['pdf', 'doc', 'docx', 'txt']).has(extension)) {
    return res.status(415).json({ error: 'Formato não suportado. Use PDF, DOC, DOCX ou TXT.' });
  }
  try {
    const markdown = await documentService.convertToMarkdown(req.file.buffer, req.file.originalname, req.file.mimetype);
    return res.json({ success: true, filename: req.file.originalname, size: req.file.size, markdown });
  } catch (err) {
    console.error('[DOCUMENTS:convert]', err);
    return res.status(502).json({ error: 'Falha ao converter o documento.', details: err.message });
  }
});

module.exports = router;
