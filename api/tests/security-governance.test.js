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

test('cryptoService usa IV de 12 bytes e mantém compatibilidade com IV legado de 16 bytes', () => {
  const secret = 'sk-test-super-secret-value';
  const enc = cryptoService.encryptText(secret);
  assert.equal(Buffer.from(enc.iv, 'hex').length, 12);
  assert.equal(cryptoService.decryptText(enc.encrypted, enc.iv, enc.authTag), secret);

  // Compatibilidade com IV legado de 16 bytes
  const legacyIv = crypto.randomBytes(16);
  const key = require('../src/config/env').encryptionKey;
  const cipher = crypto.createCipheriv('aes-256-gcm', key, legacyIv);
  let legacyEnc = cipher.update(secret, 'utf8', 'hex');
  legacyEnc += cipher.final('hex');
  const legacyTag = cipher.getAuthTag().toString('hex');
  assert.equal(cryptoService.decryptText(legacyEnc, legacyIv.toString('hex'), legacyTag), secret);
});

test('auth.js valida timingSafeStringEqual, política de senha forte e rateLimiter', () => {
  assert.equal(auth.timingSafeStringEqual('token-123', 'token-123'), true);
  assert.equal(auth.timingSafeStringEqual('token-123', 'token-124'), false);
  assert.equal(auth.timingSafeStringEqual('token-123', 'token-1234'), false);
  assert.equal(auth.timingSafeStringEqual(undefined, 'token-123'), false);

  assert.equal(auth.validatePasswordStrength('fraca').valid, false);
  assert.equal(auth.validatePasswordStrength('SemEspecial123').valid, false);
  assert.equal(auth.validatePasswordStrength('Forte@2026!').valid, true);

  const limiter = auth.rateLimiter({ maxAttempts: 2, windowMs: 60000, maxBuckets: 2 });
  let statusCode = 200;
  const makeRes = () => ({
    status(code) { statusCode = code; return { json() {} }; },
  });
  let nextCount = 0;
  limiter({ ip: '1.1.1.1' }, makeRes(), () => { nextCount += 1; });
  limiter({ ip: '1.1.1.1' }, makeRes(), () => { nextCount += 1; });
  limiter({ ip: '1.1.1.1' }, makeRes(), () => { nextCount += 1; });
  assert.equal(nextCount, 2);
  assert.equal(statusCode, 429);
});

test('clientAccess.requireRole bloqueia papéis não autorizados', () => {
  const mw = clientAccess.requireRole('ADMIN', 'GESTOR');
  let blockedStatus = null;
  mw({ user: { id: 'u1', role: 'USER' } }, { status(c) { blockedStatus = c; return { json() {} }; } }, () => {
    assert.fail('USER não deve passar');
  });
  assert.equal(blockedStatus, 403);

  let passed = false;
  mw({ user: { id: 'u2', role: 'GESTOR' } }, { status() { assert.fail('GESTOR deve passar'); } }, () => {
    passed = true;
  });
  assert.equal(passed, true);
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
  await assert.rejects(
    () => inviteService.inviteUser({ clientId: 'c1', email: 'atacante@teste.com', roleLabel: 'Auditor', inviterRole: 'AUDITOR' }),
    (err) => err.status === 403
  );
});

test('complianceService aplica redação confidencial, RBAC de escrita, log imutável e aprovação ISO §7.5', () => {
  const base = {
    company: { name: 'Empresa X', smtp: { enabled: true, host: 'smtp.x.com', port: '587', user: 'u', password: '', from: 'a@x.com' } },
    complaints: [{ id: 'rc1', title: 'Reclamação confidencial' }],
    complaintConfig: { ownerId: 'owner-1', slaDays: 10 },
    documents: [{ id: 'd1', title: 'Política de Segurança', status: 'Em Aprovação', version: 1, content: 'Conteúdo v1' }],
    approvalFlows: [{ id: 'af1', name: 'Fluxo', steps: [{ id: 's1', name: 'Aprovação', approverId: 'approver-1' }] }],
    audits: [],
    tasks: [],
    log: [{ id: 'l1', action: 'Evento inicial' }],
  };

  // Leitura redigida para USER comum
  const forUser = complianceService.redactStateForRole(base, { id: 'u-comum', role: 'USER' });
  assert.equal(forUser.company.smtp.host, '');
  assert.equal(forUser.complaints.length, 0);

  // USER comum não pode alterar company nem documentos
  assert.throws(() => {
    complianceService.enforceStateWriteGovernance({
      existingData: base,
      incomingData: { ...forUser, company: { ...forUser.company, name: 'Alterada' } },
      user: { id: 'u-comum', role: 'USER' },
    });
  }, (err) => err.status === 403);

  // AUDITOR não pode alterar documents
  assert.throws(() => {
    complianceService.enforceStateWriteGovernance({
      existingData: base,
      incomingData: { ...base, documents: [] },
      user: { id: 'aud-1', role: 'AUDITOR' },
    });
  }, (err) => err.status === 403);

  // USER comum pode atualizar tasks sem apagar complaints ocultas nem log existente
  const savedByUser = complianceService.enforceStateWriteGovernance({
    existingData: base,
    incomingData: { ...forUser, tasks: [{ id: 't1', title: 'Tarefa' }], log: [] },
    user: { id: 'u-comum', role: 'USER' },
  });
  assert.equal(savedByUser.merged.complaints.length, 1);
  assert.equal(savedByUser.merged.log.length, 1);

  // Publicação de documento por GESTOR gera carimbo de autoria e histórico de revisão
  const published = complianceService.enforceStateWriteGovernance({
    existingData: base,
    incomingData: { ...base, documents: [{ ...base.documents[0], status: 'Publicado' }] },
    user: { id: 'g1', full_name: 'Maria Gestora', role: 'GESTOR' },
  });
  assert.equal(published.merged.documents[0].approvedBy, 'Maria Gestora');
  assert.equal(published.merged.documents[0].revisionHistory.length, 1);

  // Nova revisão preserva snapshot do conteúdo publicado anterior
  const revised = complianceService.enforceStateWriteGovernance({
    existingData: published.merged,
    incomingData: { ...published.merged, documents: [{ ...published.merged.documents[0], status: 'Rascunho', version: 2, content: 'Conteúdo v2' }] },
    user: { id: 'g1', full_name: 'Maria Gestora', role: 'GESTOR' },
  });
  assert.equal(revised.merged.documents[0].revisionHistory.length, 2);
  assert.equal(revised.merged.documents[0].revisionHistory[1].contentSnapshot, 'Conteúdo v1');
});

test('backup-db-to-r2 criptografa, descriptografa e detecta adulteração (AES-256-GCM)', () => {
  const dump = Buffer.from('CREATE TABLE test (id int);\nINSERT INTO test VALUES (1);\n');
  const encrypted = encryptBackup(dump);
  assert.equal(decryptBackup(encrypted).toString('utf8'), dump.toString('utf8'));

  // Adulteração de 1 byte deve falhar na verificação do authTag GCM
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptBackup(tampered));
});
