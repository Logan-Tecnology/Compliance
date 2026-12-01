const crypto = require('crypto');
const pool = require('../config/database');
const smtpConfigService = require('./smtpConfigService');
const { normalizeRole } = require('../middlewares/clientAccess');

const DEFAULT_DOC_SECTIONS = [
  { name: 'Painel de controle (código, versão, aprovação)', on: true, locked: true },
  { name: 'Histórico de revisões', on: true, locked: true },
  { name: 'Objetivo', on: true },
  { name: 'Abrangência', on: true },
  { name: 'Responsabilidades', on: true },
  { name: 'Diretrizes / Conteúdo Principal', on: true },
  { name: 'Documentos Relacionados', on: true },
  { name: 'Vigência e Revisão', on: true },
  { name: 'Assinaturas de Aprovação', on: true },
];

const MAX_INLINE_LOG_ENTRIES = 500;
const AUDITOR_ALLOWED_KEYS = new Set(['audits', 'actionPlans', 'notifications', 'log']);
const USER_ALLOWED_KEYS = new Set(['tasks', 'trainings', 'delegations', 'sgiItems', 'complaints', 'notifications', 'log']);

function httpError(message, status, code = 'FORBIDDEN', details = null) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function stableJson(value) {
  return JSON.stringify(value === undefined ? null : value);
}

function hashSectionValue(value) {
  return crypto.createHash('sha256').update(stableJson(value)).digest('hex').slice(0, 24);
}

function computeSectionHashes(data) {
  const hashes = {};
  if (!data || typeof data !== 'object') return hashes;
  for (const key of Object.keys(data)) {
    hashes[key] = hashSectionValue(data[key]);
  }
  return hashes;
}

