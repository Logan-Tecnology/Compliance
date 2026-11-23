import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleHelp, Eye, LogOut, Search, Settings, Bot, Send, X, Sparkles, CheckCircle2, AlertCircle, Info, RotateCcw, Shield } from 'lucide-react';
import { aiService } from '@/services/aiService';
import { useStore, useData, journeyStats, activeNormDefs } from '@/store/complianceStore';
import { useAuth } from '@/store/AuthContext';
import { Icon, cx, Modal, Button } from '@/components/compliance/ui';
import { NORMS } from '@/data/compliance/norms';

// ---------------- Toasts ----------------
export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[80] flex flex-col gap-2">
      {toasts.map(t => (
        <div key={t.id} className={cx('animate-in pointer-events-auto flex items-center gap-2 rounded-lg border bg-white px-4 py-3 text-sm shadow-lg',
          t.kind === 'success' ? 'border-green-200 text-green-800' : t.kind === 'error' ? 'border-red-200 text-red-700' : 'border-blue-200 text-blue-800')}>
          {t.kind === 'success' ? <CheckCircle2 className="h-4 w-4" /> : t.kind === 'error' ? <AlertCircle className="h-4 w-4" /> : <Info className="h-4 w-4" />}{t.msg}
        </div>
      ))}
    </div>
  );
}

// ---------------- Page meta ----------------
export const PAGE_HELP: Record<string, string> = {
  '/': 'Visão consolidada dos itens do SGI que requerem atenção: delegações, alertas do dia, prontidão para auditoria e o ciclo PDCA.',
  '/departmental-panel': 'Acompanhe processos, KPIs, riscos e conformidade de cada departamento.',
  '/norms': 'Ative as normas ISO desejadas. Cada norma ativa carrega automaticamente suas cláusulas e requisitos.',
  '/certification-journey': 'Guia passo a passo com todas as etapas obrigatórias para obter a certificação.',
  '/departments': 'Cadastre os departamentos da empresa e defina o responsável de cada área.',
  '/users': 'Convide colaboradores, defina papéis (Administrador, Gestor, Usuário, Auditor) e vincule departamentos.',
  '/doc-config': 'Defina prefixo, numeração, validade, cor e seções de cada tipo de documento do SGI.',
  '/approval-flows': 'Configure quem revisa e quem aprova cada documento antes da publicação.',
  '/delegations': 'Distribua os requisitos das normas entre os colaboradores e acompanhe a entrega.',
  '/audits': 'Planeje e execute auditorias internas com checklist gerado por IA, evidências e não conformidades.',
  '/documents': 'Sistema de Gestão Documental: torre de controle, saúde documental e geração de documentos com IA.',
  '/calendar': 'Eventos críticos dos próximos 90 dias — auditorias, prazos, reuniões e vencimentos.',
  '/trainings': 'Crie treinamentos com questões, atribua a usuários/departamentos e acompanhe notas (ISO 7.2 e 7.3).',
  '/pendencias': 'Quem tem treinamentos e tarefas em aberto — os com mais pendências aparecem primeiro.',
  '/complaints': 'Registro e tratamento de reclamações com protocolo único e SLA (ISO 9001 §10.2).',
  '/qualidade': 'Não conformidades, satisfação do cliente e melhoria contínua (ISO 9001 cláusulas 8, 9 e 10).',
  '/support': 'Tire dúvidas com o assistente de IA e consulte as perguntas frequentes.',
  '/help': 'Central de ajuda com os primeiros passos, módulos, papéis e perguntas frequentes.',
  '/settings': 'Dados da empresa usados nos cabeçalhos dos documentos, segurança, SMTP, white-label e alertas.',
  '/email-templates': 'Personalize os e-mails enviados pela plataforma.',
  '/smtp-settings': 'Configure um servidor SMTP próprio para envio de notificações.',
  '/suppliers': 'Cadastro e qualificação de fornecedores (ISO 9001 §8.4).',
  '/interested-parties': 'Partes interessadas internas e externas, suas necessidades e expectativas (§4.2).',
  '/action-plans': 'Planos de ação corretiva, preventiva e de melhoria.',
  '/activity-log': 'Rastreabilidade completa de todas as ações realizadas no sistema.',
  '/legacy-import': 'Importe documentos existentes para a IA analisar e criar as delegações.',
};

