const fs = require('fs/promises');
const path = require('path');

const ALLOWED_UPLOAD_TYPES = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
};

const DANGEROUS_MIME_PATTERN = /(html|svg|javascript|ecmascript|vbscript|x-sh|x-httpd-php|x-executable|application\/xml|text\/xml)/i;

function startsWithBytes(buf, bytes) {
  if (!buf || buf.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buf[i] !== bytes[i]) return false;
  }
  return true;
}

function isZipSignature(buf) {
  // PK\x03\x04 (normal zip), PK\x05\x06 (empty zip), PK\x07\x08 (spanned zip)
  return startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04])
    || startsWithBytes(buf, [0x50, 0x4b, 0x05, 0x06])
    || startsWithBytes(buf, [0x50, 0x4b, 0x07, 0x08]);
}

function isOleSignature(buf) {
  return startsWithBytes(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function looksLikeDangerousMarkup(buf) {
  const sample = buf.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return sample.startsWith('<!doctype html')
    || sample.startsWith('<html')
    || sample.startsWith('<svg')
    || sample.startsWith('<script')
    || sample.startsWith('<?php');
}

function validateMagicBytes(ext, headerBuf) {
  if (!headerBuf || headerBuf.length === 0) {
    return { valid: false, error: 'O arquivo enviado está vazio.' };
  }

  switch (ext) {
    case '.pdf':
      if (!startsWithBytes(headerBuf, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
        return { valid: false, error: 'Assinatura binária inválida para PDF.' };
      }
      return { valid: true };
    case '.png':
      if (!startsWithBytes(headerBuf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        return { valid: false, error: 'Assinatura binária inválida para PNG.' };
      }
      return { valid: true };
    case '.jpg':
    case '.jpeg':
      if (!startsWithBytes(headerBuf, [0xff, 0xd8, 0xff])) {
        return { valid: false, error: 'Assinatura binária inválida para JPEG.' };
      }
      return { valid: true };
    case '.gif':
      if (!startsWithBytes(headerBuf, [0x47, 0x49, 0x46, 0x38])) {
        return { valid: false, error: 'Assinatura binária inválida para GIF.' };
      }
      return { valid: true };
    case '.webp':
      if (!startsWithBytes(headerBuf, [0x52, 0x49, 0x46, 0x46]) || headerBuf.subarray(8, 12).toString('ascii') !== 'WEBP') {
        return { valid: false, error: 'Assinatura binária inválida para WEBP.' };
      }
      return { valid: true };
    case '.zip':
    case '.docx':
    case '.xlsx':
    case '.pptx':
      if (!isZipSignature(headerBuf)) {
        return { valid: false, error: `Assinatura binária inválida para arquivo ${ext.toUpperCase()}.` };
      }
      return { valid: true };
    case '.doc':
    case '.xls':
    case '.ppt':
      if (!isOleSignature(headerBuf) && !isZipSignature(headerBuf)) {
        return { valid: false, error: `Assinatura binária inválida para arquivo ${ext.toUpperCase()}.` };
      }
      return { valid: true };
    case '.txt':
    case '.csv': {
      // Bloqueia binários (null bytes) ou HTML/SVG/PHP disfarçados de texto
      const sample = headerBuf.subarray(0, 512);
      if (sample.includes(0x00)) {
        return { valid: false, error: 'Conteúdo binário não permitido em arquivo de texto.' };
      }
      if (looksLikeDangerousMarkup(sample)) {
        return { valid: false, error: 'Conteúdo HTML/SVG/script não permitido.' };
      }
      return { valid: true };
    }
    default:
      return { valid: false, error: 'Tipo de arquivo não suportado.' };
  }
}

async function readFileHeader(filePath, length = 512) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buf, 0, length, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function validateUploadedFile({ filename, providedMimeType, filePath = null, buffer = null }) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const canonicalMime = ALLOWED_UPLOAD_TYPES[ext];
  if (!canonicalMime) {
    return {
      valid: false,
      error: 'Tipo de arquivo não permitido. Formatos aceitos: PDF, imagens (PNG/JPG/WEBP/GIF), Office (DOC/DOCX/XLS/XLSX/PPT/PPTX), CSV, TXT e ZIP.',
    };
  }
  if (providedMimeType && DANGEROUS_MIME_PATTERN.test(String(providedMimeType))) {
    return { valid: false, error: 'Tipo MIME não permitido por política de segurança.' };
  }

  let headerBuf;
  if (buffer) {
    headerBuf = Buffer.isBuffer(buffer) ? buffer.subarray(0, 512) : Buffer.from(buffer).subarray(0, 512);
  } else if (filePath) {
    headerBuf = await readFileHeader(filePath, 512);
  } else {
    return { valid: false, error: 'Conteúdo do arquivo não disponível para validação.' };
  }

  const magicCheck = validateMagicBytes(ext, headerBuf);
  if (!magicCheck.valid) return magicCheck;

  return { valid: true, contentType: canonicalMime, ext };
}

module.exports = {
  ALLOWED_UPLOAD_TYPES,
  DANGEROUS_MIME_PATTERN,
  validateMagicBytes,
  validateUploadedFile,
};
