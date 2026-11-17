import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Flag, BookOpen, CircleHelp, Zap, Users as UsersIcon, CheckCircle2, ChevronDown, Award, ArrowRight, Star } from 'lucide-react';
import { Card, cx, Icon } from '@/components/compliance/ui';

const STEPS: [string, string, string][] = [
  ['Configure sua empresa', 'Preencha o Perfil da Empresa com CNPJ, segmento, escopo e nome do responsável. Esses dados alimentam todos os documentos gerados pela IA.', '/settings'],
  ['Ative as normas ISO', 'Em Minhas Normas, ative as certificações que sua empresa busca (ISO 9001, 14001, 27001 ou 27701). A plataforma carrega automaticamente os requisitos da norma.', '/norms'],
  ['Monte a estrutura do SGI', 'Em Estrutura do SGI, use a IA para gerar o escopo, a política, a matriz RACI e os objetivos da sua empresa em minutos. Revise e publique.', '/'],
  ['Crie e aprove documentos', 'Na seção Documentos, use o assistente para criar POPs, políticas, manuais e instruções de trabalho personalizados. Configure fluxos de aprovação em Fluxo de Aprovações.', '/documents'],
  ['Delegue e acompanhe', 'Em Delegações, distribua requisitos ISO para sua equipe. Cada colaborador recebe suas tarefas e você acompanha o progresso em tempo real.', '/delegations'],
  ['Realize a auditoria interna', 'Crie uma auditoria interna, gere o checklist com IA, registre evidências e não conformidades. A plataforma sugere ações corretivas automaticamente.', '/audits'],
];
const MODULES: [string, string, string, string, string][] = [
  ['Flag', 'Jornada de Certificação', 'Guia passo a passo com todas as etapas obrigatórias para obter a certificação. Indica o que está concluído, pendente e atrasado.', 'text-blue-600 bg-blue-50', '/certification-journey'],
  ['FileText', 'Documentos', 'Crie, revise, aprove e publique documentos ISO (procedimentos, políticas, manuais). Use a IA para gerar o rascunho — edite e publique em minutos.', 'text-violet-600 bg-violet-50', '/documents'],
  ['ClipboardCheck', 'Auditorias', 'Planeje e execute auditorias internas. Gere checklists automáticos por norma, registre não conformidades e acompanhe a resolução.', 'text-amber-600 bg-amber-50', '/audits'],
  ['ListChecks', 'Delegações', 'Distribua requisitos ISO entre os colaboradores. Acompanhe evidências entregues, KPIs e o progresso de cada pessoa da equipe.', 'text-teal-600 bg-teal-50', '/delegations'],
  ['TriangleAlert', 'Gestão de Riscos', 'Mapeie riscos do negócio com ajuda da IA, defina probabilidade/impacto e crie planos de tratamento. Revisão periódica integrada ao PDCA.', 'text-red-600 bg-red-50', '/action-plans'],
  ['TrendingUp', 'PDCA & Indicadores', 'Defina objetivos SMART, crie indicadores de desempenho e agende reuniões de análise crítica. A IA gera pautas e atas automaticamente.', 'text-green-600 bg-green-50', '/'],
  ['GraduationCap', 'Treinamentos', 'Crie cursos com questões geradas por IA, atribua trilhas de aprendizado à equipe e acompanhe taxas de conclusão e notas.', 'text-indigo-600 bg-indigo-50', '/trainings'],
  ['Users', 'Equipe & Departamentos', 'Cadastre departamentos, convide colaboradores e defina permissões por papel (Administrador, Gestor, Colaborador, Auditor).', 'text-slate-600 bg-slate-100', '/users'],
  ['MessageSquareWarning', 'Reclamações', 'Gerencie reclamações de clientes com formulário público configurável, rastreamento de prazo e histórico de tratamento.', 'text-orange-600 bg-orange-50', '/complaints'],
  ['GitBranch', 'Fluxos de Aprovação', 'Configure quem deve aprovar cada tipo de documento e em qual ordem. Aprovações por e-mail e notificações automáticas.', 'text-pink-600 bg-pink-50', '/approval-flows'],
  ['BarChart3', 'Painel Departamental', 'Visão consolidada por departamento: indicadores de desempenho, tarefas abertas, documentos atribuídos e histórico.', 'text-cyan-600 bg-cyan-50', '/departmental-panel'],
  ['Shield', 'Privacidade & LGPD', 'Gerencie o inventário de tratamento de dados (ROPA), DSARs (pedidos de titulares) e impactos de privacidade (DPIA). Disponível para ISO 27701.', 'text-blue-600 bg-blue-50', '/norms'],
];
const AI: [string, string, string][] = [
  ['FileText', 'Gerador de documentos', 'Gera rascunhos completos de POPs, políticas e manuais com base no perfil da sua empresa e nos requisitos ISO selecionados.'],
  ['ClipboardCheck', 'Checklist de auditoria', 'Cria automaticamente perguntas de auditoria específicas para cada cláusula da norma ativa.'],
  ['TriangleAlert', 'Sugestão de riscos', 'Identifica riscos típicos do segmento da empresa e propõe planos de tratamento estruturados com prazo e responsável.'],
  ['ListChecks', 'Plano de ação corretivo', 'Para cada não conformidade registrada, sugere causa raiz, ação imediata e ação de longo prazo.'],
  ['TrendingUp', 'Objetivos e indicadores', 'Propõe objetivos SMART e indicadores-chave alinhados às normas ativas, prontos para revisão.'],
  ['Layers', 'Fundação do SGI', 'Gera escopo, política, matriz RACI e objetivos estratégicos personalizados em paralelo, em segundos.'],
  ['GraduationCap', 'Questões de treinamento', 'A partir do conteúdo do curso, cria questões de múltipla escolha para avaliar o aprendizado dos colaboradores.'],
  ['Users', 'Partes interessadas', 'Sugere stakeholders típicos do negócio com necessidades, expectativas e requisitos pré-preenchidos.'],
];
const ROLES: [string, string, string[]][] = [
  ['Administrador', 'border-l-blue-600', ['Acesso total à plataforma', 'Convida e gerencia todos os usuários', 'Configura fluxos de aprovação e SMTP', 'Visualiza custos de IA e log de atividades']],
  ['Gestor', 'border-l-teal-600', ['Cria e gerencia documentos e delegações', 'Realiza e acompanha auditorias', 'Visualiza painéis departamentais', 'Não gerencia configurações de conta']],
  ['Colaborador', 'border-l-orange-500', ['Acessa o painel pessoal e suas tarefas', 'Envia evidências para requisitos delegados', 'Visualiza documentos da biblioteca', 'Realiza treinamentos obrigatórios']],
  ['Auditor', 'border-l-red-600', ['Acessa auditorias para as quais foi atribuído', 'Visualiza evidências e requisitos (somente leitura)', 'Registra não conformidades durante auditoria', 'Sem acesso a configurações ou documentos internos']],
];
const FAQS: [string, string][] = [
  ['Por onde começo se sou novo na plataforma?', 'Siga a Jornada de Certificação: departamentos, usuários, configuração de documentos, fluxos de aprovação, delegações e auditoria interna.'],
  ['Os documentos gerados pela IA precisam de revisão?', 'Sim. A IA é um ponto de partida: todo documento é salvo como rascunho e deve ser revisado e aprovado antes da publicação.'],
  ['Como funciona a delegação de requisitos?', 'Cada requisito das normas ativas pode ser atribuído a um colaborador com prazo. Ele entrega a evidência e o gestor aprova ou devolve com ressalva.'],
  ['Posso ter múltiplas normas ativas ao mesmo tempo?', 'Sim. As normas compartilham a estrutura de alto nível (cláusulas 4 a 10), o que permite um Sistema de Gestão Integrado.'],
  ['O que é uma não conformidade (NC)?', 'É o não atendimento a um requisito. Toda NC deve ser registrada e tratada por uma ação corretiva (§10.2).'],
  ['Como altero as permissões de um colaborador?', 'Em Organização › Usuários, clique no ícone de edição e altere o papel.'],
  ['Posso importar documentos que já existem na empresa?', 'Sim, pela Base Documental de Legado na Jornada de Certificação. A IA classifica cada arquivo e cria as delegações.'],
  ['Os dados da minha empresa ficam separados dos outros clientes?', 'Sim. Cada empresa (tenant) tem seus dados isolados; parceiros acessam apenas os clientes vinculados à sua conta.'],
];