export function HelpButton({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const key = Object.keys(PAGE_HELP).find(k => path === k || path.startsWith(k + '/'));
  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)} className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100"><CircleHelp className="h-4 w-4" /></button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="animate-in absolute left-0 top-10 z-40 w-80 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-xl">
            <div className="mb-1 flex items-center gap-2 font-semibold text-slate-900"><Sparkles className="h-4 w-4 text-purple-600" />Sobre esta tela</div>
            {key ? PAGE_HELP[key] : 'Use o assistente (ícone no canto inferior direito) para tirar dúvidas sobre esta tela.'}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Header pieces ----------------
export function LangSelect() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState('PT-BR');
  const opts = [['BR', 'PT-BR'], ['US', 'EN'], ['ES', 'ES']];
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
        <span className="text-[11px]">{opts.find(o => o[1] === lang)?.[0]}</span>{lang}<ChevronDown className="h-3 w-3 text-slate-400" />
      </button>
      {open && <>
        <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <div className="absolute right-0 top-8 z-40 w-28 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {opts.map(([f, l]) => <button key={l} onClick={() => { setLang(l); setOpen(false); }} className={cx('flex w-full gap-2 px-3 py-1.5 text-left text-xs hover:bg-slate-50', l === lang && 'font-semibold text-blue-700')}><span>{f}</span>{l}</button>)}
        </div>
      </>}
    </div>
  );
}

