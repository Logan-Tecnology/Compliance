const pool = require('../config/database');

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

async function buildCleanStateFromDb(clientId) {
  const clientRes = await pool.query('SELECT id, nome, cnpj FROM clients WHERE id = $1', [clientId]);
  const client = clientRes.rows[0] || { nome: 'Empresa', cnpj: '' };

  const usersRes = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.position
     FROM users u
     JOIN user_clients uc ON uc.user_id = u.id
     WHERE uc.client_id = $1 AND u.is_active = true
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
    status: 'ativo',
    createdAt: new Date().toISOString().slice(0, 10),
    lastActivity: new Date().toISOString().slice(0, 10),
  }));

  const cleanState = {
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

  return cleanState;
}

async function purgeMockDataAndSyncUsers(clientId, data) {
  const usersRes = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.position
     FROM users u
     JOIN user_clients uc ON uc.user_id = u.id
     WHERE uc.client_id = $1 AND u.is_active = true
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
      status: 'ativo',
      createdAt: new Date().toISOString().slice(0, 10),
      lastActivity: new Date().toISOString().slice(0, 10),
    });
  });

  // Se tiver usuários mockados (ex: 'u-andre', 'u-andrecosta'), remove-os
  const cleanUsers = [];
  const existingUsers = Array.isArray(data.users) ? data.users : [];
  for (const eu of existingUsers) {
    if (realUsersMap.has(eu.id)) {
      const real = realUsersMap.get(eu.id);
      cleanUsers.push({ ...real, deptIds: eu.deptIds || [] });
      realUsersMap.delete(eu.id);
    }
  }
  // Adiciona os demais usuários reais que faltarem
  for (const [, ru] of realUsersMap.entries()) {
    cleanUsers.push(ru);
  }
  data.users = cleanUsers;

  // Limpa auditorias de teste se houver resquício do mock ('a3' ou 'Auditoria Teste')
  if (Array.isArray(data.audits)) {
    data.audits = data.audits.filter(a => a.id !== 'a3' && a.title !== 'Auditoria Teste');
  }

  // Limpa tarefas de teste ('tk1' a 'tk5')
  if (Array.isArray(data.tasks)) {
    data.tasks = data.tasks.filter(t => !['tk1', 'tk2', 'tk3', 'tk4', 'tk5'].includes(t.id));
  }

  // Limpa treinamentos de teste ('t11' a 't21')
  if (Array.isArray(data.trainings)) {
    data.trainings = data.trainings.filter(t => !['t11', 't12', 't13', 't14', 't15', 't16', 't17', 't18', 't20', 't21'].includes(t.id));
  }

  // Limpa departamentos de teste ('dep-compras')
  if (Array.isArray(data.departments)) {
    data.departments = data.departments.filter(d => d.id !== 'dep-compras');
  }

  // Limpa logs mockados (com 'sys.adm@logan.com.br')
  if (Array.isArray(data.log)) {
    data.log = data.log.filter(l => l.userEmail !== 'sys.adm@logan.com.br');
  }

  // Atualiza nome e cnpj da empresa com os dados reais do cliente caso estejam genéricos
  const clientRes = await pool.query('SELECT nome, cnpj FROM clients WHERE id = $1', [clientId]);
  if (clientRes.rows.length > 0) {
    const c = clientRes.rows[0];
    if (c.nome && (!data.company?.name || data.company.name === 'Logan Tecnology - Tecnologia e Sistemas Ltda')) {
      data.company.name = c.nome;
    }
    if (c.cnpj && (!data.company?.cnpj || data.company.cnpj === '00739259000159')) {
      data.company.cnpj = c.cnpj.replace(/\D/g, '');
    }
  }

  // Garante que todos os docTypes possuam o array de seções
  if (Array.isArray(data.docTypes)) {
    data.docTypes = data.docTypes.map(dt => ({
      ...dt,
      sections: Array.isArray(dt.sections) && dt.sections.length > 0 ? dt.sections : DEFAULT_DOC_SECTIONS,
    }));
  }

  return data;
}

async function getComplianceState(clientId) {
  const res = await pool.query(
    'SELECT data, updated_at FROM compliance_client_state WHERE client_id = $1',
    [clientId]
  );
  if (res.rows.length === 0) {
    // Inicializa estado 100% limpo vindo do banco de dados
    const cleanState = await buildCleanStateFromDb(clientId);
    await saveComplianceState(clientId, cleanState);
    return {
      data: cleanState,
      updatedAt: new Date().toISOString()
    };
  }

  let data = res.rows[0].data;
  data = await purgeMockDataAndSyncUsers(clientId, data);
  await saveComplianceState(clientId, data);

  return {
    data,
    updatedAt: res.rows[0].updated_at
  };
}

async function saveComplianceState(clientId, data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Dados de compliance inválidos.');
  }

  const res = await pool.query(`
    INSERT INTO compliance_client_state (client_id, data, updated_at)
    VALUES ($1, $2, NOW())
    ON CONFLICT (client_id)
    DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    RETURNING data, updated_at;
  `, [clientId, JSON.stringify(data)]);

  return {
    data: res.rows[0].data,
    updatedAt: res.rows[0].updated_at
  };
}

async function resetComplianceState(clientId) {
  const cleanState = await buildCleanStateFromDb(clientId);
  await saveComplianceState(clientId, cleanState);
  return { success: true, data: cleanState };
}

module.exports = {
  getComplianceState,
  saveComplianceState,
  resetComplianceState,
  buildCleanStateFromDb,
};

