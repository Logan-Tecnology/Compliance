import React, { Suspense, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, matchPath, useNavigate } from 'react-router-dom';
import { MessageSquare, ChevronDown, ChevronUp, Shield, Lock, ArrowLeftRight } from 'lucide-react';
import { useStore, activeNormDefs } from '@/store/complianceStore';
import { AdminSidebar, ChatBot, HelpButton, ImpersonationBanner, JourneyFooter, SearchTrigger, UserMenu, Toasts, LangSelect, Notifications } from '@/components/compliance/Shell';
import { Icon, cx, Modal, Button, Field } from '@/components/compliance/ui';
import { normById } from '@/data/compliance/norms';

const TITLES: [string, string][] = [
  ['/', 'Dashboard'], ['/departmental-panel', 'Painel Departamental'], ['/norms', 'Minhas Normas'], ['/norms/:id', '__norm'],
  ['/certification-journey', 'Jornada de Certificação'], ['/legacy-import', 'Base Documental de Legado'], ['/departments', 'Departamentos'], ['/users', 'Usuários'],
  ['/doc-config', ''], ['/approval-flows', 'Fluxos de Aprovação'], ['/delegations', 'Central de Delegações'], ['/audits', 'Engine de Auditoria'], ['/audits/:id', '__audit'],
  ['/documents', 'SGD — Sistema de Gestão Documental'], ['/documents/:id', 'Documento'], ['/calendar', 'Calendário'], ['/trainings', ''], ['/trainings/:id/report', 'Relatório de Treinamento'],
  ['/pendencias', 'Pendências por colaborador'], ['/complaints', 'Reclamações'], ['/qualidade', 'Qualidade'], ['/support', 'Suporte'], ['/help', 'Central de Ajuda'],
  ['/settings', 'Perfil da Empresa'], ['/email-templates', ''], ['/smtp-settings', ''], ['/suppliers', 'Gestão de Fornecedores'], ['/interested-parties', 'Partes Interessadas'],
  ['/action-plans', 'Planos de Ação'], ['/activity-log', 'Log de Atividades'],
];

function useTitle() {
  const { pathname } = useLocation();
  const { data } = useStore();
  for (const [pat, t] of [...TITLES].reverse()) {
    const m = matchPath(pat, pathname);
    if (m) {
      if (t === '__norm') { const n = normById(Number(m.params.id)); return n ? `${n.name} — Hub` : 'Norma'; }
      if (t === '__audit') return data?.audits.find(a => a.id === m.params.id)?.title ?? 'Auditoria';
      return t;
    }
  }
  return '';
}

export function RequireAuth({ kind, children }: { kind: 'partner' | 'tenant' | 'user'; children: React.ReactNode }) {
  const { state, data } = useStore();
  const s = state.session;
  if (!s.kind) return <Navigate to="/login" replace />;
  if (kind === 'partner') return s.kind === 'partner' ? <>{children}</> : <Navigate to="/" replace />;
  if (!s.tenantId || !data) return <Navigate to={s.kind === 'partner' ? '/partner' : '/login'} replace />;
  if (kind === 'tenant' && s.kind === 'user') {
    const u = data.users.find(x => x.id === s.userId);
    if (!u || (u.role !== 'Administrador' && u.role !== 'Gestor')) return <Navigate to="/user/painel" replace />;
  }
  return <>{children}</>;
}

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const title = useTitle();
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <AdminSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><HelpButton path={pathname} /></div>
          <div className="flex items-center gap-4"><SearchTrigger /><LangPill /><NotificationsBell /></div>
        </header>
        <ImpersonationBanner />
        <main className="scroll-thin flex-1 overflow-y-auto">
          <div key={pathname} className="animate-in"><Suspense fallback={<PageLoader />}><Outlet /></Suspense></div>
        </main>
        <JourneyFooter />
      </div>
      <ChatBot />
      <Toasts />
    </div>
  );
}

const LangPill = LangSelect;
const SimpleLang = LangSelect;
const NotificationsBell = Notifications;

// ---------------- Partner layout ----------------
export function PartnerLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="flex w-[238px] shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-[66px] items-center gap-2.5 border-b border-slate-100 px-4">
          <img src="/favicon.png" className="h-8 w-8" alt="" /><span className="whitespace-nowrap text-[17px] font-bold text-blue-800">Logan Compliance</span>
        </div>
        <nav className="flex-1 px-2 py-4">
          <NavLink to="/partner" className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px]', isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
            <Icon name="Building2" className="h-5 w-5" />Meus Clientes
          </NavLink>
        </nav>
        <div className="border-t border-slate-100 px-4 py-3"><UserMenu /></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3"><h2 className="text-lg font-semibold">Meus Clientes</h2><HelpButton path="/partner" /></div>
          <SimpleLang />
        </header>
        <main className="scroll-thin flex-1 overflow-y-auto"><Suspense fallback={<PageLoader />}><Outlet /></Suspense></main>
      </div>
      <Toasts />
    </div>
  );
}