export function Notifications() {
  const { data, update } = useStore();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const list = data?.notifications ?? [];
  const unread = list.filter(n => !n.read).length;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative rounded-md p-1.5 text-slate-600 hover:bg-slate-100">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1 text-[9px] font-bold leading-4 text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && <>
        <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <div className="animate-in absolute right-0 top-10 z-40 w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-semibold">Notificações</span>
            {unread > 0 && <button onClick={() => update(d => d.notifications.forEach(n => (n.read = true)))} className="text-xs font-medium text-blue-600 hover:underline">Marcar todas como lidas</button>}
          </div>
          <div className="scroll-thin max-h-96 overflow-y-auto">
            {list.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-400">Nenhuma notificação</p>}
            {list.map(n => (
              <button key={n.id} onClick={() => { update(d => { const x = d.notifications.find(y => y.id === n.id); if (x) x.read = true; }); setOpen(false); nav(n.to); }}
                className={cx('flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50', !n.read && 'bg-blue-50/40')}>
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-slate-200' : 'bg-blue-500')} />
                <span><span className="block text-sm font-medium text-slate-800">{n.title}</span><span className="block text-xs text-slate-500">{n.body}</span>
                  <span className="mt-1 block text-[10px] text-slate-400">{new Date(n.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span></span>
              </button>
            ))}
          </div>
        </div>
      </>}
    </div>
  );
}

export function useNavItems() {
  const { data } = useStore();
  return useMemo(() => {
    const items: { label: string; to: string; group?: string }[] = [
      { label: 'Dashboard', to: '/' }, { label: 'Painel Departamental', to: '/departmental-panel' }, { label: 'Minhas Normas', to: '/norms' },
      { label: 'Jornada de Certificação', to: '/certification-journey' }, { label: 'Departamentos', to: '/departments' }, { label: 'Usuários', to: '/users' },
      { label: 'Config. Documentos', to: '/doc-config' }, { label: 'Fluxo de Aprovações', to: '/approval-flows' }, { label: 'Delegações', to: '/delegations' },
      { label: 'Auditoria', to: '/audits' }, { label: 'Documentos', to: '/documents' }, { label: 'Calendário', to: '/calendar' }, { label: 'Minhas Tarefas', to: '/user/tasks' },
      { label: 'Treinamentos', to: '/trainings' }, { label: 'Pendências', to: '/pendencias' }, { label: 'Reclamações', to: '/complaints' }, { label: 'Qualidade', to: '/qualidade' },
      { label: 'Suporte', to: '/support' }, { label: 'Ajuda', to: '/help' }, { label: 'Perfil da Empresa', to: '/settings' }, { label: 'Modelos de E-mail', to: '/email-templates' },
      { label: 'Config SMTP', to: '/smtp-settings' }, { label: 'Fornecedores', to: '/suppliers' }, { label: 'Partes Interessadas', to: '/interested-parties' },
      { label: 'Planos de Ação', to: '/action-plans' }, { label: 'Log de Atividades', to: '/activity-log' }, { label: 'Base Documental de Legado', to: '/legacy-import' },
    ];
    if (data) for (const n of NORMS.filter(x => data.activeNorms.includes(x.id))) items.push({ label: `${n.name} — Hub`, to: `/norms/${n.id}` });
    return items;
  }, [data]);
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useNavItems();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const { data } = useStore();
  const results = useMemo(() => {
    const s = q.toLowerCase().trim();
    const base = items.filter(i => !s || i.label.toLowerCase().includes(s)).map(i => ({ ...i, kind: 'Página' }));
    const extra: { label: string; to: string; kind: string }[] = [];
    if (s && data) {
      data.users.filter(u => u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s)).slice(0, 4).forEach(u => extra.push({ label: `${u.name} · ${u.email}`, to: '/users', kind: 'Usuário' }));
      data.trainings.filter(t => t.title.toLowerCase().includes(s)).slice(0, 4).forEach(t => extra.push({ label: t.title, to: `/trainings?id=${t.id}`, kind: 'Treinamento' }));
      data.documents.filter(dd => dd.title.toLowerCase().includes(s) || dd.code.toLowerCase().includes(s)).slice(0, 4).forEach(dd => extra.push({ label: `${dd.code} · ${dd.title}`, to: '/documents', kind: 'Documento' }));
    }
    return [...base, ...extra].slice(0, 14);
  }, [q, items, data]);
  useEffect(() => { if (open) { setQ(''); setIdx(0); } }, [open]);
  if (!open) return null;
  const go = (to: string) => { onClose(); nav(to); };
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-900/50 pt-24" onMouseDown={onClose}>
      <div className="animate-in w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input autoFocus value={q} onChange={e => { setQ(e.target.value); setIdx(0); }} placeholder="Buscar páginas, usuários, treinamentos, documentos..."
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(results.length - 1, i + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(0, i - 1)); }
              if (e.key === 'Enter' && results[idx]) go(results[idx].to);
            }}
            className="h-12 flex-1 text-sm outline-none" />
          <kbd className="rounded border border-slate-200 px-1.5 text-[10px] text-slate-400">ESC</kbd>
        </div>
        <div className="scroll-thin max-h-80 overflow-y-auto py-2">
          {results.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">Nenhum resultado</p>}
          {results.map((r, i) => (
            <button key={r.kind + r.to + r.label} onMouseEnter={() => setIdx(i)} onClick={() => go(r.to)} className={cx('flex w-full items-center justify-between px-4 py-2 text-left text-sm', i === idx ? 'bg-blue-50 text-blue-700' : 'text-slate-700')}>
              <span>{r.label}</span><span className="text-[10px] uppercase text-slate-400">{r.kind}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SearchTrigger() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-400 hover:border-slate-300">
        <Search className="h-3.5 w-3.5" />Buscar...<kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[9px]">Ctrl K</kbd>
      </button>
      <CommandPalette open={open} onClose={() => setOpen(false)} />
    </>
  );
}

// ---------------- User menu ----------------
export function UserMenu({ collapsed, extra, placement = 'bottom' }: { collapsed?: boolean; extra?: React.ReactNode; placement?: 'top' | 'bottom' }) {
  const { me, setState, reset, toast } = useStore();
  const { logout: signOut, isRole } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const logout = async () => {
    try { await signOut(); } catch {}
    setState(s => ({ ...s, session: { kind: null, accountId: null, tenantId: null, userId: null, impersonating: false } }));
    nav('/login');
  };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full p-0.5 hover:ring-2 hover:ring-blue-100" title={me.email}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="12" cy="9" r="4" /><path d="M4 20c1.5-4 5-5 8-5s6.5 1 8 5" /></svg></span>
        {!collapsed && <span className="sr-only">{me.name}</span>}
      </button>
      {open && <>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div className={cx('animate-in absolute z-50 w-[22rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl', placement === 'top' ? 'right-0 top-11' : 'bottom-12 left-0')}>
          <div className="flex items-center gap-3 px-5 py-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="12" cy="9" r="4" /><path d="M4 20c1.5-4 5-5 8-5s6.5 1 8 5" /></svg></span>
            <div><div className="text-sm font-semibold text-slate-800">{me.email}</div><div className="text-xs text-slate-400">{me.role}</div></div>
          </div>
          {extra}
          <button onClick={() => { setOpen(false); setAccount(true); }} className="flex w-full items-center gap-4 px-7 py-3 text-sm text-slate-700 hover:bg-slate-50"><Settings className="h-4 w-4 text-slate-500" />Gerenciar conta</button>
          <button onClick={logout} className="flex w-full items-center gap-4 px-7 py-3 text-sm text-slate-700 hover:bg-slate-50"><LogOut className="h-4 w-4 text-slate-500" />Sair</button>
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-center text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><Shield className="h-3.5 w-3.5" />Protegido por <b className="text-slate-700">Logan Compliance</b></span>
            <div className="mt-1 text-[11px] font-medium text-orange-500">Logan Compliance · SGI e ISO</div>
          </div>
        </div>
      </>}
      <Modal open={account} onClose={() => setAccount(false)} title="Gerenciar conta"
        footer={<Button variant="outline" onClick={() => setAccount(false)}>Fechar</Button>}>
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-400">Conta</div>
            <div className="font-semibold text-slate-800">{me.name}</div>
            <div className="text-slate-500">{me.email} · {me.role}</div>
          </div>
          {isRole('ADMIN') && (
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="mb-1 font-medium text-slate-800">Dados do cliente (Apenas Administrador)</div>
              <p className="mb-3 text-xs text-slate-500">As alterações são sincronizadas com o banco do Compliance. Somente administradores podem restaurar o estado inicial do cliente.</p>
              {!confirmReset
                ? <Button variant="outline" size="sm" onClick={() => setConfirmReset(true)}><RotateCcw className="h-3.5 w-3.5" />Restaurar dados do cliente</Button>
                : <div className="flex items-center gap-2"><span className="text-xs text-red-600">Todas as alterações serão perdidas.</span><Button variant="danger" size="sm" onClick={() => { reset(); setAccount(false); toast('Dados do cliente restaurados'); }}>Confirmar</Button><Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>Cancelar</Button></div>}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

// ---------------- Chatbot ----------------
const BOT_KB: [RegExp, string][] = [
  [/delega/i, 'Para delegar, acesse **Delegações** (Jornada › Delegações), expanda um módulo e escolha o responsável de cada requisito. Você também pode usar "Atribuir todos" para atribuir o módulo inteiro de uma vez.'],
  [/documento|pop|pol[ií]tica|procedimento/i, 'Em **Documentos › Meus Documentos** clique em "Gerar com IA", escolha o tipo (POP, Política, Manual, IT, Formulário ou Checklist), informe o contexto e revise o rascunho antes de enviar para aprovação.'],
  [/auditori/i, 'Em **Auditoria** crie uma nova auditoria, gere o checklist com IA na aba Planejamento, registre evidências e NCs e conclua para gerar o relatório final.'],
  [/treinament/i, 'Em **Treinamentos** crie um treinamento, adicione questões (manualmente ou com IA), publique e use "Atribuir Usuários / Departamentos". O relatório mostra notas, tentativas e permite gerar evidência.'],
  [/usu[aá]rio|convid/i, 'Em **Organização › Usuários** clique em "Convidar Usuário", informe o e-mail, o papel e os departamentos. O convite expira em 7 dias e pode ser reenviado.'],
  [/norma|iso/i, 'A plataforma suporta ISO 9001, ISO 14001, ISO 27001 e ISO 27701. Ative-as em **Minhas Normas**; cada norma ativa ganha um Hub com seus módulos.'],
  [/departamento/i, 'Em **Departamentos** você pode marcar os departamentos padrão em "Cadastrar rapidamente" ou criar um personalizado em "Novo Departamento", definindo o responsável.'],
  [/n[aã]o conformidade|nc\b/i, 'Uma não conformidade (NC) é o não atendimento a um requisito. Registre-a na auditoria ou em **Qualidade**, e crie um **Plano de Ação** corretiva (§10.2).'],
];
function botReply(q: string) {
  const hit = BOT_KB.find(([r]) => r.test(q));
  return hit ? hit[1] : 'Posso ajudar com delegações, documentos, auditorias, treinamentos, usuários, departamentos e normas ISO. Tente perguntar, por exemplo: "Como gerar um documento com IA?"';
}

export function ChatBot({ variant = 'bot' }: { variant?: 'bot' | 'chat' }) {
  const d = useData();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<{ from: 'bot' | 'me'; text: string }[]>([{ from: 'bot', text: 'Olá! Sou o assistente do Logan Compliance com IA integrada (GPT-4o). Como posso ajudar com a sua jornada ISO ou governança hoje?' }]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, typing]);

  const send = async () => {
    const t = text.trim();
    if (!t || typing) return;
    setMsgs(m => [...m, { from: 'me', text: t }]);
    setText('');
    setTyping(true);

    try {
      const historyContext = msgs.slice(-4).map(m => `${m.from === 'me' ? 'Usuário' : 'Assistente'}: ${m.text}`).join('\n');
      const activeNormsList = activeNormDefs(d).map(n => n.name).join(', ') || 'Nenhuma norma ativada no momento';
      const companyContext = d?.company?.name
        ? `\nContexto da Empresa Ativa:\n- Razão Social: ${d.company.name}${d.company.scope ? `\n- Escopo de Atuação: ${d.company.scope}` : ''}\n- Normas ISO Ativas: ${activeNormsList}`
        : '';

      const systemPrompt = `Você é o Assistente Inteligente especialista em Gestão Integrada (SGI) e Compliance da plataforma Logan Gestor (operando com modelo GPT-4o configurado no sistema).
Você domina os requisitos das normas ISO 9001 (Qualidade), ISO 14001 (Ambiental), ISO 27001 (Segurança da Informação), ISO 27701 (Privacidade) e LGPD.
${companyContext}
Oriente o usuário de forma prática, direta e cortês em português brasileiro, levando em consideração o contexto e as normas ativas da empresa.
Explique requisitos, como registrar evidências, boas práticas de auditoria e como utilizar os módulos da plataforma (Delegações, Documentos/SGD, Auditorias, Treinamentos, Planos de Ação, Partes Interessadas, Riscos e Organização).
Mantenha respostas concisas (até 3 parágrafos ou lista de tópicos).`;

      const prompt = `${historyContext ? `Histórico recente da conversa:\n${historyContext}\n\n` : ''}Pergunta do usuário: ${t}`;
      const res = await aiService.generate({
        prompt,
        systemPrompt,
        temperature: 0.7,
        maxTokens: 1000,
      });

      if (res?.success && res.result && res.result.trim()) {
        const replyText = res.result.trim();
        setMsgs(m => [...m, { from: 'bot', text: replyText }]);
      } else {
        setMsgs(m => [...m, { from: 'bot', text: botReply(t) }]);
      }
    } catch {
      setMsgs(m => [...m, { from: 'bot', text: botReply(t) }]);
    } finally {
      setTyping(false);
    }
  };
  return (
    <>
      {open && (
        <div className="animate-in fixed bottom-24 right-6 z-50 flex h-[30rem] w-96 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-gradient-to-r from-blue-700 to-indigo-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2"><Bot className="h-5 w-5" /><div><div className="text-sm font-semibold">Assistente Logan Compliance</div><div className="text-[11px] opacity-80">Responde dúvidas sobre a plataforma e normas ISO</div></div></div>
            <button onClick={() => setOpen(false)}><X className="h-4 w-4" /></button>
          </div>
          <div className="scroll-thin flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {msgs.map((m, i) => (
              <div key={i} className={cx('max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm', m.from === 'me' ? 'ml-auto bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700')}>
                {m.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                  part.startsWith('**') && part.endsWith('**')
                    ? <strong key={idx}>{part.slice(2, -2)}</strong>
                    : <React.Fragment key={idx}>{part}</React.Fragment>
                )}
              </div>
            ))}
            {typing && <div className="w-16 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-400">...</div>}
            <div ref={endRef} />
          </div>
          <div className="flex gap-2 border-t border-slate-100 p-3">
            <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Digite sua pergunta..." className="input" />
            <button onClick={send} className="rounded-lg bg-blue-600 px-3 text-white hover:bg-blue-700"><Send className="h-4 w-4" /></button>
          </div>
        </div>
      )}
      <button onClick={() => setOpen(!open)} className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-blue-700 text-white shadow-lg hover:bg-blue-800">
        {variant === 'bot' ? <Bot className="h-6 w-6" /> : <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>}
      </button>
    </>
  );
}

