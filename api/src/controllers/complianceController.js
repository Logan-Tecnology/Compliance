const path = require('path');
const { createReadStream } = require('fs');
const pool = require('../config/database');
const complianceService = require('../services/complianceService');
const storageService = require('../services/storageService');
const emailService = require('../services/emailService');
const smtpConfigService = require('../services/smtpConfigService');
const auditService = require('../services/auditService');
const { assertSafeExternalHost } = require('../services/urlSafetyService');
const { DANGEROUS_MIME_PATTERN, validateUploadedFile } = require('../services/fileValidationService');
const { isValidUuid, generateToken, hashToken } = require('../middlewares/auth');
const { normalizeRole } = require('../middlewares/clientAccess');
const env = require('../config/env');
const { sanitizeString, sendSuccess, sendError } = require('../middlewares/validate');
const inviteService = require('../services/inviteService');

function s3Commands() { return require('@aws-sdk/client-s3'); }

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const SAFE_INLINE_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
]);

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
  return complianceProxyUrl(clientId, key);
}

function extractClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim().slice(0, 64);
  return String(req.ip || req.socket?.remoteAddress || '').slice(0, 64) || null;
}

async function getState(req, res) {
  try {
    const { clientId } = req.params;
    if (!clientId) return sendError(res, 'clientId é obrigatório.', 400);
    const result = await complianceService.getComplianceState(clientId, req.user);
    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:getState]', err);
    return sendError(res, 'Erro ao carregar estado de compliance.', 500);
  }
}

async function saveState(req, res) {
  try {
    const { clientId } = req.params;
    const { data, expectedVersion } = req.body || {};
    if (!clientId) return sendError(res, 'clientId é obrigatório.', 400);
    if (!data || typeof data !== 'object') return sendError(res, 'O corpo data é obrigatório.', 400);

    const result = await complianceService.saveComplianceState(clientId, data, {
      user: req.user,
      expectedVersion: expectedVersion !== undefined ? expectedVersion : null,
    });

    if (Array.isArray(result.changedKeys) && result.changedKeys.length > 0) {
      await auditService.recordAudit({
        req,
        clientId,
        module: 'sgi',
        action: 'state_saved',
        resourceType: 'compliance_state',
        resourceId: clientId,
        metadata: { version: result.version, changedSections: result.changedKeys },
      });
    }

    return sendSuccess(res, {
      data: result.data,
      version: result.version,
      sectionHashes: result.sectionHashes,
      updatedAt: result.updatedAt,
    });
  } catch (err) {
    if (err.status) {
      if (err.status === 403 || err.status === 409) {
        await auditService.recordAudit({
          req,
          clientId: req.params.clientId,
          module: 'sgi',
          action: err.code === 'STATE_CONFLICT' ? 'state_conflict' : 'state_write_denied',
          resourceType: 'compliance_state',
          resourceId: req.params.clientId,
          status: 'denied',
          metadata: { code: err.code, details: err.details || null },
        });
      }
      return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    }
    console.error('[ComplianceController:saveState]', err);
    return sendError(res, 'Erro ao salvar estado de compliance.', 500);
  }
}

async function patchState(req, res) {
  try {
    const { clientId } = req.params;
    const { patch, baseHashes } = req.body || {};
    if (!clientId) return sendError(res, 'clientId é obrigatório.', 400);
    if (!patch || typeof patch !== 'object') return sendError(res, 'O objeto patch é obrigatório.', 400);

    const result = await complianceService.patchComplianceSections(clientId, patch, {
      user: req.user,
      baseHashes: baseHashes || null,
    });

    if (Array.isArray(result.changedKeys) && result.changedKeys.length > 0) {
      await auditService.recordAudit({
        req,
        clientId,
        module: 'sgi',
        action: 'state_patched',
        resourceType: 'compliance_state',
        resourceId: clientId,
        metadata: { version: result.version, changedSections: result.changedKeys },
      });
    }

    return sendSuccess(res, {
      version: result.version,
      sectionHashes: result.sectionHashes,
      updatedAt: result.updatedAt,
    });
  } catch (err) {
    if (err.status) {
      if (err.status === 403 || err.status === 409) {
        await auditService.recordAudit({
          req,
          clientId: req.params.clientId,
          module: 'sgi',
          action: err.code === 'STATE_CONFLICT' ? 'state_conflict' : 'state_write_denied',
          resourceType: 'compliance_state',
          resourceId: req.params.clientId,
          status: 'denied',
          metadata: { code: err.code, details: err.details || null },
        });
      }
      return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    }
    console.error('[ComplianceController:patchState]', err);
    return sendError(res, 'Erro ao atualizar seção de compliance.', 500);
  }
}

