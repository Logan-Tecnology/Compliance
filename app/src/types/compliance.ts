export type Role = 'Administrador' | 'Gestor' | 'Usuário' | 'Auditor';

export interface Account {
  id: string; name: string; email: string; password: string;
  kind: 'partner';
}

export interface Tenant {
  id: string; name: string; status: 'Trial' | 'Ativo' | 'Suspenso'; plan: 'Starter' | 'Professional' | 'Enterprise';
  price: number; lastAccess: string | null;
}

export interface Department { id: string; name: string; description: string; responsibleId: string | null; }

export interface User {
  id: string; name: string; email: string; role: Role; deptIds: string[];
  status: 'ativo' | 'inativo' | 'convite';
  createdAt: string; lastActivity: string; inviteExpires?: string; password: string;
}

export type DelegStatus = 'sem_dono' | 'delegado' | 'andamento' | 'entregue' | 'aprovado' | 'aguardando';
export interface Delegation {
  id: string; normId: number; code: string; title: string; ownerId: string | null;
  status: DelegStatus; due: string | null; inSgd: boolean; lastActivity: string | null; note?: string;
}

export interface SgiItem { id: string; title: string; status: DelegStatus; ownerId: string | null; module: string; }

export interface PrivacyItem { key: string; ownerId: string | null; progress: number; content: string; }

export interface DocType {
  id: string; name: string; prefix: string; icon: string; numbering: '3' | '4' | 'ano';
  validityMonths: number; color: string; sections: { name: string; on: boolean; locked?: boolean }[];
  validated: boolean; seq: number;
}
export interface EvidenceModel { id: string; name: string; category: string; norms: string[]; icon: string; active: boolean; isDefault: boolean; }

export interface ApprovalFlow { id: string; name: string; description: string; steps: { id: string; name: string; approverId: string | null; }[]; }

export interface AuditEvidence {
  id: string;
  clause: string;
  description: string;
  status: 'Pendente' | 'Validada' | 'Rejeitada';
  fileUrl?: string | null;
  fileName?: string | null;
  fileKey?: string | null;
  fileSize?: number | null;
}
export interface AuditNC { id: string; clause: string; description: string; severity: 'Menor' | 'Maior' | 'Observação'; }
export interface AuditChecklistItem { id: string; clause: string; question: string; answer: 'C' | 'NC' | 'NA' | null; }
export interface Audit {
  id: string; title: string; status: 'Planejada' | 'Em andamento' | 'Concluída'; type: 'Auditoria Interna' | 'Auditoria Simulada' | 'Auditoria Externa';
  normId: number; date: string; startedAt: string | null; scope: string; auditorId: string | null;
  checklist: AuditChecklistItem[]; evidences: AuditEvidence[]; ncs: AuditNC[]; planFile: string | null;
  planFileUrl?: string | null;
}

export type DocStatus = 'Rascunho' | 'Em Revisão' | 'Em Aprovação' | 'Publicado' | 'Vencido';
export interface Doc {
  id: string; code: string; title: string; typeId: string; status: DocStatus; normIds: number[]; clause: string | null;
  ownerId: string | null; createdAt: string; content: string; version: number; reads: number; signed: boolean; readBy?: string[];
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentKey?: string | null;
  attachmentSize?: number | null;
}

export interface Question { id: string; text: string; difficulty: 'Fácil' | 'Média' | 'Difícil'; options: string[]; correct: number; explanation?: string; }
export interface Assignment { userId: string; assignedAt: string; due: string | null; completedAt: string | null; score: number | null; attempts: number; }
export interface Training {
  id: string; title: string; normId: number | null; description: string; objectives: string; material: string;
  status: 'Rascunho' | 'Publicado'; minScore: number; maxAttempts: number; timeLimit: number | null; perAttempt: number | null;
  randomize: boolean; showAnswers: boolean; validityMonths: number | null; notifyDays: number;
  approvalMsg: string; failMsg: string; questions: Question[]; assignments: Assignment[];
}

export interface Task { id: string; title: string; description: string; userId: string; due: string | null; status: 'Pendente' | 'Concluída'; kind: 'Tarefa' | 'Responsabilidade'; }

