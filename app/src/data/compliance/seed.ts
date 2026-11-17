import type { AppState, TenantData, DocType, JourneyStep, CompanyProfile } from '@/types/compliance';

export const DEMO_PASSWORD = 'Logan@2026';

const sections = () => [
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

export const defaultDocTypes = (validated: boolean): DocType[] => [
  ['dt-pol', 'Política', 'POL', '🏛️'], ['dt-pro', 'Procedimento', 'PRO', '📋'], ['dt-it', 'Instrução de Trabalho', 'IT', '🔧'],
  ['dt-ni', 'Norma Interna', 'NI', '📜'], ['dt-reg', 'Regimento', 'REG', '📒'], ['dt-for', 'Formulário / Registro', 'FOR', '📝'],
  ['dt-mr', 'Matriz de Risco', 'MR', '⚠️'], ['dt-pa', 'Plano de Ação', 'PA', '🎯'],
].map(([id, name, prefix, icon]) => ({ id, name, prefix, icon, numbering: '3' as const, validityMonths: 12, color: '#6366f1', sections: sections(), validated, seq: 1 }));

const defaultEvidenceModels = () => [
  { id: 'em1', name: 'Foto de Equipamento', category: 'Registro Visual', norms: ['ISO 9001', 'ISO 14001'], icon: 'Camera', active: true, isDefault: true },
  { id: 'em2', name: 'Ata de Reunião', category: 'Registro de Decisão', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'MessageSquare', active: true, isDefault: true },
  { id: 'em3', name: 'Print de Sistema', category: 'Registro Visual', norms: ['ISO 27001'], icon: 'Monitor', active: true, isDefault: true },
  { id: 'em4', name: 'Checklist Físico', category: 'Verificação', norms: ['ISO 9001', 'ISO 14001'], icon: 'ClipboardList', active: true, isDefault: true },
  { id: 'em5', name: 'Relatório de Indicadores', category: 'Análise', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'BarChart3', active: true, isDefault: true },
  { id: 'em6', name: 'Declaração de Conformidade', category: 'Declaração', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], icon: 'FileCheck', active: true, isDefault: true },
];

const defaultAlerts = () => [
  { key: 'doc', title: 'Documento prestes a vencer', desc: 'Alerta N dias antes da data de revisão de um documento publicado', label: 'Antecedência (dias)', value: 30, freq: 'Diário', on: true },
  { key: 'task', title: 'Tarefa em atraso', desc: 'Alerta quando uma tarefa passa N dias após o prazo sem ser concluída', label: 'Antecedência (dias)', value: 1, freq: 'Diário', on: true },
  { key: 'nc', title: 'NC sem plano de ação', desc: 'Alerta quando uma não conformidade fica N dias sem plano de ação definido', label: 'Antecedência (dias)', value: 7, freq: 'Diário', on: true },
  { key: 'training', title: 'Treinamento com baixa conclusão', desc: 'Alerta quando a taxa de conclusão de um treinamento cai abaixo de X%', label: 'Meta mínima (%)', value: 60, freq: 'Diário', on: true },
  { key: 'evidence', title: 'Ciclo de evidências encerrando', desc: 'Alerta N dias antes do prazo de encerramento de um ciclo de coleta', label: 'Antecedência (dias)', value: 7, freq: 'Diário', on: true },
  { key: 'conformity', title: 'Conformidade abaixo da meta', desc: 'Alerta quando o score geral de conformidade cai abaixo de X%', label: 'Meta mínima (%)', value: 80, freq: 'Diário', on: true },
];