export default function Help() {
  const nav = useNavigate();
  const [open, setOpen] = useState<number | null>(null);
  const Doubt = ({ to }: { to: string }) => <button onClick={() => nav(to)} className="mt-2 flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"><CircleHelp className="h-3 w-3" />Com dúvida?</button>;
  return (
    <div className="mx-auto max-w-[620px] px-4 py-6">
      <div className="mb-6 rounded-xl bg-gradient-to-br from-blue-700 to-blue-900 p-6 text-white">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold opacity-90"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15"><Sparkles className="h-4 w-4" /></span>CENTRAL DE AJUDA</div>
        <h1 className="text-xl font-bold">Bem-vindo ao Logan Compliance</h1>
        <p className="mt-2 text-sm opacity-90">O Logan Compliance facilita a conquista e manutenção de certificações ISO — documentação, auditorias, delegações, riscos e muito mais, tudo integrado com Inteligência Artificial para economizar tempo e garantir conformidade.</p>
        <div className="mt-4 flex gap-2">{['ISO 9001', 'ISO 14001', 'ISO 27001', 'ISO 27701'].map(n => <span key={n} className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold">{n}</span>)}</div>
      </div>
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><Flag className="h-4 w-4 text-blue-600" />Primeiros Passos — Jornada de Certificação</h2>
      <div className="mb-8 grid grid-cols-2 gap-3">{STEPS.map(([t, d, to], i) => <Card key={t} className="flex gap-3 p-4"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white">{i + 1}</span><div><div className="text-sm font-semibold">{t}</div><p className="mt-1 text-[11px] leading-relaxed text-slate-500">{d}</p><Doubt to={to} /></div></Card>)}</div>
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4 text-blue-600" />Módulos da Plataforma</h2>
      <div className="mb-8 grid grid-cols-3 gap-3">{MODULES.map(([ic, t, d, c, to]) => <Card key={t} className="p-3.5"><span className={cx('mb-2 flex h-7 w-7 items-center justify-center rounded-md', c)}><Icon name={ic} className="h-4 w-4" /></span><div className="text-xs font-semibold">{t}</div><p className="mt-1 text-[10px] leading-relaxed text-slate-500">{d}</p><Doubt to={to} /></Card>)}</div>
      <div className="mb-8 rounded-xl border border-violet-100 bg-violet-50/40 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Zap className="h-4 w-4 text-violet-600" />Inteligência Artificial no Logan Compliance</h2>
        <p className="mb-4 text-[11px] text-slate-600">A IA está integrada em todos os módulos e usa os dados reais da sua empresa para gerar conteúdo personalizado. Ela é um <b>ponto de partida</b> — revise sempre antes de publicar.</p>
        <div className="grid grid-cols-2 gap-2.5">{AI.map(([ic, t, d]) => <div key={t} className="flex gap-2.5 rounded-lg border border-slate-200 bg-white p-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-600"><Icon name={ic} className="h-3.5 w-3.5" /></span><div><div className="text-[11px] font-semibold">{t}</div><p className="text-[10px] text-slate-500">{d}</p></div></div>)}</div>
        <div className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800"><Star className="h-3.5 w-3.5 shrink-0" /><span><b>Dica:</b> Antes de usar a IA, certifique-se de que o Perfil da Empresa está completo (CNPJ, segmento, escopo, responsável). Quanto mais informações, melhor o resultado gerado.</span></div>
      </div>
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><UsersIcon className="h-4 w-4 text-blue-600" />Papéis e Permissões</h2>
      <div className="mb-8 grid grid-cols-2 gap-3">{ROLES.map(([t, c, items]) => <Card key={t} className={cx('border-l-4 p-4', c)}><div className="mb-2 text-sm font-semibold">{t}</div>{items.map(x => <div key={x} className="flex items-center gap-1.5 py-0.5 text-[11px] text-slate-600"><CheckCircle2 className="h-3 w-3 text-green-500" />{x}</div>)}</Card>)}</div>
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><CircleHelp className="h-4 w-4 text-blue-600" />Perguntas Frequentes</h2>
      <Card className="mb-6">{FAQS.map(([q, a], i) => <div key={q} className="border-b border-slate-100 last:border-0"><button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between px-4 py-3 text-left text-[11px] font-semibold">{q}<ChevronDown className={cx('h-3.5 w-3.5 text-slate-400 transition', open === i && 'rotate-180')} /></button>{open === i && <p className="px-4 pb-3 text-[11px] text-slate-600">{a}</p>}</div>)}</Card>
      <button onClick={() => nav('/support')} className="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-blue-200">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Award className="h-5 w-5" /></span>
        <div className="flex-1"><div className="text-sm font-semibold">Ainda com dúvidas?</div><p className="text-[11px] text-slate-500">Use o botão <b>"Suporte"</b> no menu lateral para abrir um chamado. Você também pode usar o <b>assistente IA</b> (ícone de chat no canto inferior direito) — ele responde dúvidas sobre a plataforma e sobre requisitos ISO em linguagem simples.</p></div>
        <ArrowRight className="h-4 w-4 text-slate-400" />
      </button>
    </div>
  );
}