// ---------------- Collaborator layout ----------------
export function CollaboratorLayout() {
  const { data, me, state, toast, log } = useStore();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [normsOpen, setNormsOpen] = useState(true);
  const [sugg, setSugg] = useState(false);
  const [sText, setSText] = useState(''); const [sType, setSType] = useState('Sugestão');
  if (!data) return null;
  const norms = activeNormDefs(data);
  const isAdmin = state.session.kind === 'partner' || ['Administrador', 'Gestor'].includes(me.role);
  const titles: Record<string, string> = { '/user/painel': 'Meu Painel', '/user/tasks': 'Tarefas', '/user/documents': 'Documentos', '/user/trainings': 'Treinamentos', '/user/support': 'Suporte' };
  const title = titles[pathname] ?? (pathname.startsWith('/user/norms') ? 'Normas' : pathname.startsWith('/user/trainings/') ? 'Treinamento' : '');
  const link = (to: string, icon: string, label: string) => (
    <NavLink to={to} className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm', isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50')}>
      <Icon name={icon} className="h-4 w-4 opacity-80" />{label}
    </NavLink>
  );
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="flex w-[192px] shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-[58px] items-center gap-2 border-b border-slate-100 px-3">
          <img src={data.company.whiteLabel.favicon || '/favicon.png'} className="h-6 w-6" alt="" />
          <div className="leading-tight"><div className="text-[13px] font-bold text-slate-900">{data.company.whiteLabel.platformName}</div><div className="text-[10px] text-blue-600">Portal do Colaborador</div></div>
        </div>
        <nav className="flex-1 space-y-0.5 px-2 py-3">
          {link('/user/painel', 'LayoutGrid', 'Meu Painel')}
          <button onClick={() => setNormsOpen(!normsOpen)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <Icon name="BookOpen" className="h-4 w-4 opacity-80" /><span className="flex-1 text-left">Normas</span>{normsOpen ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
          </button>
          {normsOpen && <div className="ml-4 border-l border-slate-200 pl-2">
            {norms.map(n => (
              <NavLink key={n.id} to={`/user/norms/${n.id}`} className={({ isActive }) => cx('flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs', isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-600 hover:bg-slate-50')}>
                {n.code === '9001' ? <Shield className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}{n.name}
              </NavLink>
            ))}
          </div>}
          {link('/user/documents', 'Library', 'Documentos')}
          {link('/user/trainings', 'GraduationCap', 'Treinamentos')}
          {link('/user/tasks', 'Briefcase', 'Tarefas')}
          {link('/user/support', 'Headphones', 'Suporte')}
          {isAdmin && <button onClick={() => nav(state.session.kind === 'partner' || me.role ? '/' : '/')} className="mt-4 flex w-full items-center gap-3 rounded-lg border border-dashed border-blue-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"><ArrowLeftRight className="h-3.5 w-3.5" />Painel administrativo</button>}
        </nav>
        <div className="truncate border-t border-slate-100 px-3 py-3 text-[11px] text-slate-500">{me.email}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
          <div className="flex items-center gap-3"><h2 className="text-[15px] font-semibold">{title}</h2><HelpButton path={pathname} /></div>
          <div className="flex items-center gap-5">
            <SimpleLang /><NotificationsBell />
            <button onClick={() => setSugg(true)} className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-blue-700"><MessageSquare className="h-4 w-4" />Sugestões</button>
            <div className="flex items-center gap-2"><UserMenuTop /><span className="max-w-[80px] truncate text-xs font-medium text-slate-700">{me.name}</span></div>
          </div>
        </header>
        <ImpersonationBanner />
        <main className="scroll-thin flex-1 overflow-y-auto"><div key={pathname} className="animate-in"><Suspense fallback={<PageLoader />}><Outlet /></Suspense></div></main>
      </div>
      <ChatBot variant="chat" />
      <Toasts />
      <Modal open={sugg} onClose={() => setSugg(false)} title="Enviar sugestão ou reportar problema"
        footer={<><Button variant="outline" onClick={() => setSugg(false)}>Cancelar</Button><Button disabled={!sText.trim()} onClick={() => { log('Suporte', `${sType} enviada`); toast('Obrigado! Sua mensagem foi enviada à equipe.'); setSText(''); setSugg(false); }}>Enviar</Button></>}>
        <div className="space-y-4">
          <Field label="Tipo"><select className="input" value={sType} onChange={e => setSType(e.target.value)}><option>Sugestão</option><option>Problema</option><option>Dúvida</option></select></Field>
          <Field label="Mensagem" required><textarea className="input h-28" value={sText} onChange={e => setSText(e.target.value)} placeholder="Descreva sua sugestão ou o problema encontrado..." /></Field>
        </div>
      </Modal>
    </div>
  );
}
function UserMenuTop() { return <UserMenu placement="top" />; }

function PageLoader() { return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-[spin_0.8s_linear_infinite] rounded-full border-4 border-blue-100 border-t-blue-600" /></div>; }
