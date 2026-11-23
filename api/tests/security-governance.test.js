const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.ENCRYPTION_KEY = 'a'.repeat(64);

const urlSafety = require('../src/services/urlSafetyService');
const cryptoService = require('../src/services/cryptoService');
const auth = require('../src/middlewares/auth');
const clientAccess = require('../src/middlewares/clientAccess');
const inviteService = require('../src/services/inviteService');
const complianceService = require('../src/services/complianceService');
const fileValidation = require('../src/services/fileValidationService');
const { encryptBackup, decryptBackup } = require('../scripts/backup-db-to-r2');

test('env.js deve falhar em produção sem ENCRYPTION_KEY', () => {
  const envPath = path.resolve(__dirname, '../src/config/env.js');
  assert.throws(() => {
    execFileSync(process.execPath, ['-e', `require(${JSON.stringify(envPath)})`], {
      env: { NODE_ENV: 'production' },
      stdio: 'pipe',
    });
  });
});

test('urlSafetyService bloqueia URLs e hosts internos/privados (SSRF)', async () => {
  const blockedUrls = [
    'http://127.0.0.1:8080/test',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.1/admin',
    'http://172.18.0.1:9098',
    'http://192.168.0.10',
    'http://localhost:3100',
    'http://compliance-db:5432',
    'http://gestor-api:3000',
    'file:///etc/passwd',
    'https://user:pass@api.openai.com/v1',
  ];
  for (const url of blockedUrls) {
    await assert.rejects(() => urlSafety.assertSafeExternalUrl(url), /inválid|interno|protocolo|credenciais/i);
  }

  const blockedHosts = ['localhost', '127.0.0.1', '10.1.2.3', '172.18.0.1', '192.168.1.5', '::1', 'redis', 'compliance-db'];
  for (const host of blockedHosts) {
    await assert.rejects(() => urlSafety.assertSafeExternalHost(host), /inválid|interno/i);
  }
});

test('fileValidationService valida magic bytes e bloqueia HTML/SVG disfarçados', async () => {
  const validPdf = await fileValidation.validateUploadedFile({
    filename: 'politica.pdf',
    providedMimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7\n1 0 obj\n'),
  });
  assert.equal(validPdf.valid, true);

  // HTML renomeado para .pdf deve ser bloqueado pelos magic bytes
  const fakePdf = await fileValidation.validateUploadedFile({
    filename: 'ataque.pdf',
    providedMimeType: 'application/pdf',
    buffer: Buffer.from('<!DOCTYPE html><script>alert(1)</script>'),
  });
  assert.equal(fakePdf.valid, false);

  // SVG renomeado para .txt deve ser bloqueado
  const fakeTxt = await fileValidation.validateUploadedFile({
    filename: 'payload.txt',
    providedMimeType: 'text/plain',
    buffer: Buffer.from('<svg onload=alert(1)>'),
  });
  assert.equal(fakeTxt.valid, false);

  // Extensão HTML/SVG bloqueada diretamente
  const htmlFile = await fileValidation.validateUploadedFile({
    filename: 'xss.html',
    providedMimeType: 'text/html',
    buffer: Buffer.from('<html></html>'),
  });
  assert.equal(htmlFile.valid, false);
});

test('cryptoService usa IV de 12 bytes e mantém compatibilidade com IV legado de 16 bytes', () => {
  const secret = 'sk-test-super-secret-value';
  const enc = cryptoService.encryptText(secret);
  assert.equal(Buffer.from(enc.iv, 'hex').length, 12);
  assert.equal(cryptoService.decryptText(enc.encrypted, enc.iv, enc.authTag), secret);

  const legacyIv = crypto.randomBytes(16);
  const key = require('../src/config/env').encryptionKey;
  const cipher = crypto.createCipheriv('aes-256-gcm', key, legacyIv);
  let legacyEnc = cipher.update(secret, 'utf8', 'hex');
  legacyEnc += cipher.final('hex');
  const legacyTag = cipher.getAuthTag().toString('hex');
  assert.equal(cryptoService.decryptText(legacyEnc, legacyIv.toString('hex'), legacyTag), secret);
});

