const crypto = require('crypto');
const pool = require('../config/database');
const complianceService = require('../services/complianceService');
const storageService = require('../services/storageService');
const emailService = require('../services/emailService');
const env = require('../config/env');
const { sendSuccess, sendError } = require('../middlewares/validate');
const { hashPassword, generateToken, hashToken } = require('../middlewares/auth');
const { createReadStream } = require('fs');

function s3Commands() { return require('@aws-sdk/client-s3'); }

function sanitizarNome(str) {
  if (!str) return 'geral';
  return str.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').trim() || 'geral';
}

function gerarChaveCompliance({ clientId, folder, nomeArquivo }) {
  const cli = sanitizarNome(clientId || 'geral');
  const fld = sanitizarNome(folder || 'documents');
  const data = new Date();
  const anoMes = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
  const nomeLimpo = sanitizarNome(nomeArquivo || 'arquivo.bin');
  return `compliance/${cli}/${fld}/${anoMes}/${Date.now()}_${nomeLimpo}`;
}

function complianceProxyUrl(clientId, key) {
  return `/api/compliance/${encodeURIComponent(clientId)}/file/${key}`;
}

function complianceObjectUrl(clientId, key) {
  // Arquivos do Compliance são sempre servidos pelo proxy autenticado da API,
  // mesmo quando o bucket possui URL pública configurada.
  return complianceProxyUrl(clientId, key);
}

async function getState(req, res) {
  try {
    const { clientId } = req.params;
    if (!clientId) {
      return sendError(res, 'clientId é obrigatório.', 400);
    }
    const result = await complianceService.getComplianceState(clientId);
    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:getState]', err);
    return sendError(res, 'Erro ao carregar estado de compliance.', 500, err.message);
  }
}

async function saveState(req, res) {
  try {
    const { clientId } = req.params;
    const { data } = req.body;
    if (!clientId) {
      return sendError(res, 'clientId é obrigatório.', 400);
    }
    if (!data) {
      return sendError(res, 'O corpo data é obrigatório.', 400);
    }
    const result = await complianceService.saveComplianceState(clientId, data);
    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:saveState]', err);
    return sendError(res, 'Erro ao salvar estado de compliance.', 500, err.message);
  }
}

async function resetState(req, res) {
  try {
    const { clientId } = req.params;
    if (!clientId) {
      return sendError(res, 'clientId é obrigatório.', 400);
    }
    const result = await complianceService.resetComplianceState(clientId);
    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:resetState]', err);
    return sendError(res, 'Erro ao restaurar estado de compliance.', 500, err.message);
  }
}


async function sendInvite(req, res) {
  try {
    const { clientId } = req.params;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.full_name || '').trim() || email.split('@')[0];
    const roleLabel = String(req.body?.role || 'Usuário');
    const roleMap = {
      'Administrador': 'ADMIN',
      'Gestor': 'GESTOR',
      'Auditor': 'AUDITOR',
      'Usuário': 'USER',
      'Usuario': 'USER',
      ADMIN: 'ADMIN',
      GESTOR: 'GESTOR',
      AUDITOR: 'AUDITOR',
      USER: 'USER',
    };
    const role = roleMap[roleLabel] || 'USER';

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return sendError(res, 'Informe um e-mail válido.', 400);
    }

    const clientRes = await pool.query('SELECT id, nome FROM clients WHERE id = $1', [clientId]);
    if (!clientRes.rows.length) return sendError(res, 'Cliente não encontrado.', 404);
    const companyName = clientRes.rows[0].nome;

    const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    if (existing.rows.length) {
      return sendError(res, 'Já existe um usuário com este e-mail.', 409);
    }

    const randomPassword = `${crypto.randomBytes(24).toString('hex')}Aa1!`;
    const userRes = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, full_name, email, role`,
      [fullName, email, await hashPassword(randomPassword), role]
    );
    const user = userRes.rows[0];

    await pool.query(
      'INSERT INTO user_clients (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [user.id, clientId]
    );

    const token = generateToken();
    const tokenRes = await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + interval '7 days')
       RETURNING id`,
      [user.id, hashToken(token)]
    );

    const inviteUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await emailService.sendInviteEmail(email, inviteUrl, {
        companyName,
        role: roleLabel,
        inviterName: req.user?.full_name || 'Administrador',
      });
    } catch (mailErr) {
      await pool.query('DELETE FROM password_reset_tokens WHERE id = $1', [tokenRes.rows[0].id]).catch(() => {});
      await pool.query('DELETE FROM users WHERE id = $1', [user.id]).catch(() => {});
      console.error('[ComplianceController:sendInvite:email]', mailErr.message);
      return sendError(res, 'Não foi possível enviar o e-mail do convite. Verifique a configuração de e-mail.', 502, mailErr.message);
    }

    return sendSuccess(res, { sent: true, user });
  } catch (err) {
    console.error('[ComplianceController:sendInvite]', err);
    return sendError(res, 'Erro ao enviar convite.', 500, err.message);
  }
}

