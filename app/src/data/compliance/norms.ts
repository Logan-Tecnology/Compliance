export type NormCode = '9001' | '14001' | '27001' | '27701';

export interface Clause { code: string; title: string; }

export interface NormDef {
  id: number;
  code: NormCode;
  name: string;            // "ISO 9001"
  version: string;         // "2015"
  title: string;           // "Sistema de Gestão da Qualidade"
  emoji: string;
  color: { text: string; bg: string; border: string; ring: string; dot: string; hero: string; tagBg: string; tagText: string };
  clausesCount: number;
  requirementsCount: number;
  certTime: string;
  faq: { q: string; a: string }[];
  clauses: Clause[];
}

const c = (code: string, title: string): Clause => ({ code, title });

export const NORMS: NormDef[] = [
  {
    id: 1, code: '9001', name: 'ISO 9001', version: '2015', title: 'Sistema de Gestão da Qualidade', emoji: '📋',
    color: { text: 'text-blue-700', bg: 'bg-blue-50/60', border: 'border-blue-100', ring: 'ring-blue-300', dot: 'bg-blue-500', hero: 'from-blue-700 via-blue-600 to-blue-700', tagBg: 'bg-blue-50', tagText: 'text-blue-700' },
    clausesCount: 7, requirementsCount: 36, certTime: '6 a 12 meses',
    faq: [
      { q: 'A ISO 9001 é obrigatória?', a: 'Não. É uma norma voluntária, mas frequentemente exigida por clientes, licitações e cadeias de fornecimento.' },
      { q: 'Quais documentos são obrigatórios?', a: 'Escopo, política da qualidade, objetivos, e os registros exigidos pelas cláusulas 7.1.5, 7.2, 8.x, 9.x e 10.2.' },
    ],
    clauses: [
      c('4.1', 'Entendendo a organização e seu contexto'),
      c('4.2', 'Entendendo as necessidades e expectativas de partes interessadas'),
      c('4.3', 'Determinando o escopo do SGQ'),
      c('4.4', 'SGQ e seus processos'),
      c('5.1', 'Liderança e comprometimento'),
      c('5.2', 'Política da qualidade'),
      c('5.3', 'Funções, responsabilidades e autoridades organizacionais'),
      c('6.1', 'Ações para abordar riscos e oportunidades'),
      c('6.2', 'Objetivos da qualidade e planejamento para alcançá-los'),
      c('6.3', 'Planejamento de mudanças'),
      c('7.1', 'Recursos'),
      c('7.2', 'Competência'),
      c('7.3', 'Conscientização'),
      c('7.4', 'Comunicação'),
      c('7.5', 'Informação documentada'),
      c('8.1', 'Planejamento e controle operacionais'),
      c('8.2', 'Requisitos para produtos e serviços'),
      c('8.3', 'Projeto e desenvolvimento de produtos e serviços'),
      c('8.4', 'Controle de processos, produtos e serviços providos externamente'),
      c('8.5', 'Produção e provisão de serviço'),
      c('8.6', 'Liberação de produtos e serviços'),
      c('8.7', 'Controle de saídas não conformes'),
      c('9.1', 'Monitoramento, medição, análise e avaliação'),
      c('9.2', 'Auditoria interna'),
      c('9.3', 'Análise crítica pela direção'),
      c('10.1', 'Generalidades'),
      c('10.2', 'Não conformidade e ação corretiva'),
      c('10.3', 'Melhoria contínua'),
    ],
  },
  {
    id: 2, code: '14001', name: 'ISO 14001', version: '2015', title: 'Sistema de Gestão Ambiental', emoji: '🌱',
    color: { text: 'text-green-700', bg: 'bg-green-50/60', border: 'border-green-100', ring: 'ring-green-300', dot: 'bg-green-500', hero: 'from-green-700 via-emerald-600 to-green-700', tagBg: 'bg-green-50', tagText: 'text-green-700' },
    clausesCount: 7, requirementsCount: 25, certTime: '8 a 14 meses',
    faq: [
      { q: 'Preciso ter ISO 9001 antes?', a: 'Não. A ISO 14001 pode ser implementada de forma independente ou integrada num SGI.' },
      { q: 'Como demonstro conformidade ambiental?', a: 'Com o levantamento de aspectos e impactos, requisitos legais atendidos, objetivos ambientais monitorados e registros de controle operacional.' },
    ],
    clauses: [
      c('4.1', 'Entendendo a organização e seu contexto'),
      c('4.2', 'Entendendo as necessidades e expectativas de partes interessadas'),
      c('4.3', 'Determinando o escopo do SGA'),
      c('4.4', 'Sistema de gestão ambiental'),
      c('5.1', 'Liderança e comprometimento'),
      c('5.2', 'Política ambiental'),
      c('5.3', 'Papéis, responsabilidades e autoridades organizacionais'),
      c('6.1', 'Ações para abordar riscos e oportunidades'),
      c('6.1.2', 'Aspectos ambientais'),
      c('6.1.3', 'Requisitos legais e outros requisitos'),
      c('6.2', 'Objetivos ambientais e planejamento para alcançá-los'),
      c('7.1', 'Recursos'),
      c('7.2', 'Competência'),
      c('7.3', 'Conscientização'),
      c('7.4', 'Comunicação'),
      c('7.5', 'Informação documentada'),
      c('8.1', 'Planejamento e controle operacionais'),
      c('8.2', 'Preparação e resposta a emergências'),
      c('9.1', 'Monitoramento, medição, análise e avaliação'),
      c('9.2', 'Auditoria interna'),
      c('9.3', 'Análise crítica pela direção'),
      c('10.1', 'Generalidades'),
      c('10.2', 'Não conformidade e ação corretiva'),
      c('10.3', 'Melhoria contínua'),
    ],
  },
  {
    id: 4, code: '27701', name: 'ISO 27701', version: '2019', title: 'Sistema de Gestão da Privacidade da Informação', emoji: '🛡️',
    color: { text: 'text-orange-600', bg: 'bg-orange-50/60', border: 'border-orange-100', ring: 'ring-orange-300', dot: 'bg-orange-500', hero: 'from-violet-700 via-purple-600 to-violet-700', tagBg: 'bg-purple-50', tagText: 'text-purple-700' },
    clausesCount: 4, requirementsCount: 19, certTime: '6 a 10 meses',
    faq: [
      { q: 'Preciso da ISO 27001 para certificar a 27701?', a: 'Sim. A ISO 27701 é uma extensão da ISO 27001 e exige um SGSI implementado.' },
      { q: 'A 27701 atende à LGPD?', a: 'Ela fornece a estrutura de gestão (ROPA, DSARs, DPIA, operadores) que apoia a demonstração de conformidade com a LGPD.' },
    ],
    clauses: [
      c('5.2.1', 'Entendendo a organização e seu contexto (privacidade)'),
      c('5.2.2', 'Necessidades e expectativas das partes interessadas'),
      c('5.2.3', 'Determinando o escopo do SGPI'),
      c('5.2.4', 'Sistema de gestão da privacidade da informação'),
      c('5.4.1', 'Avaliação e tratamento de riscos de privacidade'),
      c('6.2', 'Políticas de segurança da informação para DP'),
      c('6.4', 'Segurança em recursos humanos'),
      c('7.2.1', 'Identificar e documentar a finalidade'),
      c('7.2.2', 'Identificar a base legal'),
      c('7.2.8', 'Registros relacionados ao tratamento de DP'),
      c('7.3', 'Obrigações com os titulares de DP'),
      c('7.4', 'Privacy by design e by default'),
      c('7.5', 'Compartilhamento, transferência e divulgação de DP'),
      c('8.2', 'Condições para coleta e tratamento (operador)'),
      c('8.5', 'Compartilhamento, transferência e divulgação (operador)'),
    ],
  },
  {
    id: 7, code: '27001', name: 'ISO 27001', version: '2022', title: 'Sistema de Gestão da Segurança da Informação', emoji: '🔐',
    color: { text: 'text-purple-700', bg: 'bg-purple-50/60', border: 'border-purple-100', ring: 'ring-purple-300', dot: 'bg-purple-500', hero: 'from-indigo-700 via-violet-600 to-indigo-700', tagBg: 'bg-indigo-50', tagText: 'text-indigo-700' },
    clausesCount: 11, requirementsCount: 118, certTime: '8 a 12 meses',
    faq: [
      { q: 'O que é a Declaração de Aplicabilidade (SoA)?', a: 'É o documento que lista os 93 controles do Anexo A, indicando quais se aplicam, a justificativa e o status de implementação.' },
      { q: 'Quanto tempo leva para certificar?', a: 'Normalmente de 8 a 12 meses, dependendo do escopo e da maturidade dos controles existentes.' },
    ],
    clauses: [
      c('4.1', 'Entendendo a organização e seu contexto'),
      c('4.2', 'Entendendo as necessidades e expectativas das partes interessadas'),
      c('4.3', 'Determinando o escopo do SGSI'),
      c('4.4', 'Sistema de gestão da segurança da informação'),
      c('5.1', 'Liderança e comprometimento'),
      c('5.2', 'Política de segurança da informação'),
      c('5.3', 'Papéis, responsabilidades e autoridades organizacionais'),
      c('6.1', 'Ações para contemplar riscos e oportunidades'),
      c('6.2', 'Objetivos de segurança da informação e planejamento para alcançá-los'),
      c('6.3', 'Planejamento de mudanças'),
      c('7.1', 'Recursos'),
      c('7.2', 'Competência'),
      c('7.3', 'Conscientização'),
      c('7.4', 'Comunicação'),
      c('7.5', 'Informação documentada'),
      c('8.1', 'Planejamento e controle operacionais'),
      c('8.2', 'Avaliação de riscos de segurança da informação'),
      c('8.3', 'Tratamento de riscos de segurança da informação'),
      c('9.1', 'Monitoramento, medição, análise e avaliação'),
      c('9.2', 'Auditoria interna'),
      c('9.3', 'Análise crítica pela direção'),
      c('10.1', 'Melhoria contínua'),
      c('10.2', 'Não conformidade e ação corretiva'),
      c('A.5.1', 'Políticas de segurança da informação'),
      c('A.5.9', 'Inventário de informações e outros ativos associados'),
      c('A.5.15', 'Controle de acesso'),
      c('A.5.24', 'Planejamento e preparação da gestão de incidentes'),
      c('A.5.30', 'Prontidão de TIC para continuidade de negócios'),
      c('A.6.3', 'Conscientização, educação e treinamento em segurança da informação'),
      c('A.7.1', 'Perímetros de segurança física'),
      c('A.8.7', 'Proteção contra malware'),
      c('A.8.13', 'Backup das informações'),
      c('A.8.15', 'Registros de eventos (logs)'),
      c('A.8.24', 'Uso de criptografia'),
    ],
  },
];