export interface Complaint {
  id: string; protocol: string; title: string; description: string; origin: 'Cliente' | 'Fornecedor' | 'Colaborador';
  severity: 'Baixa' | 'Média' | 'Alta' | 'Crítica'; status: 'Aberta' | 'Em tratamento' | 'Encerrada' | 'Cancelada';
  createdAt: string; contact: string; response: string;
}

export interface Improvement { id: string; title: string; description: string; origin: string; status: 'Planejada' | 'Em andamento' | 'Concluída'; ownerId: string | null; createdAt: string; }

export interface Supplier { id: string; name: string; legalName: string; cnpj: string; email: string; phone: string; contact: string; criticality: 'Baixa' | 'Média' | 'Alta'; products: string; status: 'Homologado' | 'Em avaliação' | 'Bloqueado'; }

export interface InterestedParty { id: string; name: string; type: 'Interna' | 'Externa'; description: string; needs: string; expectations: string; requirements: string; frequency: string; nextReview: string | null; }

export interface ActionPlan {
  id: string; title: string; description: string; nature: 'Corretiva' | 'Preventiva' | 'Melhoria'; ncType: 'NC Menor' | 'NC Maior' | 'Observação' | 'Oportunidade de Melhoria';
  due: string | null; responsible: string; status: 'Aberto' | 'Em andamento' | 'Concluído'; createdAt: string;
}

export interface LogEntry { id: string; at: string; userName: string; userEmail: string; module: string; action: string; ref: string; }

export interface Notification { id: string; title: string; body: string; at: string; read: boolean; to: string; }

export interface JourneyStep { id: number; title: string; short: string; route: string; description: string; detail: string; checklist: { label: string; done: boolean }[]; completed: boolean; icon: string; warning?: string; }

export interface CompanyProfile {
  name: string; cnpj: string; phone: string; segment: string; size: string; address: string; city: string; state: string; scope: string;
  elaborator: { name: string; role: string; email: string }; approver: { name: string; role: string; email: string };
  twoFactor: boolean;
  smtp: { enabled: boolean; host: string; port: string; security: string; user: string; password: string; from: string };
  whiteLabel: { platformName: string; color: string; logo: string; favicon: string; domain: string };
  alerts: { key: string; title: string; desc: string; label: string; value: number; freq: string; on: boolean }[];
  logoDocs: string | null;
}

export interface TenantData {
  company: CompanyProfile;
  activeNorms: number[];
  departments: Department[];
  users: User[];
  delegations: Delegation[];
  sgiItems: SgiItem[];
  privacy: PrivacyItem[];
  dsarConfig: { ownerId: string | null; days: number };
  docTypes: DocType[];
  evidenceModels: EvidenceModel[];
  approvalFlows: ApprovalFlow[];
  audits: Audit[];
  documents: Doc[];
  trainings: Training[];
  tasks: Task[];
  complaints: Complaint[];
  complaintConfig: { ownerId: string | null; slaDays: number; publicForm: boolean };
  satisfactionOwnerId: string | null;
  improvements: Improvement[];
  suppliers: Supplier[];
  supplierOwnerId: string | null;
  interestedParties: InterestedParty[];
  ipOwner: { userId: string | null; assignedAt: string | null; due: string | null };
  actionPlans: ActionPlan[];
  log: LogEntry[];
  notifications: Notification[];
  journey: JourneyStep[];
  onboardingDismissed: boolean;
  firstSteps: { label: string; done: boolean }[];
  kpis: Kpi[];
  emailTemplates: EmailTemplate[];
}

export interface EmailTemplate { id: string; name: string; category: 'Tarefas' | 'Auditoria' | 'Documentos' | 'Usuários'; subject: string; body: string; active: boolean; custom: boolean; }

export interface Kpi { id: string; name: string; objective: string; target: number; current: number; unit: string; normId: number | null; frequency: string; }

export interface AppState {
  version: number;
  accounts: Account[];
  tenants: Tenant[];
  data: Record<string, TenantData>;
  session: { kind: 'partner' | 'user' | null; accountId: string | null; tenantId: string | null; userId: string | null; impersonating: boolean };
}