async function acknowledgeDocument(req, res) {
  try {
    const { clientId, docId } = req.params;
    const result = await complianceService.acknowledgeDocument(clientId, docId, req.user, extractClientIp(req));
    await auditService.recordAudit({
      req,
      clientId,
      module: 'documentos',
      action: 'document_acknowledged',
      resourceType: 'document',
      resourceId: docId,
      metadata: { code: result.documentCode, version: result.documentVersion, alreadyRead: result.alreadyRead },
    });
    return sendSuccess(res, result);
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    console.error('[ComplianceController:acknowledgeDocument]', err);
    return sendError(res, 'Erro ao confirmar leitura do documento.', 500);
  }
}

async function listDocumentRevisions(req, res) {
  try {
    const { clientId, docId } = req.params;
    const revisions = await complianceService.listDocumentRevisions(clientId, docId);
    return sendSuccess(res, revisions);
  } catch (err) {
    console.error('[ComplianceController:listDocumentRevisions]', err);
    return sendError(res, 'Erro ao carregar histórico de revisões.', 500);
  }
}

async function completeTask(req, res) {
  try {
    const { clientId, taskId } = req.params;
    const result = await complianceService.completeUserTask(clientId, taskId, req.user);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'tarefas',
      action: 'task_completed',
      resourceType: 'task',
      resourceId: taskId,
      metadata: { title: result.task?.title || '' },
    });
    return sendSuccess(res, result);
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    console.error('[ComplianceController:completeTask]', err);
    return sendError(res, 'Erro ao concluir tarefa.', 500);
  }
}

async function submitTraining(req, res) {
  try {
    const { clientId, trainingId } = req.params;
    const result = await complianceService.submitTrainingAttempt(clientId, trainingId, req.body?.answers, req.user);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'treinamentos',
      action: result.passed ? 'training_passed' : 'training_failed',
      resourceType: 'training',
      resourceId: trainingId,
      metadata: { title: result.trainingTitle, score: result.score, attempts: result.attempts },
    });
    return sendSuccess(res, result);
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    console.error('[ComplianceController:submitTraining]', err);
    return sendError(res, 'Erro ao registrar tentativa do treinamento.', 500);
  }
}

async function deliverDelegation(req, res) {
  try {
    const { clientId, delegationId } = req.params;
    const result = await complianceService.deliverDelegationEvidence(clientId, delegationId, req.body || {}, req.user);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'delegacoes',
      action: 'delegation_delivered',
      resourceType: 'delegation',
      resourceId: delegationId,
      metadata: {
        code: result.delegation?.code || null,
        hasAttachment: Boolean(result.delegation?.attachmentKey),
      },
    });
    return sendSuccess(res, result);
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status, err.details || null, err.code || 'ERROR');
    console.error('[ComplianceController:deliverDelegation]', err);
    return sendError(res, 'Erro ao enviar evidência da delegação.', 500);
  }
}

async function resetState(req, res) {
  try {
    const { clientId } = req.params;
    if (!clientId) return sendError(res, 'clientId é obrigatório.', 400);
    const result = await complianceService.resetComplianceState(clientId, req.user);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'sgi',
      action: 'state_reset',
      resourceType: 'compliance_state',
      resourceId: clientId,
      metadata: { version: result.version },
    });
    return sendSuccess(res, result);
  } catch (err) {
    console.error('[ComplianceController:resetState]', err);
    return sendError(res, 'Erro ao restaurar estado de compliance.', 500);
  }
}

