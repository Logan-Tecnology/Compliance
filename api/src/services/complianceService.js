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

// Escopos permitidos de escrita por papel (RBAC server-side)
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
 * Filtra/redige dados confidenciais antes de retornar o estado ao navegador
 * conforme o papel do usuário autenticado.
 */
function redactStateForRole(rawData, user) {
  if (!rawData || typeof rawData !== 'object') return rawData;
  const role = normalizeRole(user?.role);
  if (role === 'ADMIN' || role === 'GESTOR') return rawData;

  const clone = structuredClone(rawData);

  // USER e AUDITOR não recebem detalhes internos de SMTP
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

  // Colaborador comum (USER) não visualiza reclamações/denúncias confidenciais de terceiros,
  // salvo se for o Dono do Processo designado.
  if (role === 'USER') {
    const isComplaintOwner = Boolean(clone.complaintConfig?.ownerId && String(clone.complaintConfig.ownerId) === String(user?.id));
    if (!isComplaintOwner && Array.isArray(clone.complaints)) {
      clone.complaints = [];
    }
  }

  return clone;
}

/**
 * Aplica governança RBAC, proteção de histórico de auditoria e controle de aprovação documental (ISO §7.5)
 * antes de persistir `incomingData` sobre `existingData`.
 */
function enforceStateWriteGovernance({ existingData, incomingData, user }) {
  const role = normalizeRole(user?.role);
  const existing = existingData && typeof existingData === 'object' ? existingData : null;
  const next = structuredClone(incomingData);

  if (!existing) {
    if (role !== 'ADMIN' && role !== 'GESTOR') {
      throw httpError('Apenas administradores e gestores podem inicializar o estado do SGI.', 403, 'ROLE_FORBIDDEN');
    }
    return { merged: next, changedKeys: Object.keys(next) };
  }

  // Preserva campos redigidos no GET para que um salvamento legítimo de USER/AUDITOR não apague dados ocultos
  if (role === 'USER' || role === 'AUDITOR') {
    if (existing.company?.smtp && next.company) {
      next.company.smtp = structuredClone(existing.company.smtp);
    }
  }
  if (role === 'USER') {
    const isComplaintOwner = Boolean(existing.complaintConfig?.ownerId && String(existing.complaintConfig.ownerId) === String(user?.id));
    if (!isComplaintOwner) {
      // Colaborador comum só pode adicionar novas reclamações (nunca ler ou apagar existentes)
      const existingComplaints = Array.isArray(existing.complaints) ? existing.complaints : [];
      const existingIds = new Set(existingComplaints.map((c) => c?.id));
      const newOnes = (Array.isArray(next.complaints) ? next.complaints : []).filter((c) => c && !existingIds.has(c.id));
      next.complaints = [...newOnes, ...existingComplaints];
    }
  }

  // Detecta todas as seções top-level alteradas
  const allKeys = new Set([...Object.keys(existing), ...Object.keys(next)]);
  const changedKeys = [];
  for (const key of allKeys) {
    if (stableJson(existing[key]) !== stableJson(next[key])) {
      changedKeys.push(key);
    }
  }

  // Enforce RBAC por papel nas seções alteradas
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

  // Imutabilidade de data.log: impede remoção/adulteração de entradas já existentes
  if (Array.isArray(existing.log) && existing.log.length > 0) {
    const nextLog = Array.isArray(next.log) ? next.log : [];
    const nextIds = new Set(nextLog.map((entry) => entry?.id).filter(Boolean));
    const missingOldEntries = existing.log.filter((entry) => entry?.id && !nextIds.has(entry.id));
    if (missingOldEntries.length > 0) {
      // Reinsere entradas antigas preservando a ordem cronológica (nunca permite apagar histórico)
      next.log = [...nextLog, ...missingOldEntries];
    }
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

      // Transição para Publicado exige papel autorizado ou ser aprovador designado no fluxo
      if (doc.status === 'Publicado' && (!prev || prev.status !== 'Publicado')) {
        if (!canApproveDocuments) {
          throw httpError(
            'Apenas administradores, gestores ou aprovadores designados podem aprovar e publicar documentos.',
            403,
            'APPROVAL_FORBIDDEN'
          );
        }
        const history = Array.isArray(prev?.revisionHistory) ? [...prev.revisionHistory] : [];
        history.push({
          version: doc.version || 1,
          status: 'Publicado',
          approvedBy: user?.full_name || user?.email || 'Sistema',
          approvedById: user?.id || null,
          approvedAt: nowIso,
          title: doc.title || '',
        });
        doc.approvedBy = user?.full_name || user?.email || 'Sistema';
        doc.approvedById = user?.id || null;
        doc.approvedAt = nowIso;
        doc.revisionHistory = history;
      } else if (prev && prev.status === 'Publicado' && doc.status === 'Rascunho' && Number(doc.version) > Number(prev.version || 1)) {
        // Preserva snapshot da versão publicada anterior antes da nova revisão sobrescrever conteúdo
        const history = Array.isArray(prev.revisionHistory) ? [...prev.revisionHistory] : [];
        history.push({
          version: prev.version || 1,
          status: 'Arquivado (Nova Revisão)',
          archivedAt: nowIso,
          archivedBy: user?.full_name || user?.email || 'Sistema',
          title: prev.title || '',
          contentSnapshot: typeof prev.content === 'string' ? prev.content.slice(0, 50000) : '',
        });
        doc.revisionHistory = history;
      }
    }
  }

  return { merged: next, changedKeys };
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
    data.log = data.log.filter(l => l.userEmail !== 'sys.adm@logan.com.br');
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
    return {
      data: redactStateForRole(row.data, user),
      version: Number(row.version) || 1,
      updatedAt: row.updated_at,
    };
  }

  const currentVersion = Number(res.rows[0].version) || 1;
  const { data, changed } = await purgeMockDataAndSyncUsers(clientId, res.rows[0].data);
  if (changed) {
    // Atualiza com CAS na versão atual para não sobrescrever gravações concorrentes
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
        updatedAt: updated.rows[0].updated_at,
      };
    }
  }

  return {
    data: redactStateForRole(data, user),
    version: currentVersion,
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

    const { merged, changedKeys } = user
      ? enforceStateWriteGovernance({ existingData: existingRow?.data || null, incomingData, user })
      : { merged: structuredClone(incomingData), changedKeys: Object.keys(incomingData) };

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

    await dbClient.query('COMMIT');
    return {
      data: redactStateForRole(savedRow.data, user),
      version: Number(savedRow.version),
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
    updatedAt: res.rows[0].updated_at,
  };
}

module.exports = {
  getComplianceState,
  saveComplianceState,
  resetComplianceState,
  buildCleanStateFromDb,
  redactStateForRole,
  enforceStateWriteGovernance,
};