test('auth.js valida timingSafeStringEqual, UUID, loginGuard compatível com NAT e rateLimiter', () => {
  assert.equal(auth.timingSafeStringEqual('token-123', 'token-123'), true);
  assert.equal(auth.timingSafeStringEqual('token-123', 'token-124'), false);
  assert.equal(auth.isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(auth.isValidUuid('not-a-uuid'), false);

  assert.equal(auth.validatePasswordStrength('fraca').valid, false);
  assert.equal(auth.validatePasswordStrength('Forte@2026!').valid, true);

  // Login failure guard: bloqueia apenas o e-mail que falhou 5x, sem bloquear outro usuário no mesmo IP corporativo (NAT)
  const guard = auth.createLoginFailureGuard({ maxFailures: 3, windowMs: 60000 });
  guard.recordFailure('joao@empresa.com', '200.1.1.1');
  guard.recordFailure('joao@empresa.com', '200.1.1.1');
  guard.recordFailure('joao@empresa.com', '200.1.1.1');
  assert.equal(guard.isBlocked('joao@empresa.com', '200.1.1.1').blocked, true);
  assert.equal(guard.isBlocked('maria@empresa.com', '200.1.1.1').blocked, false);
  guard.clearFailures('joao@empresa.com', '200.1.1.1');
  assert.equal(guard.isBlocked('joao@empresa.com', '200.1.1.1').blocked, false);
});

test('clientAccess.requireRole bloqueia papéis não autorizados', () => {
  const mw = clientAccess.requireRole('ADMIN', 'GESTOR');
  let blockedStatus = null;
  mw({ user: { id: 'u1', role: 'USER' } }, { status(c) { blockedStatus = c; return { json() {} }; } }, () => {
    assert.fail('USER não deve passar');
  });
  assert.equal(blockedStatus, 403);
});

test('inviteService bloqueia escalação de privilégio para ADMIN', async () => {
  await assert.rejects(
    () => inviteService.inviteUser({ clientId: 'c1', email: 'atacante@teste.com', roleLabel: 'Administrador', inviterRole: 'GESTOR' }),
    (err) => err.status === 403
  );
  await assert.rejects(
    () => inviteService.inviteUser({ clientId: 'c1', email: 'atacante@teste.com', roleLabel: 'Usuário', inviterRole: 'USER' }),
    (err) => err.status === 403
  );
});

test('complianceService aplica redação (gabarito/SMTP/complaints), RBAC, ISO §7.5 e hashes por seção', () => {
  const base = {
    company: { name: 'Empresa X', smtp: { enabled: true, host: 'smtp.x.com', port: '587', user: 'u', password: '', from: 'a@x.com' } },
    complaints: [{ id: 'rc1', title: 'Reclamação confidencial' }],
    complaintConfig: { ownerId: 'owner-1', slaDays: 10 },
    documents: [{ id: 'd1', code: 'POL-001', title: 'Política de Segurança', status: 'Em Aprovação', version: 1, content: 'Conteúdo v1' }],
    approvalFlows: [{ id: 'af1', name: 'Fluxo', steps: [{ id: 's1', name: 'Aprovação', approverId: 'approver-1' }] }],
    trainings: [{ id: 'tr1', title: 'ISO 27001', questions: [{ id: 'q1', text: 'P1', options: ['A', 'B'], correct: 1 }], assignments: [] }],
    audits: [],
    tasks: [],
    log: [{ id: 'l1', action: 'Evento inicial' }],
  };

  // USER não vê SMTP, complaints nem gabarito (q.correct)
  const forUser = complianceService.redactStateForRole(base, { id: 'u-comum', role: 'USER' });
  assert.equal(forUser.company.smtp.host, '');
  assert.equal(forUser.complaints.length, 0);
  assert.equal('correct' in forUser.trainings[0].questions[0], false);

  // USER não pode alterar company
  assert.throws(() => {
    complianceService.enforceStateWriteGovernance({
      existingData: base,
      incomingData: { ...forUser, company: { ...forUser.company, name: 'Alterada' } },
      user: { id: 'u-comum', role: 'USER' },
    });
  }, (err) => err.status === 403);

  // Publicação gera pendingRevisions normalizada com SHA-256 (sem inchar JSONB com contentSnapshot)
  const published = complianceService.enforceStateWriteGovernance({
    existingData: base,
    incomingData: { ...base, documents: [{ ...base.documents[0], status: 'Publicado' }] },
    user: { id: 'g1', full_name: 'Maria Gestora', role: 'GESTOR' },
  });
  assert.equal(published.merged.documents[0].approvedBy, 'Maria Gestora');
  assert.equal(published.pendingRevisions.length, 1);
  assert.equal(published.pendingRevisions[0].contentSha256.length, 64);

  // Nova revisão extrai snapshot para pendingRevisions (tabela document_revisions) sem guardar texto no JSONB
  const revised = complianceService.enforceStateWriteGovernance({
    existingData: published.merged,
    incomingData: { ...published.merged, documents: [{ ...published.merged.documents[0], status: 'Rascunho', version: 2, content: 'Conteúdo v2' }] },
    user: { id: 'g1', full_name: 'Maria Gestora', role: 'GESTOR' },
  });
  assert.equal(revised.pendingRevisions.length, 1);
  assert.equal(revised.pendingRevisions[0].contentSnapshot, 'Conteúdo v1');
  assert.equal('contentSnapshot' in revised.merged.documents[0].revisionHistory[1], false);

  // computeSectionHashes detecta mudança apenas na seção alterada
  const h1 = complianceService.computeSectionHashes(base);
  const h2 = complianceService.computeSectionHashes({ ...base, tasks: [{ id: 't1' }] });
  assert.equal(h1.documents, h2.documents);
  assert.notEqual(h1.tasks, h2.tasks);
});

test('backup-db-to-r2 criptografa, descriptografa e detecta adulteração (AES-256-GCM)', () => {
  const dump = Buffer.from('CREATE TABLE test (id int);\nINSERT INTO test VALUES (1);\n');
  const encrypted = encryptBackup(dump);
  assert.equal(decryptBackup(encrypted).toString('utf8'), dump.toString('utf8'));

  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptBackup(tampered));
});