async function listAuditLogs(req, res) {
  try {
    const { clientId } = req.params;
    const data = await auditService.listAuditLogs({
      clientId,
      module: sanitizeString(req.query.module),
      userEmail: sanitizeString(req.query.user_email),
      from: sanitizeString(req.query.from),
      to: sanitizeString(req.query.to),
      search: sanitizeString(req.query.q),
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, data);
  } catch (err) {
    console.error('[ComplianceController:listAuditLogs]', err);
    return sendError(res, 'Erro ao carregar trilha de auditoria.', 500);
  }
}

async function sendInvite(req, res) {
  try {
    const { clientId } = req.params;
    const result = await inviteService.inviteUser({
      clientId,
      email: req.body?.email,
      fullName: req.body?.full_name,
      roleLabel: req.body?.role,
      inviterName: req.user?.full_name,
      inviterRole: req.user?.role,
    });
    if (result.status === 'exists') {
      return sendError(res, 'Já existe um usuário com este e-mail.', 409);
    }
    await auditService.recordAudit({
      req,
      clientId,
      module: 'usuarios',
      action: 'user_invited',
      resourceType: 'user',
      resourceId: result.user?.id || null,
      metadata: { email: result.user?.email, role: result.user?.role },
    });
    return sendSuccess(res, { sent: true, user: result.user });
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status);
    console.error('[ComplianceController:sendInvite]', err);
    return sendError(res, 'Erro ao enviar convite.', 500);
  }
}