// ---------------- Admin sidebar ----------------
function SideLink({ to, icon, label, small, end, badge }: { to: string; icon: string; label: string; small?: boolean; end?: boolean; badge?: string }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx('flex items-center gap-3 rounded-lg transition', small ? 'px-3 py-1.5 text-[13px]' : 'px-3 py-2.5 text-[15px]',
      isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
      <Icon name={icon} className={cx(small ? 'h-3.5 w-3.5' : 'h-5 w-5', 'shrink-0 opacity-80')} />
      <span className="flex-1 truncate">{label}</span>
      {badge && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">{badge}</span>}
    </NavLink>
  );
}

function Group({ icon, label, to, open, setOpen, children, activeMatch }: { icon: string; label: string; to?: string; open: boolean; setOpen: (v: boolean) => void; children: React.ReactNode; activeMatch: boolean }) {
  const nav = useNavigate();
  return (
    <div>
      <div className={cx('flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition', activeMatch ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
        <button className="flex flex-1 items-center gap-3 text-left" onClick={() => { if (to) nav(to); setOpen(true); }}>
          <Icon name={icon} className="h-5 w-5 shrink-0 opacity-80" /><span className="truncate">{label}</span>
        </button>
        <button onClick={() => setOpen(!open)} className="text-slate-400">{open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
      </div>
      {open && <div className="ml-5 border-l border-slate-200 pl-2">{children}</div>}
    </div>
  );
}

const JOURNEY_LINKS = [
  ['/departments', 'Building2', 'Departamentos'], ['/users', 'Users', 'Usuários'], ['/doc-config', 'SlidersHorizontal', 'Config. Documentos'],
  ['/approval-flows', 'GitBranch', 'Fluxo de Aprovações'], ['/delegations', 'ClipboardList', 'Delegações'], ['/audits', 'ClipboardCheck', 'Auditoria'],
];
const ORG_LINKS = [
  ['/departments', 'Building2', 'Departamentos'], ['/users', 'Users', 'Usuários'], ['/settings', 'Settings', 'Perfil da Empresa'], ['/email-templates', 'Mail', 'Modelos de E-mail'],
  ['/smtp-settings', 'Server', 'Config SMTP'], ['/suppliers', 'Truck', 'Fornecedores'], ['/interested-parties', 'Users', 'Partes Interessadas'], ['/action-plans', 'ListChecks', 'Planos de Ação'], ['/activity-log', 'Activity', 'Log de Atividades'],
];

export function AdminSidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const { data, me } = useStore();
  const loc = useLocation();
  const p = loc.pathname;
  const [normsOpen, setNormsOpen] = useState(true);
  const [journeyOpen, setJourneyOpen] = useState(true);
  const [orgOpen, setOrgOpen] = useState(true);
  const [openNorm, setOpenNorm] = useState<number | null>(null);
  if (!data) return null;
  const js = journeyStats(data);
  const norms = activeNormDefs(data);
  const logo = data.company.whiteLabel.logo || '/logo.png';

  if (collapsed) {
    const icons: [string, string][] = [['/', 'LayoutGrid'], ['/departmental-panel', 'BarChart3'], ['/norms', 'BookOpen'], ['/certification-journey', 'Flag'], ['/documents', 'FileText'], ['/calendar', 'CalendarDays'], ['/user/tasks', 'Briefcase'], ['/trainings', 'GraduationCap'], ['/pendencias', 'ClipboardList'], ['/complaints', 'MessageSquareWarning'], ['/qualidade', 'ShieldCheck'], ['/support', 'Headphones'], ['/help', 'CircleHelp'], ['/settings', 'Building2']];
    if (me.role === 'Administrador') icons.push(['/admin', 'Settings']);
    return (
      <aside className="relative flex w-16 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-[66px] items-center justify-center border-b border-slate-100"><img src="/favicon.png" className="h-8 w-8" /></div>
        <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-3">
          {icons.map(([to, ic]) => <NavLink key={to} to={to} className={({ isActive }) => cx('rounded-lg p-2.5', isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50')}><Icon name={ic} className="h-5 w-5" /></NavLink>)}
        </nav>
        <div className="flex justify-center border-t border-slate-100 py-3"><UserMenu collapsed /></div>
        <button onClick={() => setCollapsed(false)} className="absolute -right-3 top-1/2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm"><ChevronRight className="h-3.5 w-3.5" /></button>
      </aside>
    );
  }

  return (
    <aside className="relative flex w-[238px] shrink-0 flex-col border-r border-slate-200 bg-white">
      <Link to="/" className="flex h-[66px] items-center border-b border-slate-100 px-4"><img src={logo} alt="Logo" className="h-8 max-w-[150px] object-contain" /></Link>
      <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-2 py-3">
        <SideLink to="/" icon="LayoutGrid" label="Dashboard" />
        <SideLink to="/departmental-panel" icon="BarChart3" label="Painel Departamental" />
        <Group icon="BookOpen" label="Minhas Normas" to="/norms" open={normsOpen} setOpen={setNormsOpen} activeMatch={p.startsWith('/norms')}>
          {norms.length === 0 && <p className="px-3 py-1.5 text-xs text-slate-400">Nenhuma norma ativa</p>}
          {norms.map(n => {
            const active = p === `/norms/${n.id}`;
            const isOpen = openNorm === n.id || active;
            return (
              <div key={n.id}>
                <NavLink to={`/norms/${n.id}`} onClick={() => setOpenNorm(isOpen && openNorm === n.id ? null : n.id)} className={cx('flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px]', active && !loc.search ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
                  <Shield className="h-3.5 w-3.5 opacity-70" /><span className="flex-1">{n.name}</span>{n.code === '27701' ? (isOpen ? <ChevronUp className="h-3 w-3 text-slate-400" /> : <ChevronRight className="h-3 w-3 text-slate-400" />) : <ChevronRight className="h-3 w-3 text-slate-400" />}
                </NavLink>
                {n.code === '27701' && isOpen && (
                  <NavLink to={`/norms/${n.id}?section=privacidade`} className={() => cx('ml-4 flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px]', active && loc.search.includes('privacidade') ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-600 hover:bg-slate-50')}>
                    <Shield className="h-3 w-3 opacity-70" />Privacidade & LGPD
                  </NavLink>
                )}
              </div>
            );
          })}
        </Group>
        <Group icon="Flag" label="Jornada de Certificação" to="/certification-journey" open={journeyOpen} setOpen={setJourneyOpen} activeMatch={p === '/certification-journey'}>
          <Link to="/certification-journey" className="mx-0 my-1.5 block rounded-lg border border-blue-100 bg-blue-50/60 p-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-blue-700"><span>🚀 1ª CERTIFICAÇÃO</span><span>{js.certPct}%</span></div>
            <div className="mt-1.5 h-1 rounded bg-blue-100"><div className="h-1 rounded bg-blue-600" style={{ width: `${js.certPct}%` }} /></div>
            <div className="mt-1.5 flex gap-1">{data.journey.map((s, i) => <span key={s.id} className={cx('h-1 flex-1 rounded', s.completed ? (i % 2 ? 'bg-blue-400' : 'bg-green-500') : 'bg-slate-200')} />)}</div>
            <div className="mt-1.5 text-[10px] text-blue-700">Passo {Math.min(6, js.completed + 1)} de 6</div>
          </Link>
          {JOURNEY_LINKS.map(([to, ic, l]) => <SideLink key={to} to={to} icon={ic} label={l} small />)}
        </Group>
        <SideLink to="/documents" icon="FileText" label="Documentos" />
        <SideLink to="/calendar" icon="CalendarDays" label="Calendário" />
        <SideLink to="/user/tasks" icon="Briefcase" label="Minhas Tarefas" />
        <SideLink to="/trainings" icon="GraduationCap" label="Treinamentos" />
        <SideLink to="/pendencias" icon="ClipboardList" label="Pendências" />
        <SideLink to="/complaints" icon="MessageSquareWarning" label="Reclamações" />
        <SideLink to="/qualidade" icon="ShieldCheck" label="Qualidade" />
        <SideLink to="/support" icon="Headphones" label="Suporte" />
        <SideLink to="/help" icon="CircleHelp" label="Ajuda" badge="Novo!" />
        {me.role === 'Administrador' && <SideLink to="/admin" icon="Settings" label="Administração" />}
        <Group icon="Building2" label="Organização" open={orgOpen} setOpen={setOrgOpen} activeMatch={ORG_LINKS.some(([to]) => p === to)}>
          {ORG_LINKS.map(([to, ic, l]) => <SideLink key={to + l} to={to} icon={ic} label={l} small />)}
        </Group>
      </nav>
      <div className="border-t border-slate-100 px-4 py-3"><UserMenu /></div>
      <button onClick={() => setCollapsed(true)} className="absolute -right-3 top-1/2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm"><ChevronLeft className="h-3.5 w-3.5" /></button>
    </aside>
  );
}

// ---------------- Impersonation banner ----------------
export function ImpersonationBanner() {
  const { state, tenant, setState } = useStore();
  const nav = useNavigate();
  if (!state.session.impersonating || !tenant) return null;
  const exit = () => { setState(s => ({ ...s, session: { ...s.session, tenantId: null, impersonating: false } })); nav('/partner'); };
  return (
    <div className="flex items-center justify-between gap-4 bg-amber-400 px-6 py-2.5 text-[15px] text-slate-800">
      <div className="flex items-center gap-3"><Eye className="h-4 w-4" /><span>Você está visualizando o portal como <b>{tenant.name}</b>. Todas as ações são reais.</span></div>
      <button onClick={exit} className="flex items-center gap-2 whitespace-nowrap rounded-md border border-amber-600/40 bg-amber-300/40 px-3 py-1.5 text-sm hover:bg-amber-300"><LogOut className="h-4 w-4" />Sair da impersonação</button>
    </div>
  );
}

// ---------------- Journey footer ----------------
export function JourneyFooter() {
  const { data, update, toast, log } = useStore();
  const loc = useLocation();
  const nav = useNavigate();
  if (!data) return null;
  const idx = data.journey.findIndex(s => s.route === loc.pathname);
  if (idx < 0) return null;
  const step = data.journey[idx];
  const next = data.journey[idx + 1];
  const complete = (advance: boolean) => {
    update(d => { d.journey[idx].completed = true; d.journey[idx].checklist.forEach(c => (c.done = true)); });
    log('Jornada', `Passo ${step.id} concluído`, `#${step.id}`);
    toast(`Passo ${step.id} — ${step.short} concluído`);
    if (advance && next) nav(next.route);
  };
  return (
    <div className="sticky bottom-0 z-20 flex items-center gap-4 bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-700 px-5 py-2.5 text-white">
      <Button variant="ghost" size="sm" className="border border-white/30 text-white hover:bg-white/10" onClick={() => nav('/certification-journey')}><ChevronLeft className="h-4 w-4" />Voltar para Jornada</Button>
      <div className="flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs"><Icon name="Flag" className="h-3.5 w-3.5" /><b>Passo {step.id} de 6</b><span className="opacity-70">· {step.short}</span></div>
        <div className="flex gap-1">{data.journey.map((s, i) => <span key={s.id} className={cx('h-1 flex-1 rounded', i === idx ? 'bg-white' : s.completed ? 'bg-green-400' : 'bg-white/25')} />)}</div>
      </div>
      <Button variant="ghost" className="border border-white/40 font-semibold text-white hover:bg-white/10" onClick={() => complete(false)} disabled={step.completed}>
        {step.completed ? 'Passo concluído' : 'Concluir passo'}<ChevronRight className="h-4 w-4" />
      </Button>
      {next && <Button variant="amber" onClick={() => complete(true)}>Concluir e avançar: {next.short}<ChevronRight className="h-4 w-4" /></Button>}
      <div className="w-14" />
    </div>
  );
}