export const normById = (id: number) => NORMS.find(n => n.id === id)!;
export const normByCode = (code: NormCode) => NORMS.find(n => n.code === code)!;

export const CLAUSE_GROUPS: Record<string, string> = {
  '4': 'Contexto da Organização',
  '5': 'Liderança',
  '6': 'Planejamento',
  '7': 'Apoio',
  '8': 'Operação',
  '9': 'Avaliação de Desempenho',
  '10': 'Melhoria',
  'A': 'Anexo A — Controles',
};

export const groupOfClause = (code: string) => (code.startsWith('A.') ? 'A' : code.split('.')[0]);

export const NORM_HUB_MODULES = [
  { key: 'estrutura', title: 'Estrutura do SGI', desc: 'Contexto, escopo, política e planejamento do SGI', icon: 'Layers', to: '/delegations' },
  { key: 'delegacoes', title: 'Delegações', desc: 'Itens atribuídos a colaboradores e responsáveis', icon: 'UserCheck', to: '/delegations' },
  { key: 'requisitos', title: 'Requisitos da Norma', desc: 'Requisitos distribuídos nas cláusulas da norma', icon: 'ClipboardList', to: '/documents' },
  { key: 'matriz', title: 'Matriz de Conformidade', desc: 'Score consolidado por cláusula com drill-down', icon: 'BarChart3', to: '/documents' },
  { key: 'riscos', title: 'Gestão de Riscos', desc: 'Identificação, avaliação e tratamento de riscos', icon: 'ShieldAlert', to: '/action-plans' },
  { key: 'ressalvas', title: 'Itens com Ressalvas', desc: 'Requisitos com observações do aprovador', icon: 'Flag', to: '/delegations' },
  { key: 'auditoria', title: 'Auditoria', desc: 'Programação e execução de auditorias internas', icon: 'ClipboardCheck', to: '/audits' },
  { key: 'certificado', title: 'Certificado', desc: 'Acompanhamento da jornada de certificação', icon: 'Award', to: '/certification-journey' },
];

export const PRIVACY_MODULES = [
  { key: 'ropa', title: 'ROPA / RIPD', ref: '§A.7.2 · Art. 37 LGPD · Registro de Atividades de Tratamento', icon: 'FileText' },
  { key: 'dsar', title: 'DSARs', ref: '§A.7.3 · LGPD Art. 18 · Direitos dos Titulares de Dados', icon: 'Mail' },
  { key: 'dpa', title: 'DPAs', ref: '§A.7.5 · LGPD Art. 39 · Acordos com Operadores', icon: 'Building2' },
  { key: 'operador', title: 'Operador de Dados', ref: '§B.8.2 · LGPD Art. 39 · Cadastro de Operadores', icon: 'Lock' },
  { key: 'dpia', title: 'DPIA', ref: '§B.8.4 · LGPD Art. 38 · Avaliação de Impacto à Privacidade', icon: 'ShieldAlert' },
  { key: 'descarte', title: 'Descarte Seguro', ref: '§B.8.5 · LGPD Art. 16 · Eliminação e Anonimização de Dados', icon: 'Trash2' },
];