async function scrubSensitiveFieldsFromState(clientId, data) {
  if (!data || typeof data !== 'object') return false;
  let changed = false;

  if (data.company && data.company.smtp && typeof data.company.smtp === 'object') {
    if (typeof data.company.smtp.password === 'string' && data.company.smtp.password.length > 0) {
      await smtpConfigService.migrateLegacySmtpIfNeeded(clientId, data.company.smtp);
      data.company.smtp.password = '';
      changed = true;
    }
  }

  if (Array.isArray(data.users)) {
    for (const u of data.users) {
      if (u && typeof u === 'object' && 'password' in u) {
        delete u.password;
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * Filtra/redige dados confidenciais antes de retornar o estado ao navegador:
 * - USER/AUDITOR não veem credenciais/host SMTP
 * - USER comum não vê reclamações confidenciais de terceiros (salvo Dono do Processo)
 * - USER comum não recebe o gabarito (`q.correct`) das questões de treinamento (impede fraude via DevTools)
 */
function redactStateForRole(rawData, user) {
  if (!rawData || typeof rawData !== 'object') return rawData;
  const role = normalizeRole(user?.role);
  if (role === 'ADMIN' || role === 'GESTOR') return rawData;

  const clone = structuredClone(rawData);

  if (clone.company && clone.company.smtp) {
    clone.company.smtp = {
      enabled: Boolean(clone.company.smtp.enabled),
      host: '',
      port: '587',
      security: 'STARTTLS (porta 587)',
      user: '',
      password: '',
      from: '',
    };
  }

  if (role === 'USER') {
    const isComplaintOwner = Boolean(clone.complaintConfig?.ownerId && String(clone.complaintConfig.ownerId) === String(user?.id));
    if (!isComplaintOwner && Array.isArray(clone.complaints)) {
      clone.complaints = [];
    }
    if (Array.isArray(clone.trainings)) {
      clone.trainings = clone.trainings.map((t) => ({
        ...t,
        questions: Array.isArray(t.questions)
          ? t.questions.map((q) => {
              const { correct: _hiddenCorrect, explanation: _hiddenExplanation, ...safeQuestion } = q || {};
              return safeQuestion;
            })
          : [],
      }));
    }
  }

  return clone;
}

/**
 * Aplica governança RBAC, proteção de histórico de auditoria e controle de aprovação documental (ISO §7.5).
 * Extrai snapshots pesados de revisões documentais para gravação normalizada em `document_revisions`.
 */
function enforceStateWriteGovernance({ existingData, incomingData, user }) {
  const role = normalizeRole(user?.role);
  const existing = existingData && typeof existingData === 'object' ? existingData : null;
  const next = structuredClone(incomingData);
  const pendingRevisions = [];

  if (!existing) {
    if (role !== 'ADMIN' && role !== 'GESTOR') {
      throw httpError('Apenas administradores e gestores podem inicializar o estado do SGI.', 403, 'ROLE_FORBIDDEN');
    }
    return { merged: next, changedKeys: Object.keys(next), pendingRevisions };
  }

  // Preserva campos redigidos no GET para que salvamentos de USER/AUDITOR não apaguem dados ocultos
  if (role === 'USER' || role === 'AUDITOR') {
    if (existing.company?.smtp && next.company) {
      next.company.smtp = structuredClone(existing.company.smtp);
    }
  }
  if (role === 'USER') {
    const isComplaintOwner = Boolean(existing.complaintConfig?.ownerId && String(existing.complaintConfig.ownerId) === String(user?.id));
    if (!isComplaintOwner) {
      const existingComplaints = Array.isArray(existing.complaints) ? existing.complaints : [];
      const existingIds = new Set(existingComplaints.map((c) => c?.id));
      const newOnes = (Array.isArray(next.complaints) ? next.complaints : []).filter((c) => c && !existingIds.has(c.id));
      next.complaints = [...newOnes, ...existingComplaints];
    }
    // Restaura gabaritos ocultados em trainings.questions se USER enviar trainings
    if (Array.isArray(existing.trainings) && Array.isArray(next.trainings)) {
      const existingById = new Map(existing.trainings.map((t) => [t.id, t]));
      next.trainings = next.trainings.map((t) => {
        const prevT = existingById.get(t.id);
        if (!prevT) return t;
        return { ...t, questions: structuredClone(prevT.questions || []) };
      });
    }
  }

  const allKeys = new Set([...Object.keys(existing), ...Object.keys(next)]);
  const changedKeys = [];
  for (const key of allKeys) {
    if (stableJson(existing[key]) !== stableJson(next[key])) {
      changedKeys.push(key);
    }
  }

  if (role === 'AUDITOR') {
    const forbidden = changedKeys.filter((k) => !AUDITOR_ALLOWED_KEYS.has(k));
    if (forbidden.length > 0) {
      throw httpError(
        `Perfil Auditor não tem permissão para alterar: ${forbidden.join(', ')}.`,
        403,
        'ROLE_FORBIDDEN',
        { forbiddenKeys: forbidden }
      );
    }
  } else if (role === 'USER') {
    const forbidden = changedKeys.filter((k) => !USER_ALLOWED_KEYS.has(k));
    if (forbidden.length > 0) {
      throw httpError(
        `Perfil Usuário não tem permissão para alterar: ${forbidden.join(', ')}.`,
        403,
        'ROLE_FORBIDDEN',
        { forbiddenKeys: forbidden }
      );
    }
  }

  // Preserva histórico operacional no JSONB (mantendo no máximo os 500 mais recentes; trilha completa vive em audit_logs)
  if (Array.isArray(existing.log) && existing.log.length > 0) {
    const nextLog = Array.isArray(next.log) ? next.log : [];
    const nextIds = new Set(nextLog.map((entry) => entry?.id).filter(Boolean));
    const missingOldEntries = existing.log.filter((entry) => entry?.id && !nextIds.has(entry.id));
    if (missingOldEntries.length > 0) {
      next.log = [...nextLog, ...missingOldEntries];
    }
  }
  if (Array.isArray(next.log) && next.log.length > MAX_INLINE_LOG_ENTRIES) {
    next.log = next.log.slice(0, MAX_INLINE_LOG_ENTRIES);
  }

  // Controle de aprovação documental e histórico de revisões (ISO §7.5)
  if (Array.isArray(next.documents)) {
    const existingDocsById = new Map(
      (Array.isArray(existing.documents) ? existing.documents : []).map((doc) => [doc.id, doc])
    );
    const configuredApproverIds = new Set();
    if (Array.isArray(existing.approvalFlows)) {
      for (const flow of existing.approvalFlows) {
        if (Array.isArray(flow?.steps)) {
          for (const step of flow.steps) {
            if (step?.approverId) configuredApproverIds.add(String(step.approverId));
          }
        }
      }
    }

    const canApproveDocuments = role === 'ADMIN' || role === 'GESTOR' || configuredApproverIds.has(String(user?.id));
    const nowIso = new Date().toISOString();

    for (const doc of next.documents) {
      if (!doc || typeof doc !== 'object') continue;
      const prev = existingDocsById.get(doc.id);

      if (doc.status === 'Publicado' && (!prev || prev.status !== 'Publicado')) {
        if (!canApproveDocuments) {
          throw httpError(
            'Apenas administradores, gestores ou aprovadores designados podem aprovar e publicar documentos.',
            403,
            'APPROVAL_FORBIDDEN'
          );
        }
        const contentStr = typeof doc.content === 'string' ? doc.content : '';
        const contentSha = crypto.createHash('sha256').update(contentStr).digest('hex');
        const history = Array.isArray(prev?.revisionHistory) ? [...prev.revisionHistory] : [];
        history.push({
          version: doc.version || 1,
          status: 'Publicado',
          approvedBy: user?.full_name || user?.email || 'Sistema',
          approvedById: user?.id || null,
          approvedAt: nowIso,
          title: doc.title || '',
          contentSha256: contentSha,
        });
        doc.approvedBy = user?.full_name || user?.email || 'Sistema';
        doc.approvedById = user?.id || null;
        doc.approvedAt = nowIso;
        doc.contentSha256 = contentSha;
        doc.revisionHistory = history.slice(-50);

        pendingRevisions.push({
          documentId: doc.id,
          documentCode: doc.code || null,
          version: doc.version || 1,
          status: 'Publicado',
          title: doc.title || '',
          contentSnapshot: contentStr,
          contentSha256: contentSha,
        });
      } else if (prev && prev.status === 'Publicado' && doc.status === 'Rascunho' && Number(doc.version) > Number(prev.version || 1)) {
        const prevContent = typeof prev.content === 'string' ? prev.content : '';
        const prevSha = crypto.createHash('sha256').update(prevContent).digest('hex');
        const history = Array.isArray(prev.revisionHistory) ? [...prev.revisionHistory] : [];
        // Armazena apenas metadados + hash no JSONB; o texto integral vai para a tabela normalizada document_revisions
        history.push({
          version: prev.version || 1,
          status: 'Arquivado (Nova Revisão)',
          archivedAt: nowIso,
          archivedBy: user?.full_name || user?.email || 'Sistema',
          title: prev.title || '',
          contentSha256: prevSha,
        });
        doc.revisionHistory = history.slice(-50);

        pendingRevisions.push({
          documentId: prev.id,
          documentCode: prev.code || null,
          version: prev.version || 1,
          status: 'Arquivado (Nova Revisão)',
          title: prev.title || '',
          contentSnapshot: prevContent,
          contentSha256: prevSha,
        });
      }
    }
  }

  return { merged: next, changedKeys, pendingRevisions };
}

async function persistDocumentRevisions(dbClient, clientId, revisions, user) {
  if (!Array.isArray(revisions) || revisions.length === 0) return;
  for (const rev of revisions) {
    await dbClient.query(
      `INSERT INTO document_revisions
         (client_id, document_id, document_code, version, status, title, content_snapshot, content_sha256, acted_by, acted_by_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        clientId,
        String(rev.documentId),
        rev.documentCode || null,
        Number(rev.version) || 1,
        String(rev.status || 'Publicado'),
        String(rev.title || ''),
        rev.contentSnapshot || null,
        rev.contentSha256 || null,
        user?.id || null,
        user?.full_name || user?.email || 'Sistema',
      ]
    );
  }
}

async function buildCleanStateFromDb(clientId) {
  const clientRes = await pool.query('SELECT id, nome, cnpj FROM clients WHERE id = $1', [clientId]);
  const client = clientRes.rows[0] || { nome: 'Empresa', cnpj: '' };

  const usersRes = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.position, u.is_active
     FROM users u
     JOIN user_clients uc ON uc.user_id = u.id
     WHERE uc.client_id = $1
     ORDER BY u.created_at`,
    [clientId]
  );
  const realUsers = usersRes.rows.map(u => ({
    id: String(u.id),
    name: u.full_name,
    email: u.email,
    role: u.role === 'ADMIN' ? 'Administrador' : (u.role === 'GESTOR' ? 'Gestor' : (u.role === 'AUDITOR' ? 'Auditor' : 'Usuário')),
    position: u.position || '',
    deptIds: [],
    status: u.is_active ? 'ativo' : 'inativo',
    createdAt: new Date().toISOString().slice(0, 10),
    lastActivity: new Date().toISOString().slice(0, 10),
  }));

  return {
    company: {
      name: client.nome || '',
      cnpj: (client.cnpj || '').replace(/\D/g, ''),
      phone: '',
      segment: '',
      size: '',
      address: '',
      city: '',
      state: '',
      scope: '',
      elaborator: { name: '', role: '', email: '' },
      approver: { name: '', role: '', email: '' },
      twoFactor: false,
      smtp: { enabled: false, host: '', port: '587', security: 'STARTTLS (porta 587)', user: '', password: '', from: '' },
      whiteLabel: { platformName: 'Logan Compliance', color: '#1e40af', logo: '/logo.png', favicon: '/favicon.png', domain: '' },
      alerts: [
        { key: 'doc', title: 'Documento prestes a vencer', desc: 'Alerta N dias antes da data de revisão de um documento publicado', label: 'Antecedência (dias)', value: 30, freq: 'Diário', on: true },
        { key: 'task', title: 'Tarefa em atraso', desc: 'Alerta quando uma tarefa passa N dias após o prazo sem ser concluída', label: 'Antecedência (dias)', value: 1, freq: 'Diário', on: true },
        { key: 'nc', title: 'NC sem plano de ação', desc: 'Alerta quando uma não conformidade fica N dias sem plano de ação definido', label: 'Antecedência (dias)', value: 7, freq: 'Diário', on: true },
        { key: 'training', title: 'Treinamento com baixa conclusão', desc: 'Alerta quando a taxa de conclusão de um treinamento cai abaixo de X%', label: 'Meta mínima (%)', value: 60, freq: 'Diário', on: true },
        { key: 'evidence', title: 'Ciclo de evidências encerrando', desc: 'Alerta N dias antes do prazo de encerramento de um ciclo de coleta', label: 'Antecedência (dias)', value: 7, freq: 'Diário', on: true },
        { key: 'conformity', title: 'Conformidade abaixo da meta', desc: 'Alerta quando o score geral de conformidade cai abaixo de X%', label: 'Meta mínima (%)', value: 80, freq: 'Diário', on: true },
      ],
      logoDocs: null,
    },
    activeNorms: [],
    departments: [],
    users: realUsers,
    delegations: [],
    sgiItems: [],
    privacy: [],
    dsarConfig: { ownerId: null, days: 15 },
    docTypes: [
      { id: 'dt-pol', name: 'Política', prefix: 'POL', icon: '🏛️', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-pro', name: 'Procedimento', prefix: 'PRO', icon: '📋', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-it', name: 'Instrução de Trabalho', prefix: 'IT', icon: '🔧', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-ni', name: 'Norma Interna', prefix: 'NI', icon: '📜', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-reg', name: 'Regimento', prefix: 'REG', icon: '📒', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-for', name: 'Formulário / Registro', prefix: 'FOR', icon: '📝', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-mr', name: 'Matriz de Risco', prefix: 'MR', icon: '⚠️', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
      { id: 'dt-pa', name: 'Plano de Ação', prefix: 'PA', icon: '🎯', numbering: '3', validityMonths: 12, color: '#6366f1', validated: true, seq: 1, sections: DEFAULT_DOC_SECTIONS },
    ],
    evidenceModels: [
      { id: 'em1', name: 'Foto de Equipamento', category: 'Registro Visual', norms: ['ISO 9001', 'ISO 14001'], icon: 'Camera', active: true, isDefault: true },
      { id: 'em2', name: 'Ata de Reunião', category: 'Registro de Decisão', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'MessageSquare', active: true, isDefault: true },
      { id: 'em3', name: 'Print de Sistema', category: 'Registro Visual', norms: ['ISO 27001'], icon: 'Monitor', active: true, isDefault: true },
      { id: 'em4', name: 'Checklist Físico', category: 'Verificação', norms: ['ISO 9001', 'ISO 14001'], icon: 'ClipboardList', active: true, isDefault: true },
      { id: 'em5', name: 'Relatório de Indicadores', category: 'Análise', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'BarChart3', active: true, isDefault: true },
      { id: 'em6', name: 'Declaração de Conformidade', category: 'Declaração', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'FileCheck', active: true, isDefault: true },
    ],
    approvalFlows: [],
    audits: [],
    documents: [],
    trainings: [],
    tasks: [],
    complaints: [],
    complaintConfig: { ownerId: null, slaDays: 10, publicForm: false },
    satisfactionOwnerId: null,
    improvements: [],
    suppliers: [],
    supplierOwnerId: null,
    interestedParties: [],
    ipOwner: { userId: null, assignedAt: null, due: null },
    actionPlans: [],
    log: [],
    notifications: [],
    journey: [
      { id: 1, title: 'Cadastro de Departamentos', short: 'Departamentos', route: '/compliance/departments', icon: '🏭', description: 'Estruture a organização cadastrando os departamentos e definindo os responsáveis de cada área.', checklist: [{ label: 'Departamentos cadastrados', done: false }, { label: 'Responsáveis definidos por departamento', done: false }], completed: false },
      { id: 2, title: 'Cadastro de Usuários e Vínculo de Responsável', short: 'Usuários', route: '/compliance/users', icon: '👥', description: 'Convide os colaboradores, atribua funções e vincule responsáveis a cada departamento.', checklist: [{ label: 'Usuários convidados e com acesso ativo', done: false }, { label: 'Responsáveis vinculados a cada departamento', done: false }, { label: 'Funções e permissões revisadas', done: false }], completed: false },
      { id: 3, title: 'Definição e Aprovação dos Documentos do SGI', short: 'Documentos', route: '/compliance/documents', icon: '📄', description: 'Elabore as políticas, procedimentos e manuais obrigatórios para cada norma ativa.', checklist: [{ label: 'Estrutura documental definida', done: false }, { label: 'Políticas obrigatórias aprovadas', done: false }], completed: false },
      { id: 4, title: 'Distribuição e Aceite dos Documentos pelos Colaboradores', short: 'Distribuição', route: '/compliance/trainings', icon: '📬', description: 'Garanta que todos os colaboradores tenham ciência dos documentos aplicáveis às suas funções.', checklist: [{ label: 'Documentos distribuídos aos colaboradores', done: false }, { label: 'Termos de ciência registrados', done: false }], completed: false },
      { id: 5, title: 'Atribuição dos Itens do SGI aos Responsáveis', short: 'Delegações', route: '/compliance/delegations', icon: '📋', description: 'Delegue cada cláusula e requisito da norma ao colaborador responsável pela execução.', checklist: [{ label: 'Todos os itens do SGI delegados', done: false }, { label: 'Responsáveis confirmaram o recebimento', done: false }], completed: false },
      { id: 6, title: 'Realização de Auditorias Internas e Planos de Ação', short: 'Auditorias', route: '/compliance/audits', icon: '🔍', description: 'Execute auditorias internas regulares para verificar a conformidade e apontar melhorias.', checklist: [{ label: 'Auditoria interna realizada', done: false }, { label: 'Não conformidades com plano de ação 5W2H', done: false }], completed: false },
    ],
    onboardingDismissed: false,
    firstSteps: [
      { label: 'Complete o perfil da empresa', done: false },
      { label: 'Ative sua primeira norma ISO', done: false },
      { label: 'Gere seu primeiro documento com IA', done: false },
      { label: 'Cadastre um departamento', done: false },
      { label: 'Delegue sua primeira tarefa', done: false },
    ],
    kpis: [],
    emailTemplates: [],
  };
}

async function purgeMockDataAndSyncUsers(clientId, data) {
  const beforeSnapshot = JSON.stringify(data);

  const usersRes = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.position, u.is_active
     FROM users u
     JOIN user_clients uc ON uc.user_id = u.id
     WHERE uc.client_id = $1
     ORDER BY u.created_at`,
    [clientId]
  );
  const realUsersMap = new Map();
  usersRes.rows.forEach(u => {
    realUsersMap.set(String(u.id), {
      id: String(u.id),
      name: u.full_name,
      email: u.email,
      role: u.role === 'ADMIN' ? 'Administrador' : (u.role === 'GESTOR' ? 'Gestor' : (u.role === 'AUDITOR' ? 'Auditor' : 'Usuário')),
      position: u.position || '',
      deptIds: [],
      status: u.is_active ? 'ativo' : 'inativo',
      createdAt: new Date().toISOString().slice(0, 10),
      lastActivity: new Date().toISOString().slice(0, 10),
    });
  });

  const cleanUsers = [];
  const existingUsers = Array.isArray(data.users) ? data.users : [];
  for (const eu of existingUsers) {
    if (realUsersMap.has(eu.id)) {
      const real = realUsersMap.get(eu.id);
      cleanUsers.push({
        ...real,
        deptIds: eu.deptIds || [],
        createdAt: eu.createdAt || real.createdAt,
        lastActivity: eu.lastActivity || real.lastActivity,
      });
      realUsersMap.delete(eu.id);
    }
  }
  for (const [, ru] of realUsersMap.entries()) {
    cleanUsers.push(ru);
  }
  data.users = cleanUsers;

  if (Array.isArray(data.audits)) {
    data.audits = data.audits.filter(a => a.id !== 'a3' && a.title !== 'Auditoria Teste');
  }
  if (Array.isArray(data.tasks)) {
    data.tasks = data.tasks.filter(t => !['tk1', 'tk2', 'tk3', 'tk4', 'tk5'].includes(t.id));
  }
  if (Array.isArray(data.trainings)) {
    data.trainings = data.trainings.filter(t => !['t11', 't12', 't13', 't14', 't15', 't16', 't17', 't18', 't20', 't21'].includes(t.id));
  }
  if (Array.isArray(data.departments)) {
    data.departments = data.departments.filter(d => d.id !== 'dep-compras');
  }
  if (Array.isArray(data.log)) {
    data.log = data.log.filter(l => l.userEmail !== 'sys.adm@logan.com.br').slice(0, MAX_INLINE_LOG_ENTRIES);
  }

  const clientRes = await pool.query('SELECT nome, cnpj FROM clients WHERE id = $1', [clientId]);
  if (clientRes.rows.length > 0 && data.company) {
    const c = clientRes.rows[0];
    if (c.nome && (!data.company.name || data.company.name === 'Logan Tecnology - Tecnologia e Sistemas Ltda')) {
      data.company.name = c.nome;
    }
    if (c.cnpj && (!data.company.cnpj || data.company.cnpj === '00739259000159')) {
      data.company.cnpj = c.cnpj.replace(/\D/g, '');
    }
  }

  if (Array.isArray(data.docTypes)) {
    data.docTypes = data.docTypes.map(dt => ({
      ...dt,
      sections: Array.isArray(dt.sections) && dt.sections.length > 0 ? dt.sections : DEFAULT_DOC_SECTIONS,
    }));
  }

  await scrubSensitiveFieldsFromState(clientId, data);

  const afterSnapshot = JSON.stringify(data);
  return { data, changed: beforeSnapshot !== afterSnapshot };
}

async function getComplianceState(clientId, user = null) {
  const res = await pool.query(
    'SELECT data, version, updated_at FROM compliance_client_state WHERE client_id = $1',
    [clientId]
  );
  if (res.rows.length === 0) {
    const cleanState = await buildCleanStateFromDb(clientId);
    const inserted = await pool.query(
      `INSERT INTO compliance_client_state (client_id, data, version, updated_by, updated_at)
       VALUES ($1, $2, 1, $3, NOW())
       ON CONFLICT (client_id) DO NOTHING
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(cleanState), user?.id || null]
    );
    const row = inserted.rows[0] || (await pool.query(
      'SELECT data, version, updated_at FROM compliance_client_state WHERE client_id = $1',
      [clientId]
    )).rows[0];
    const redacted = redactStateForRole(row.data, user);
    return {
      data: redacted,
      version: Number(row.version) || 1,
      sectionHashes: computeSectionHashes(row.data),
      updatedAt: row.updated_at,
    };
  }

  const currentVersion = Number(res.rows[0].version) || 1;
  const { data, changed } = await purgeMockDataAndSyncUsers(clientId, res.rows[0].data);
  if (changed) {
    const updated = await pool.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_at = NOW()
       WHERE client_id = $1 AND version = $3
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(data), currentVersion]
    );
    if (updated.rows.length) {
      return {
        data: redactStateForRole(updated.rows[0].data, user),
        version: Number(updated.rows[0].version),
        sectionHashes: computeSectionHashes(updated.rows[0].data),
        updatedAt: updated.rows[0].updated_at,
      };
    }
  }

  return {
    data: redactStateForRole(data, user),
    version: currentVersion,
    sectionHashes: computeSectionHashes(data),
    updatedAt: res.rows[0].updated_at,
  };
}

async function saveComplianceState(clientId, incomingData, { user = null, expectedVersion = null } = {}) {
  if (!incomingData || typeof incomingData !== 'object') {
    throw httpError('Dados de compliance inválidos.', 400, 'BAD_REQUEST');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const existingRes = await dbClient.query(
      'SELECT data, version, updated_at FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );

    const existingRow = existingRes.rows[0] || null;
    const currentVersion = existingRow ? Number(existingRow.version) || 1 : 0;

    if (expectedVersion !== null && expectedVersion !== undefined && existingRow) {
      const parsedExpected = Number(expectedVersion);
      if (Number.isInteger(parsedExpected) && parsedExpected !== currentVersion) {
        await dbClient.query('ROLLBACK');
        throw httpError(
          'Os dados deste cliente foram atualizados por outro usuário. Recarregando a versão mais recente.',
          409,
          'STATE_CONFLICT',
          { currentVersion, updatedAt: existingRow.updated_at }
        );
      }
    }

    const { merged, changedKeys, pendingRevisions } = user
      ? enforceStateWriteGovernance({ existingData: existingRow?.data || null, incomingData, user })
      : { merged: structuredClone(incomingData), changedKeys: Object.keys(incomingData), pendingRevisions: [] };

    await scrubSensitiveFieldsFromState(clientId, merged);

    let savedRow;
    if (!existingRow) {
      const ins = await dbClient.query(
        `INSERT INTO compliance_client_state (client_id, data, version, updated_by, updated_at)
         VALUES ($1, $2, 1, $3, NOW())
         RETURNING data, version, updated_at`,
        [clientId, JSON.stringify(merged), user?.id || null]
      );
      savedRow = ins.rows[0];
    } else {
      const upd = await dbClient.query(
        `UPDATE compliance_client_state
         SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
         WHERE client_id = $1
         RETURNING data, version, updated_at`,
        [clientId, JSON.stringify(merged), user?.id || null]
      );
      savedRow = upd.rows[0];
    }

    await persistDocumentRevisions(dbClient, clientId, pendingRevisions, user);
    await dbClient.query('COMMIT');
    return {
      data: redactStateForRole(savedRow.data, user),
      version: Number(savedRow.version),
      sectionHashes: computeSectionHashes(savedRow.data),
      updatedAt: savedRow.updated_at,
      changedKeys,
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

/**
 * Patch granular por seção (100+ usuários simultâneos):
 * Recebe apenas as chaves modificadas + `baseHashes` opcionais daquelas chaves.
 * Conflito 409 só ocorre se OUTRO usuário modificou a MESMA seção simultaneamente!
 */
async function patchComplianceSections(clientId, patch, { user = null, baseHashes = null } = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw httpError('Patch inválido.', 400, 'BAD_REQUEST');
  }
  const patchKeys = Object.keys(patch);
  if (patchKeys.length === 0) {
    throw httpError('Nenhuma seção informada para atualização.', 400, 'BAD_REQUEST');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const existingRes = await dbClient.query(
      'SELECT data, version, updated_at FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );
    if (!existingRes.rows.length) {
      await dbClient.query('ROLLBACK');
      return saveComplianceState(clientId, patch, { user });
    }

    const existingRow = existingRes.rows[0];
    const existingData = existingRow.data || {};

    // Verifica conflito APENAS nas seções efetivamente alteradas (exceto 'log', que faz merge append-only)
    if (baseHashes && typeof baseHashes === 'object') {
      const conflictingSections = [];
      for (const key of patchKeys) {
        if (key === 'log' || key === 'notifications') continue;
        if (baseHashes[key]) {
          const currentHash = hashSectionValue(existingData[key]);
          if (currentHash !== baseHashes[key]) {
            conflictingSections.push(key);
          }
        }
      }
      if (conflictingSections.length > 0) {
        await dbClient.query('ROLLBACK');
        throw httpError(
          `A seção (${conflictingSections.join(', ')}) foi alterada por outro usuário. Recarregando versão mais recente.`,
          409,
          'STATE_CONFLICT',
          { conflictingSections, currentVersion: Number(existingRow.version), updatedAt: existingRow.updated_at }
        );
      }
    }

    const combined = structuredClone(existingData);
    for (const key of patchKeys) {
      if (key === 'log' && Array.isArray(patch.log) && Array.isArray(existingData.log)) {
        // Merge append-only de entradas novas de log sem conflito entre usuários simultâneos
        const existingIds = new Set(existingData.log.map((e) => e?.id).filter(Boolean));
        const freshEntries = patch.log.filter((e) => e?.id && !existingIds.has(e.id));
        combined.log = [...freshEntries, ...existingData.log].slice(0, MAX_INLINE_LOG_ENTRIES);
      } else {
        combined[key] = patch[key];
      }
    }

    const { merged, changedKeys, pendingRevisions } = user
      ? enforceStateWriteGovernance({ existingData, incomingData: combined, user })
      : { merged: combined, changedKeys: patchKeys, pendingRevisions: [] };

    await scrubSensitiveFieldsFromState(clientId, merged);

    const upd = await dbClient.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
       WHERE client_id = $1
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(merged), user?.id || null]
    );
    await persistDocumentRevisions(dbClient, clientId, pendingRevisions, user);
    await dbClient.query('COMMIT');

    return {
      version: Number(upd.rows[0].version),
      sectionHashes: computeSectionHashes(upd.rows[0].data),
      updatedAt: upd.rows[0].updated_at,
      changedKeys,
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

/**
 * Operação atômica 1: Confirmação de leitura documental (ISO 7.5) sem conflito 409 e permitida para USER.
 */
async function acknowledgeDocument(clientId, docId, user, ipAddress = null) {
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const res = await dbClient.query(
      'SELECT data, version FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );
    if (!res.rows.length) throw httpError('Estado do cliente não encontrado.', 404, 'NOT_FOUND');

    const data = structuredClone(res.rows[0].data || {});
    const docs = Array.isArray(data.documents) ? data.documents : [];
    const doc = docs.find((d) => String(d.id) === String(docId));
    if (!doc) throw httpError('Documento não encontrado.', 404, 'NOT_FOUND');
    if (doc.status !== 'Publicado') throw httpError('Apenas documentos publicados aceitam confirmação de leitura.', 400, 'BAD_REQUEST');

    const docVersion = Number(doc.version) || 1;
    await dbClient.query(
      `INSERT INTO document_read_receipts (client_id, document_id, document_version, user_id, ip_address)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (client_id, document_id, document_version, user_id) DO NOTHING`,
      [clientId, String(doc.id), docVersion, user.id, ipAddress]
    );

    const readBy = Array.isArray(doc.readBy) ? doc.readBy.map(String) : [];
    const alreadyRead = readBy.includes(String(user.id));
    if (!alreadyRead) {
      doc.readBy = [...readBy, String(user.id)];
      doc.reads = Math.max(Number(doc.reads) || 0, doc.readBy.length);
    }

    const upd = await dbClient.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
       WHERE client_id = $1
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(data), user.id]
    );
    await dbClient.query('COMMIT');

    return {
      acknowledged: true,
      alreadyRead,
      documentCode: doc.code || doc.id,
      documentVersion: docVersion,
      reads: doc.reads,
      readBy: doc.readBy,
      version: Number(upd.rows[0].version),
      sectionHashes: computeSectionHashes(upd.rows[0].data),
      data: redactStateForRole(upd.rows[0].data, user),
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

async function listDocumentRevisions(clientId, docId) {
  const result = await pool.query(
    `SELECT id, document_id, document_code, version, status, title, content_sha256, acted_by_name, created_at
     FROM document_revisions
     WHERE client_id = $1 AND document_id = $2
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [clientId, String(docId)]
  );
  return result.rows;
}

/**
 * Operação atômica 2: Conclusão de tarefa pelo colaborador responsável sem conflito 409.
 */
async function completeUserTask(clientId, taskId, user) {
  const role = normalizeRole(user?.role);
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const res = await dbClient.query(
      'SELECT data FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );
    if (!res.rows.length) throw httpError('Estado do cliente não encontrado.', 404, 'NOT_FOUND');

    const data = structuredClone(res.rows[0].data || {});
    const tasks = Array.isArray(data.tasks) ? data.tasks : [];
    const task = tasks.find((t) => String(t.id) === String(taskId));
    if (!task) throw httpError('Tarefa não encontrada.', 404, 'NOT_FOUND');

    const isOwner = String(task.userId) === String(user.id);
    if (!isOwner && role !== 'ADMIN' && role !== 'GESTOR') {
      throw httpError('Apenas o responsável designado pode concluir esta tarefa.', 403, 'ROLE_FORBIDDEN');
    }

    task.status = 'Concluída';
    task.completedAt = new Date().toISOString().slice(0, 10);

    const upd = await dbClient.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
       WHERE client_id = $1
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(data), user.id]
    );
    await dbClient.query('COMMIT');

    return {
      task,
      version: Number(upd.rows[0].version),
      sectionHashes: computeSectionHashes(upd.rows[0].data),
      data: redactStateForRole(upd.rows[0].data, user),
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

/**
 * Operação atômica 3: Correção de treinamento NO SERVIDOR (ISO 7.2/7.3).
 * O gabarito nunca é confiado ao navegador; nota e aprovação são calculadas de forma autoritativa.
 */
async function submitTrainingAttempt(clientId, trainingId, answers, user) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw httpError('Informe as respostas do treinamento.', 400, 'BAD_REQUEST');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const res = await dbClient.query(
      'SELECT data FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );
    if (!res.rows.length) throw httpError('Estado do cliente não encontrado.', 404, 'NOT_FOUND');

    const data = structuredClone(res.rows[0].data || {});
    const trainings = Array.isArray(data.trainings) ? data.trainings : [];
    const training = trainings.find((t) => String(t.id) === String(trainingId));
    if (!training) throw httpError('Treinamento não encontrado.', 404, 'NOT_FOUND');
    if (training.status !== 'Publicado') throw httpError('Treinamento não está publicado.', 400, 'BAD_REQUEST');

    const assignments = Array.isArray(training.assignments) ? training.assignments : [];
    const assignment = assignments.find((a) => String(a.userId) === String(user.id));
    if (!assignment) throw httpError('Este treinamento não está atribuído ao seu usuário.', 403, 'ROLE_FORBIDDEN');
    if (assignment.completedAt) throw httpError('Este treinamento já foi concluído.', 400, 'BAD_REQUEST');

    const maxAttempts = Math.max(1, Number(training.maxAttempts) || 3);
    const currentAttempts = Number(assignment.attempts) || 0;
    if (currentAttempts >= maxAttempts) {
      throw httpError('Limite de tentativas atingido para este treinamento.', 400, 'MAX_ATTEMPTS');
    }

    const questions = Array.isArray(training.questions) ? training.questions : [];
    const answeredIds = Object.keys(answers);
    const evaluatedQuestions = questions.filter((q) => answeredIds.includes(String(q.id)));
    const expectedCount = training.perAttempt ? Math.min(Number(training.perAttempt), questions.length) : questions.length;
    if (evaluatedQuestions.length === 0 || evaluatedQuestions.length < expectedCount) {
      throw httpError(`Responda todas as ${expectedCount} questões antes de enviar.`, 400, 'INCOMPLETE_ANSWERS');
    }

    let correctCount = 0;
    const review = evaluatedQuestions.map((q) => {
      const selected = Number(answers[q.id]);
      const isCorrect = Number.isInteger(selected) && selected === Number(q.correct);
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        correct: isCorrect,
        ...(training.showAnswers ? { correctOption: Number(q.correct), ...(q.explanation ? { explanation: String(q.explanation) } : {}) } : {}),
      };
    });

    const score = Math.round((correctCount / evaluatedQuestions.length) * 100);
    const minScore = Number(training.minScore) || 70;
    const passed = score >= minScore;

    assignment.attempts = currentAttempts + 1;
    assignment.score = score;
    if (passed) {
      assignment.completedAt = new Date().toISOString().slice(0, 10);
    }

    const upd = await dbClient.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
       WHERE client_id = $1
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(data), user.id]
    );
    await dbClient.query('COMMIT');

    return {
      trainingTitle: training.title,
      score,
      passed,
      attempts: assignment.attempts,
      maxAttempts,
      completedAt: assignment.completedAt || null,
      review: training.showAnswers ? review : [],
      version: Number(upd.rows[0].version),
      sectionHashes: computeSectionHashes(upd.rows[0].data),
      data: redactStateForRole(upd.rows[0].data, user),
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

/**
 * Operação atômica 4: Entrega de evidência de delegação ISO (com anexo real no R2).
 */
async function deliverDelegationEvidence(clientId, delegationId, payload, user) {
  const role = normalizeRole(user?.role);
  const description = String(payload?.description || '').trim();
  if (!description) throw httpError('Descreva a evidência entregue.', 400, 'BAD_REQUEST');

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    const res = await dbClient.query(
      'SELECT data FROM compliance_client_state WHERE client_id = $1 FOR UPDATE',
      [clientId]
    );
    if (!res.rows.length) throw httpError('Estado do cliente não encontrado.', 404, 'NOT_FOUND');

    const data = structuredClone(res.rows[0].data || {});
    const delegations = Array.isArray(data.delegations) ? data.delegations : [];
    const item = delegations.find((d) => String(d.id) === String(delegationId));
    if (!item) throw httpError('Delegação não encontrada.', 404, 'NOT_FOUND');

    const isOwner = String(item.ownerId) === String(user.id);
    if (!isOwner && role !== 'ADMIN' && role !== 'GESTOR') {
      throw httpError('Apenas o responsável pela delegação pode enviar evidências.', 403, 'ROLE_FORBIDDEN');
    }

    item.status = 'aguardando';
    item.lastActivity = new Date().toISOString().slice(0, 10);
    item.note = undefined;
    item.evidenceDescription = description.slice(0, 4000);
    if (payload?.model) item.evidenceModel = String(payload.model).slice(0, 200);
    if (payload?.attachmentKey) {
      item.inSgd = true;
      item.attachmentName = String(payload.attachmentName || '').slice(0, 255);
      item.attachmentUrl = String(payload.attachmentUrl || '');
      item.attachmentKey = String(payload.attachmentKey || '');
      item.attachmentSize = Number(payload.attachmentSize) || null;
    }

    const upd = await dbClient.query(
      `UPDATE compliance_client_state
       SET data = $2, version = version + 1, updated_by = $3, updated_at = NOW()
       WHERE client_id = $1
       RETURNING data, version, updated_at`,
      [clientId, JSON.stringify(data), user.id]
    );
    await dbClient.query('COMMIT');

    return {
      delegation: item,
      version: Number(upd.rows[0].version),
      sectionHashes: computeSectionHashes(upd.rows[0].data),
      data: redactStateForRole(upd.rows[0].data, user),
    };
  } catch (err) {
    await dbClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    dbClient.release();
  }
}

async function resetComplianceState(clientId, user = null) {
  const cleanState = await buildCleanStateFromDb(clientId);
  const res = await pool.query(
    `INSERT INTO compliance_client_state (client_id, data, version, updated_by, updated_at)
     VALUES ($1, $2, 1, $3, NOW())
     ON CONFLICT (client_id)
     DO UPDATE SET data = EXCLUDED.data, version = compliance_client_state.version + 1, updated_by = EXCLUDED.updated_by, updated_at = NOW()
     RETURNING data, version, updated_at`,
    [clientId, JSON.stringify(cleanState), user?.id || null]
  );
  return {
    success: true,
    data: res.rows[0].data,
    version: Number(res.rows[0].version),
    sectionHashes: computeSectionHashes(res.rows[0].data),
    updatedAt: res.rows[0].updated_at,
  };
}

module.exports = {
  getComplianceState,
  saveComplianceState,
  patchComplianceSections,
  acknowledgeDocument,
  listDocumentRevisions,
  completeUserTask,
  submitTrainingAttempt,
  deliverDelegationEvidence,
  resetComplianceState,
  buildCleanStateFromDb,
  redactStateForRole,
  enforceStateWriteGovernance,
  computeSectionHashes,
};