export const journeyTemplate = (): JourneyStep[] => [
  { id: 1, title: 'Cadastro de Departamentos', short: 'Departamentos', route: '/departments', icon: '🏭',
    description: 'Estruture a organização cadastrando os departamentos e definindo os responsáveis de cada área.',
    detail: 'Cada departamento é a base para vincular colaboradores, delegar itens do SGI e distribuir responsabilidades. Sem departamentos, os próximos passos ficam incompletos.',
    checklist: [{ label: 'Departamentos cadastrados', done: false }, { label: 'Responsáveis definidos por departamento', done: false }], completed: false },
  { id: 2, title: 'Cadastro de Usuários e Vínculo de Responsável', short: 'Usuários', route: '/users', icon: '👥',
    description: 'Convide os colaboradores, atribua funções e vincule responsáveis a cada departamento.',
    detail: 'Os usuários recebem acesso à plataforma conforme o papel atribuído. O vínculo de responsável de departamento é obrigatório para o fluxo de delegações funcionar corretamente.',
    checklist: [{ label: 'Usuários convidados e com acesso ativo', done: false }, { label: 'Responsáveis vinculados a cada departamento', done: false }, { label: 'Funções e permissões revisadas', done: false }], completed: false },
  { id: 3, title: 'Configuração de Documentos do SGI', short: 'Config. Documentos', route: '/doc-config', icon: '📄',
    description: 'Configure nomenclatura, numeração, validade e identidade visual para cada tipo de documento.',
    detail: 'A configuração garante que todo documento gerado (manualmente ou pela IA) siga o padrão de codificação, validade e cabeçalho da sua empresa.',
    checklist: [{ label: 'Logo da empresa enviado', done: false }, { label: 'Prefixos e numeração definidos', done: false }, { label: 'Todos os tipos de documento validados', done: false }], completed: false },
  { id: 4, title: 'Fluxo de Aprovações', short: 'Fluxo de Aprovações', route: '/approval-flows', icon: '⇄',
    description: 'Configure os fluxos de aprovação de documentos, registros e demais itens da norma.',
    detail: 'Os fluxos definem quem revisa e quem aprova cada documento antes da publicação, garantindo o controle de informação documentada (§7.5).',
    checklist: [{ label: 'Ao menos um template de fluxo criado', done: false }, { label: 'Aprovadores definidos em cada etapa', done: false }, { label: 'Fluxo vinculado aos tipos de documento', done: false }], completed: false },
  { id: 5, title: 'Delegações', short: 'Delegações', route: '/delegations', icon: '⇉',
    description: 'Delegue os itens do SGI aos colaboradores responsáveis pela execução.',
    detail: 'As delegações garantem que cada requisito da norma tenha um responsável claro. Itens não delegados não serão monitorados adequadamente durante a auditoria.',
    checklist: [{ label: 'Todos os itens do SGI delegados', done: false }, { label: 'Responsáveis confirmaram o recebimento', done: false }], completed: false },
  { id: 6, title: 'Auditoria Interna', short: 'Auditoria', route: '/audits', icon: '🔍',
    description: 'Programe e execute a auditoria interna para identificar gaps antes da certificação.',
    detail: 'A auditoria interna é obrigatória para a maioria das normas ISO. Utilize os registros da plataforma como evidências e documente as não-conformidades encontradas.',
    warning: 'Este módulo passará por revisão. Funcionalidades planejadas: agendamento com notificações, upload do plano de auditoria, cruzamento automático de gaps e transcrição automática da reunião de auditoria.',
    checklist: [{ label: 'Auditoria interna agendada', done: false }, { label: 'Responsáveis notificados', done: false }, { label: 'Plano de auditoria definido', done: false }, { label: 'Auditoria realizada e registrada', done: false }], completed: false },
];

const baseCompany = (name: string): CompanyProfile => ({
  name, cnpj: '', phone: '', segment: '', size: '', address: '', city: '', state: '', scope: '',
  elaborator: { name: '', role: '', email: '' }, approver: { name: '', role: '', email: '' }, twoFactor: false,
  smtp: { enabled: false, host: '', port: '587', security: 'STARTTLS (porta 587)', user: '', password: '', from: '' },
  whiteLabel: { platformName: 'Logan Compliance', color: '#1e40af', logo: '/logo.png', favicon: '/favicon.png', domain: '' },
  alerts: defaultAlerts(), logoDocs: null,
});

export function loganTenant(clientName?: string, clientCnpj?: string): TenantData {
  return createCleanTenantData(clientName, clientCnpj);
}

export function createCleanTenantData(clientName?: string, clientCnpj?: string): TenantData {
  return {
    company: {
      ...baseCompany(clientName || ''),
      cnpj: (clientCnpj || '').replace(/\D/g, ''),
    },
    activeNorms: [],
    departments: [],
    users: [],
    delegations: [],
    sgiItems: [],
    privacy: [],
    dsarConfig: { ownerId: null, days: 15 },
    docTypes: defaultDocTypes(true),
    evidenceModels: defaultEvidenceModels(),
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
    journey: journeyTemplate(),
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

export function createSeed(): AppState {
  return {
    version: 1,
    accounts: [],
    tenants: [],
    data: {},
    session: { kind: null, accountId: null, tenantId: null, userId: null, impersonating: false },
  };
}