async function updateClientUser(req, res) {
  const { clientId, userId } = req.params;
  if (!isValidUuid(userId)) return sendError(res, 'ID de usuário inválido.', 400);
  const actorRole = normalizeRole(req.user?.role);

  const fullName = req.body?.full_name !== undefined ? sanitizeString(req.body.full_name) : undefined;
  const roleLabel = req.body?.role !== undefined ? String(req.body.role) : undefined;
  const mappedRole = roleLabel !== undefined ? inviteService.mapRole(roleLabel) : undefined;
  const isActive = typeof req.body?.is_active === 'boolean' ? req.body.is_active : undefined;
  const deptIds = Array.isArray(req.body?.deptIds) ? req.body.deptIds.map(String) : undefined;

  if (fullName !== undefined && !fullName) {
    return sendError(res, 'Informe o nome do usuário.', 400);
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const targetRes = await dbClient.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.is_active
       FROM users u
       JOIN user_clients uc ON uc.user_id = u.id
       WHERE u.id = $1 AND uc.client_id = $2
       FOR UPDATE OF u`,
      [userId, clientId]
    );
    if (!targetRes.rows.length) {
      await dbClient.query('ROLLBACK');
      return sendError(res, 'Usuário não encontrado neste cliente.', 404);
    }

    const target = targetRes.rows[0];
    const nextRole = mappedRole ?? target.role;
    const nextActive = isActive ?? target.is_active;

    if (actorRole !== 'ADMIN') {
      if (target.role === 'ADMIN') {
        await dbClient.query('ROLLBACK');
        return sendError(res, 'Apenas administradores podem alterar outro administrador.', 403, null, 'ROLE_FORBIDDEN');
      }
      if (nextRole === 'ADMIN') {
        await dbClient.query('ROLLBACK');
        return sendError(res, 'Apenas administradores podem atribuir o papel Administrador.', 403, null, 'ROLE_FORBIDDEN');
      }
    }

    if (target.role === 'ADMIN' && target.is_active && (nextRole !== 'ADMIN' || !nextActive)) {
      const adminsRes = await dbClient.query(
        "SELECT COUNT(*)::int AS total FROM users WHERE role = 'ADMIN' AND is_active = true AND id <> $1",
        [userId]
      );
      if ((adminsRes.rows[0]?.total || 0) < 1) {
        await dbClient.query('ROLLBACK');
        return sendError(res, 'A plataforma precisa manter pelo menos um administrador ativo.', 400);
      }
    }

    const updated = await dbClient.query(
      `UPDATE users
       SET full_name = $1,
           role = $2,
           is_active = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, full_name, email, role, is_active`,
      [fullName ?? target.full_name, nextRole, nextActive, userId]
    );

    let revokedSessions = 0;
    if (!nextActive || nextRole !== target.role) {
      const del = await dbClient.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      revokedSessions = del.rowCount || 0;
    }

    if (deptIds !== undefined) {
      const stateRes = await dbClient.query(
        'SELECT data FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
        [clientId]
      );
      if (stateRes.rows.length && Array.isArray(stateRes.rows[0].data?.users)) {
        const stateData = stateRes.rows[0].data;
        const member = stateData.users.find((u) => String(u.id) === String(userId));
        if (member) {
          member.deptIds = deptIds;
          member.name = updated.rows[0].full_name;
          member.status = updated.rows[0].is_active ? 'ativo' : 'inativo';
          await dbClient.query(
            'UPDATE compliance_client_state SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW() WHERE client_id = $1',
            [clientId, JSON.stringify(stateData), req.user.id]
          );
        }
      }
    }

    await dbClient.query('COMMIT');

    await auditService.recordAudit({
      req,
      clientId,
      module: 'usuarios',
      action: !nextActive && target.is_active ? 'user_deactivated' : (nextActive && !target.is_active ? 'user_reactivated' : 'user_updated'),
      resourceType: 'user',
      resourceId: userId,
      metadata: {
        email: target.email,
        previousRole: target.role,
        newRole: nextRole,
        previousActive: target.is_active,
        newActive: nextActive,
        revokedSessions,
      },
    });

    return sendSuccess(res, { user: updated.rows[0], revokedSessions });
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    console.error('[ComplianceController:updateClientUser]', err);
    return sendError(res, 'Erro ao atualizar usuário.', 500);
  } finally {
    dbClient.release();
  }
}

async function resendUserAccess(req, res) {
  const { clientId, userId } = req.params;
  if (!isValidUuid(userId)) return sendError(res, 'ID de usuário inválido.', 400);
  try {
    const targetRes = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.is_active, c.nome AS company_name
       FROM users u
       JOIN user_clients uc ON uc.user_id = u.id
       JOIN clients c ON c.id = uc.client_id
       WHERE u.id = $1 AND uc.client_id = $2
       LIMIT 1`,
      [userId, clientId]
    );
    if (!targetRes.rows.length) return sendError(res, 'Usuário não encontrado neste cliente.', 404);
    const target = targetRes.rows[0];
    if (!target.is_active) return sendError(res, 'Reative o usuário antes de reenviar as instruções de acesso.', 400);

    const token = generateToken();
    await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [target.id]);
    await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + interval '7 days')`,
      [target.id, hashToken(token)]
    );

    const inviteUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await emailService.sendInviteEmail(target.email, inviteUrl, {
      companyName: target.company_name,
      role: target.role,
      inviterName: req.user?.full_name || 'Administrador',
    });

    await auditService.recordAudit({
      req,
      clientId,
      module: 'usuarios',
      action: 'user_access_resent',
      resourceType: 'user',
      resourceId: target.id,
      metadata: { email: target.email },
    });

    return sendSuccess(res, { sent: true, email: target.email });
  } catch (err) {
    console.error('[ComplianceController:resendUserAccess]', err);
    return sendError(res, 'Falha ao enviar instruções de acesso por e-mail.', 502);
  }
}

async function getSmtpConfig(req, res) {
  try {
    const { clientId } = req.params;
    const smtp = await smtpConfigService.getClientSmtpPublic(clientId);
    return sendSuccess(res, smtp);
  } catch (err) {
    console.error('[ComplianceController:getSmtpConfig]', err);
    return sendError(res, 'Erro ao carregar configuração SMTP.', 500);
  }
}

async function saveSmtpConfig(req, res) {
  try {
    const { clientId } = req.params;
    const saved = await smtpConfigService.saveClientSmtp(clientId, req.body || {});
    await auditService.recordAudit({
      req,
      clientId,
      module: 'smtp',
      action: 'smtp_config_updated',
      resourceType: 'client_smtp',
      resourceId: clientId,
      metadata: { enabled: saved.enabled, host: saved.host, port: saved.port },
    });
    return sendSuccess(res, saved, 'Configuração SMTP salva com segurança.');
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status);
    console.error('[ComplianceController:saveSmtpConfig]', err);
    return sendError(res, 'Erro ao salvar configuração SMTP.', 500);
  }
}

async function uploadFile(req, res) {
  try {
    const { clientId } = req.params;
    const folder = req.body.folder || 'documents';

    let fileBuffer;
    let fileSize;
    let filename;
    let providedMimeType = 'application/octet-stream';

    if (req.file) {
      fileSize = req.file.size;
      filename = req.file.originalname;
      providedMimeType = req.file.mimetype || providedMimeType;
    } else if (req.body.base64) {
      const match = String(req.body.base64).match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        providedMimeType = match[1];
        fileBuffer = Buffer.from(match[2], 'base64');
      } else {
        fileBuffer = Buffer.from(String(req.body.base64), 'base64');
      }
      filename = req.body.filename || `anexo_${Date.now()}.bin`;
      fileSize = fileBuffer.length;
    } else {
      return sendError(res, 'Nenhum arquivo enviado. Envie multipart com "file" ou JSON com "base64".', 400);
    }

    if (!fileSize) return sendError(res, 'O arquivo enviado está vazio.', 400);
    if (fileSize > MAX_UPLOAD_BYTES) return sendError(res, 'O arquivo deve ter até 50 MB.', 400);

    // Valida extensão, MIME e magic bytes reais do arquivo
    const validation = await validateUploadedFile({
      filename,
      providedMimeType,
      filePath: req.file?.path || null,
      buffer: fileBuffer || null,
    });
    if (!validation.valid) {
      return sendError(res, validation.error, 415, null, 'UNSUPPORTED_MEDIA_TYPE');
    }
    const mimeType = validation.contentType;

    const key = gerarChaveCompliance({ clientId, folder, nomeArquivo: filename });
    const metadata = {
      'original-filename': encodeURIComponent(filename),
      'uploaded-by': encodeURIComponent(String(req.user?.id || 'logan-compliance')),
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

    await auditService.recordAudit({
      req,
      clientId,
      module: 'arquivos',
      action: 'file_uploaded',
      resourceType: 'storage_object',
      resourceId: key,
      metadata: { filename, size: fileSize, contentType: mimeType, folder },
    });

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
    return sendError(res, 'Falha ao salvar arquivo no armazenamento.', 500);
  }
}

async function getFile(req, res) {
  try {
    const { clientId } = req.params;
    const key = req.params.key;
    if (!key) return sendError(res, 'Chave do arquivo não fornecida.', 400);

    const cliClean = sanitizarNome(clientId);
    const expectedPrefix = `compliance/${cliClean}/`;
    if (!key.startsWith(expectedPrefix) || key.includes('..') || key.includes('\\')) {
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

    const rawType = String(result.ContentType || 'application/octet-stream');
    const baseType = rawType.split(';')[0].trim().toLowerCase();
    const ext = path.extname(key).toLowerCase();
    const isDangerous = DANGEROUS_MIME_PATTERN.test(rawType) || ['.html', '.htm', '.svg', '.xhtml', '.xml', '.js', '.mjs'].includes(ext);
    const isSafeInline = !isDangerous && SAFE_INLINE_CONTENT_TYPES.has(baseType);

    const safeFileName = sanitizarNome(path.basename(key));
    res.setHeader('Content-Type', isDangerous ? 'application/octet-stream' : rawType);
    if (result.ContentLength != null) res.setHeader('Content-Length', result.ContentLength);
    if (result.LastModified) res.setHeader('Last-Modified', new Date(result.LastModified).toUTCString());
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader(
      'Content-Disposition',
      isSafeInline ? `inline; filename="${safeFileName}"` : `attachment; filename="${safeFileName}"`
    );
    result.Body.pipe(res);
  } catch (err) {
    if (err.code === 'ENOENT' || err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
      return sendError(res, 'Arquivo não encontrado no armazenamento.', 404);
    }
    console.error('[ComplianceController:getFile]', err);
    return sendError(res, 'Erro ao recuperar arquivo do armazenamento.', 500);
  }
}

async function deleteFile(req, res) {
  try {
    const { clientId } = req.params;
    const key = req.params.key;
    if (!key) return sendError(res, 'Chave do arquivo não fornecida.', 400);

    const cliClean = sanitizarNome(clientId);
    const expectedPrefix = `compliance/${cliClean}/`;
    if (!key.startsWith(expectedPrefix) || key.includes('..') || key.includes('\\')) {
      return sendError(res, 'Acesso não autorizado a este arquivo.', 403);
    }

    await storageService.deleteObject(key);
    await auditService.recordAudit({
      req,
      clientId,
      module: 'arquivos',
      action: 'file_deleted',
      resourceType: 'storage_object',
      resourceId: key,
    });
    return sendSuccess(res, { deleted: true, key });
  } catch (err) {
    console.error('[ComplianceController:deleteFile]', err);
    return sendError(res, 'Falha ao remover arquivo do armazenamento.', 500);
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
    return sendError(res, 'Falha ao listar arquivos.', 500);
  }
}

async function testEmail(req, res) {
  try {
    const { clientId } = req.params;
    const { to, customSmtp } = req.body || {};
    if (!to || typeof to !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to.trim())) {
      return sendError(res, 'E-mail de destino inválido.', 400);
    }

    let effectiveSmtp = null;
    if (customSmtp && customSmtp.enabled) {
      await assertSafeExternalHost(customSmtp.host, 'Host SMTP');
      const stored = await smtpConfigService.getClientSmtpSecret(clientId);
      effectiveSmtp = {
        ...customSmtp,
        password: customSmtp.password || stored?.password || '',
      };
    } else if (customSmtp === undefined) {
      const stored = await smtpConfigService.getClientSmtpSecret(clientId);
      if (stored?.enabled && stored.host) {
        await assertSafeExternalHost(stored.host, 'Host SMTP');
        effectiveSmtp = stored;
      }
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
            <strong>Ambiente:</strong> Produção (Logan Compliance)
          </div>
          <p style="color: #64748b; font-size: 12px; margin-top: 24px;">
            Mensagem automática gerada pela plataforma Logan Compliance.
          </p>
        </div>
      `,
      text: 'Este é um e-mail de teste confirmando que o envio de e-mails do módulo Compliance está operacional com sucesso!',
      customSmtp: effectiveSmtp,
    });

    await auditService.recordAudit({
      req,
      clientId,
      module: 'smtp',
      action: 'smtp_test_sent',
      resourceType: 'client_smtp',
      resourceId: clientId,
      metadata: { to: to.trim(), custom: Boolean(effectiveSmtp) },
    });

    return sendSuccess(res, result);
  } catch (err) {
    if (err.status) return sendError(res, err.message, err.status);
    console.error('[ComplianceController:testEmail]', err);
    return sendError(res, 'Falha ao enviar e-mail de teste. Verifique as configurações SMTP.', 502);
  }
}

module.exports = {
  getState,
  saveState,
  patchState,
  acknowledgeDocument,
  listDocumentRevisions,
  completeTask,
  submitTraining,
  deliverDelegation,
  listAuditLogs,
  sendInvite,
  updateClientUser,
  resendUserAccess,
  getSmtpConfig,
  saveSmtpConfig,
  resetState,
  uploadFile,
  getFile,
  deleteFile,
  listFiles,
  testEmail,
};