async function uploadFile(req, res) {
  try {
    const { clientId } = req.params;
    const folder = req.body.folder || 'documents';

    let fileBuffer;
    let fileSize;
    let filename;
    let mimeType = 'application/octet-stream';

    if (req.file) {
      fileSize = req.file.size;
      filename = req.file.originalname;
      mimeType = req.file.mimetype || mimeType;
    } else if (req.body.base64) {
      const match = req.body.base64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        mimeType = match[1];
        fileBuffer = Buffer.from(match[2], 'base64');
      } else {
        fileBuffer = Buffer.from(req.body.base64, 'base64');
      }
      filename = req.body.filename || `anexo_${Date.now()}.bin`;
      fileSize = fileBuffer.length;
    } else {
      return sendError(res, 'Nenhum arquivo enviado. Envie multipart com "file" ou JSON com "base64".', 400);
    }

    if (!fileSize) {
      return sendError(res, 'O arquivo enviado está vazio.', 400);
    }

    const key = gerarChaveCompliance({ clientId, folder, nomeArquivo: filename });
    const metadata = {
      'original-filename': encodeURIComponent(filename),
      'uploaded-by': 'logan-compliance',
      'client-id': encodeURIComponent(clientId),
      'compliance-folder': encodeURIComponent(folder),
    };

    if (storageService.getDriver() === 'local') {
      if (req.file?.path) {
        await storageService.putLocalObjectStream(key, createReadStream(req.file.path), { contentType: mimeType, metadata });
      } else {
        await storageService.putLocalObject(key, fileBuffer, { contentType: mimeType, metadata });
      }
    } else {
      const { PutObjectCommand } = s3Commands();
      const r2Client = storageService.getS3Client();
      if (!r2Client || !storageService.isConfigured()) {
        return sendError(res, 'Armazenamento Cloudflare R2 não está configurado no servidor.', 503);
      }
      await r2Client.send(new PutObjectCommand({
        Bucket: env.r2.bucketName,
        Key: key,
        Body: req.file?.path ? createReadStream(req.file.path) : fileBuffer,
        ContentLength: fileSize,
        ContentType: mimeType,
        Metadata: metadata
      }));
    }

    const url = complianceObjectUrl(clientId, key);
    const proxyUrl = complianceProxyUrl(clientId, key);

    return sendSuccess(res, {
      key,
      url,
      proxyUrl,
      filename,
      size: fileSize,
      contentType: mimeType,
      folder,
      storage: storageService.getDriver(),
      uploadedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('[ComplianceController:uploadFile]', err);
    return sendError(res, 'Falha ao salvar arquivo no armazenamento.', 500, err.message);
  }
}

async function getFile(req, res) {
  try {
    const { clientId } = req.params;
    const key = req.params.key;
    if (!key) {
      return sendError(res, 'Chave do arquivo não fornecida.', 400);
    }

    const cliClean = sanitizarNome(clientId);
    const expectedPrefix = `compliance/${cliClean}/`;
    if (!key.startsWith(expectedPrefix)) {
      return sendError(res, 'Acesso não autorizado a este arquivo.', 403);
    }

    let result;
    if (storageService.getDriver() === 'local') {
      result = await storageService.getLocalObject(key);
    } else {
      const { GetObjectCommand } = s3Commands();
      const r2Client = storageService.getS3Client();
      if (!r2Client || !storageService.isConfigured()) {
        return sendError(res, 'Armazenamento Cloudflare R2 não está configurado no servidor.', 503);
      }
      result = await r2Client.send(new GetObjectCommand({ Bucket: env.r2.bucketName, Key: key }));
    }

    if (result.ContentType) res.setHeader('Content-Type', result.ContentType);
    if (result.ContentLength != null) res.setHeader('Content-Length', result.ContentLength);
    if (result.LastModified) res.setHeader('Last-Modified', new Date(result.LastModified).toUTCString());
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    result.Body.pipe(res);
  } catch (err) {
    if (err.code === 'ENOENT' || err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
      return sendError(res, 'Arquivo não encontrado no armazenamento.', 404);
    }
    console.error('[ComplianceController:getFile]', err);
    return sendError(res, 'Erro ao recuperar arquivo do armazenamento.', 500, err.message);
  }
}

async function deleteFile(req, res) {
  try {
    const { clientId } = req.params;
    const key = req.params.key;
    if (!key) {
      return sendError(res, 'Chave do arquivo não fornecida.', 400);
    }

    const cliClean = sanitizarNome(clientId);
    const expectedPrefix = `compliance/${cliClean}/`;
    if (!key.startsWith(expectedPrefix)) {
      return sendError(res, 'Acesso não autorizado a este arquivo.', 403);
    }

    await storageService.deleteObject(key);
    return sendSuccess(res, { deleted: true, key });
  } catch (err) {
    console.error('[ComplianceController:deleteFile]', err);
    return sendError(res, 'Falha ao remover arquivo do armazenamento.', 500, err.message);
  }
}

async function listFiles(req, res) {
  try {
    const { clientId } = req.params;
    const folder = req.query.folder ? sanitizarNome(req.query.folder) : '';
    const cliClean = sanitizarNome(clientId);
    const prefix = folder ? `compliance/${cliClean}/${folder}/` : `compliance/${cliClean}/`;

    if (storageService.getDriver() === 'local') {
      const result = await storageService.listLocalObjects({ prefix, maxKeys: 100 });
      return sendSuccess(res, (result.Contents || []).map(item => ({
        key: item.Key,
        size: item.Size,
        lastModified: item.LastModified,
        url: complianceObjectUrl(clientId, item.Key),
        proxyUrl: complianceProxyUrl(clientId, item.Key)
      })));
    }

    const { ListObjectsV2Command } = s3Commands();
    const r2Client = storageService.getS3Client();
    if (!r2Client || !storageService.isConfigured()) {
      return sendError(res, 'Armazenamento Cloudflare R2 não está configurado no servidor.', 503);
    }

    const result = await r2Client.send(new ListObjectsV2Command({
      Bucket: env.r2.bucketName,
      Prefix: prefix,
      MaxKeys: 100
    }));

    const files = (result.Contents || []).map(item => ({
      key: item.Key,
      size: item.Size,
      lastModified: item.LastModified,
      url: complianceObjectUrl(clientId, item.Key),
      proxyUrl: complianceProxyUrl(clientId, item.Key)
    }));

    return sendSuccess(res, files);
  } catch (err) {
    console.error('[ComplianceController:listFiles]', err);
    return sendError(res, 'Falha ao listar arquivos.', 500, err.message);
  }
}

async function testEmail(req, res) {
  try {
    const { to, customSmtp } = req.body;
    if (!to || typeof to !== 'string' || !to.includes('@')) {
      return sendError(res, 'E-mail de destino inválido.', 400);
    }

    const result = await emailService.sendGenericEmail({
      to: to.trim(),
      subject: '[Logan Compliance] Teste de Conexão SMTP',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
          <h2 style="color: #4338ca; margin-top: 0;">Logan Compliance — Teste de Envio</h2>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Este é um e-mail de teste confirmando que o envio de e-mails transacionais do módulo <strong>Compliance</strong> está operacional com sucesso!
          </p>
          <div style="background: #f8fafc; border-left: 4px solid #4338ca; padding: 12px; margin: 16px 0; font-size: 13px; color: #475569;">
            <strong>Data do envio:</strong> ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}<br/>
            <strong>Ambiente:</strong> Produção (Logan Gestor & Compliance)
          </div>
          <p style="color: #64748b; font-size: 12px; margin-top: 24px;">
            Mensagem automática gerada pela plataforma Logan Gestor.
          </p>
        </div>
      `,
      text: 'Este é um e-mail de teste confirmando que o envio de e-mails do módulo Compliance está operacional com sucesso!',
      customSmtp,
    });

    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:testEmail]', err);
    return sendError(res, err.message || 'Falha ao enviar e-mail de teste.', 500);
  }
}

module.exports = {
  getState,
  saveState,
  sendInvite,
  resetState,
  uploadFile,
  getFile,
  deleteFile,
  listFiles,
  testEmail,
};
