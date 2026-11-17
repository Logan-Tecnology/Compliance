import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FileText, BarChart3, ClipboardList, User as UserIcon, Sparkles, Plus, Search, Maximize2, Globe, AlertTriangle, Clock, PenLine, Eye, Pencil, Hash, Filter, ChevronRight, ChevronLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { useStore, useData, activeNormDefs, userById, uid, todayISO, addDays, fmtDate } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Ring, Progress } from '@/components/compliance/ui';
import { normById } from '@/data/compliance/norms';
import { AI_MODELS, docCode, generateDocWithAI } from '@/data/compliance/docgen';
import type { Doc, DocStatus } from '@/types/compliance';

type Tab = 'torre' | 'saude' | 'relatorio' | 'meus';
export const docStatusColor = (s: DocStatus | 'Ausente') => ({ Publicado: 'green', 'Em Revisão': 'blue', 'Em Aprovação': 'amber', Rascunho: 'gray', Vencido: 'red', Ausente: 'purple' } as const)[s];

export default function Documents() {
  const d = useData();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<Tab>((sp.get('tab') as Tab) || 'torre');
  useEffect(() => { const t = sp.get('tab') as Tab | null; if (t && ['torre', 'saude', 'relatorio', 'meus'].includes(t)) setTab(t); }, [sp]);
  const [aiOpen, setAiOpen] = useState<{ normId?: number; clause?: string; title?: string } | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const reqCount = d.delegations.filter(x => d.activeNorms.includes(x.normId)).length;
  return (
    <div className="p-5">
      <div className="mb-4 flex items-start justify-between">
        <div><h1 className="text-lg font-bold">Sistema de Gestão Documental</h1><p className="text-xs text-slate-500">Gerencie toda a documentação do SGI — políticas, escopos, procedimentos e registros.</p></div>
        {tab === 'meus' && <div className="flex gap-2"><Button variant="outline" className="text-blue-700" onClick={() => setAiOpen({})}><Sparkles className="h-4 w-4" />Gerar com IA</Button><Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />Novo Documento</Button></div>}
      </div>
      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {([['torre', 'SGD — Torre de Controle', FileText, reqCount], ['saude', 'Saúde Documental', BarChart3, null], ['relatorio', 'Relatório de Conformidade', ClipboardList, 'novo'], ['meus', 'Meus Documentos', UserIcon, null]] as const).map(([k, l, I, b]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px]', tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600')}>
            <I className="h-4 w-4" />{l}{b !== null && <span className={cx('rounded-full px-1.5 text-[10px] font-semibold', b === 'novo' ? 'border border-green-200 bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600')}>{b}</span>}
          </button>
        ))}
      </div>
      {tab === 'torre' && <Torre onCreate={(normId, clause, title) => setAiOpen({ normId, clause, title })} />}
      {tab === 'saude' && <Saude />}
      {tab === 'relatorio' && <Relatorio />}
      {tab === 'meus' && <Meus onAi={() => setAiOpen({})} onNew={() => setNewOpen(true)} />}
      <AiWizard data={aiOpen} onClose={() => setAiOpen(null)} />
      <NewDoc open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  );
}

function useRequirementRows() {
  const d = useData();
  return useMemo(() => d.delegations.filter(x => d.activeNorms.includes(x.normId)).map(r => {
    const doc = d.documents.find(dd => dd.normIds.includes(r.normId) && dd.clause === r.code);
    return { r, doc, status: (doc?.status ?? 'Ausente') as DocStatus | 'Ausente' };
  }), [d.delegations, d.documents, d.activeNorms]);
}

function Torre({ onCreate }: { onCreate: (normId: number, clause: string, title: string) => void }) {
  const d = useData();
  const nav = useNavigate();
  const rows = useRequirementRows();
  const [q, setQ] = useState('');
  const [st, setSt] = useState<'Todos' | DocStatus | 'Ausente'>('Todos');
  const [norm, setNorm] = useState('');
  const [person, setPerson] = useState('');
  const [noDocs, setNoDocs] = useState(false);
  const c = (s: string) => rows.filter(x => x.status === s).length;
  const pub = c('Publicado');
  const filtered = rows.filter(x => (st === 'Todos' || x.status === st) && (!norm || x.r.normId === Number(norm)) && (!person || x.r.ownerId === person) && (!noDocs || !x.doc) && (!q || `${x.r.code} ${x.r.title}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-6">
        <Card className="flex flex-col items-center justify-center py-3"><div className="text-[9px] font-bold uppercase text-slate-500">Conformidade</div><Ring value={rows.length ? (pub / rows.length) * 100 : 0} size={48} stroke={4} color="#16a34a"><span className="text-xs font-bold">{rows.length ? Math.round((pub / rows.length) * 100) : 0}%</span></Ring><div className="text-[9px] text-slate-400">{pub}/{rows.length} pub.</div></Card>
        {[['Publicado', 'Publicados', 'Conformes e vigentes', 'border-green-200 bg-green-50/60 text-green-700', '✅'], ['Em Aprovação', 'Em Aprovação', 'Aguardando aprovação', 'border-amber-200 bg-amber-50/60 text-amber-700', '⏳'], ['Vencido', 'Vencidos', 'Revisão atrasada', 'border-red-200 bg-red-50/60 text-red-600', '🔴'], ['Rascunho', 'Rascunho', 'Em elaboração', 'border-red-100 bg-red-50/40 text-red-600', '⚠️'], ['Ausente', 'Ausentes', 'Exigidos pela norma', 'border-purple-200 bg-purple-50/60 text-purple-700', '☐']].map(([k, l, s, cl, ic]) => (
          <button key={k} onClick={() => setSt(st === k ? 'Todos' : k as DocStatus)} className={cx('rounded-xl border p-3 text-left', cl, st === k && 'ring-2 ring-offset-1')}>
            <div className="text-sm">{ic}</div><div className="text-xl font-bold">{c(k)}</div><div className="text-[10px] font-semibold">{l}</div><div className="text-[9px] opacity-70">{s}</div>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input className="input !py-1.5 pl-8 !text-xs" placeholder="Buscar por código ou título..." value={q} onChange={e => setQ(e.target.value)} /></div>
        {(['Todos', 'Publicado', 'Em Revisão', 'Em Aprovação', 'Rascunho', 'Vencido', 'Ausente'] as const).map(s => (
          <button key={s} onClick={() => setSt(s)} className={cx('rounded-full border px-2.5 py-1 text-[10px]', st === s ? 'border-blue-700 bg-blue-700 font-semibold text-white' : 'border-slate-200 bg-white text-slate-600')}>{s === 'Ausente' ? 'Ausentes' : s} {s === 'Todos' ? rows.length : c(s)}</button>
        ))}
        <select className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px]" value={norm} onChange={e => setNorm(e.target.value)}><option value="">Todas as normas</option>{activeNormDefs(d).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
        <select className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px]" value={person} onChange={e => setPerson(e.target.value)}><option value="">Pessoa responsável</option>{d.users.filter(u => u.status === 'ativo').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <button onClick={() => setNoDocs(!noDocs)} className={cx('rounded-md border px-2 py-1 text-[10px]', noDocs ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600')}>Sem documentos</button>
      </div>
      <div className="space-y-1.5">
        {filtered.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhum requisito encontrado.</Card>}
        {filtered.map(({ r, doc, status }) => {
          const n = normById(r.normId);
          return (
            <div key={r.id} className="flex items-center gap-4 rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2.5 hover:border-slate-300">
              <span className="w-10 font-mono text-[10px] text-slate-400">{r.code}</span>
              <div className="flex-1"><button onClick={() => (doc ? nav(`/documents/${doc.id}`) : onCreate(r.normId, r.code, r.title))} className="text-left text-[13px] font-medium text-purple-700 hover:underline">{doc ? `${doc.code} · ${doc.title}` : r.title}</button><div className="text-[10px] text-slate-400">{n.name} · {r.code}</div></div>
              <span className="text-xs text-slate-400">{userById(d, r.ownerId)?.name ?? '—'}</span>
              <Badge color={docStatusColor(status)}>● {status}</Badge>
              <button title={doc ? 'Abrir documento' : 'Criar documento para este requisito'} onClick={() => (doc ? nav(`/documents/${doc.id}`) : onCreate(r.normId, r.code, r.title))} className="rounded border border-slate-200 p-1 text-slate-400 hover:text-blue-600"><Maximize2 className="h-3 w-3" /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Saude() {
  const d = useData();
  const rows = useRequirementRows();
  const byStatus = (['Publicado', 'Em Revisão', 'Em Aprovação', 'Rascunho', 'Vencido', 'Ausente'] as const).map(s => [s, rows.filter(x => x.status === s).length] as const);
  const colors: Record<string, string> = { Publicado: 'bg-green-500', 'Em Revisão': 'bg-blue-500', 'Em Aprovação': 'bg-amber-400', Rascunho: 'bg-slate-400', Vencido: 'bg-red-500', Ausente: 'bg-purple-300' };
  const byType = d.docTypes.map(t => [t, d.documents.filter(x => x.typeId === t.id).length] as const);
  const maxType = Math.max(1, ...byType.map(x => x[1]));
  const expiring = d.documents.filter(x => x.status === 'Publicado').map(x => { const t = d.docTypes.find(y => y.id === x.typeId); return { x, due: addDays(x.createdAt, (t?.validityMonths ?? 12) * 30) }; }).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const norms = activeNormDefs(d);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <div className="mb-3 text-sm font-semibold">Distribuição por status</div>
        <div className="flex h-5 overflow-hidden rounded-md">{byStatus.map(([s, v]) => <div key={s} className={colors[s]} style={{ width: `${rows.length ? (v / rows.length) * 100 : 0}%` }} title={`${s}: ${v}`} />)}</div>
        <div className="mt-3 grid grid-cols-3 gap-2">{byStatus.map(([s, v]) => <div key={s} className="flex items-center gap-2 text-xs"><span className={cx('h-2.5 w-2.5 rounded-sm', colors[s])} />{s === 'Ausente' ? 'Ausentes' : s}<b className="ml-auto">{v}</b></div>)}</div>
      </Card>
      <Card className="p-5">
        <div className="mb-3 text-sm font-semibold">Cobertura documental por norma</div>
        {norms.map(n => { const all = rows.filter(x => x.r.normId === n.id); const has = all.filter(x => x.doc).length; const v = all.length ? Math.round((has / all.length) * 100) : 0; return <div key={n.id} className="mb-3"><div className="mb-1 flex justify-between text-xs"><span className={n.color.text}>{n.name}</span><span>{has}/{all.length} · {v}%</span></div><Progress value={v} color={n.color.dot} h="h-2" /></div>; })}
      </Card>
      <Card className="p-5">
        <div className="mb-3 text-sm font-semibold">Documentos por tipo</div>
        {byType.map(([t, v]) => <div key={t.id} className="mb-2 flex items-center gap-3 text-xs"><span className="w-40 truncate">{t.icon} {t.name}</span><div className="h-2 flex-1 rounded bg-slate-100"><div className="h-2 rounded" style={{ width: `${(v / maxType) * 100}%`, background: t.color }} /></div><b className="w-6 text-right">{v}</b></div>)}
      </Card>
      <Card className="p-5">
        <div className="mb-3 text-sm font-semibold">Próximas revisões</div>
        {expiring.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">Nenhum documento publicado ainda.</p> : expiring.map(({ x, due }) => <div key={x.id} className="flex items-center justify-between border-b border-slate-50 py-2 text-xs"><span><b className="font-mono">{x.code}</b> {x.title}</span><span className={due < todayISO() ? 'text-red-600' : 'text-slate-500'}>{fmtDate(due)}</span></div>)}
      </Card>
    </div>
  );
}

function Relatorio() {
  const d = useData();
  const nav = useNavigate();
  const [f, setF] = useState<string>('total');
  const docs = d.documents;
  const cards: [string, string, number, typeof FileText, string][] = [
    ['total', 'Total de Documentos', docs.length, FileText, 'text-slate-500'], ['pub', 'Publicados', docs.filter(x => x.status === 'Publicado').length, Globe, 'text-green-600'],
    ['venc', 'Vencidos', docs.filter(x => x.status === 'Vencido').length, AlertTriangle, 'text-red-500'], ['aprov', 'Aguard. Aprovação', docs.filter(x => x.status === 'Em Aprovação').length, Clock, 'text-amber-500'],
    ['sign', 'Pend. Assinatura', docs.filter(x => x.status === 'Publicado' && !x.signed).length, PenLine, 'text-orange-500'], ['read', 'Nunca Lidos', docs.filter(x => x.status === 'Publicado' && x.reads === 0).length, Eye, 'text-violet-500'],
    ['draft', 'Em Rascunho', docs.filter(x => x.status === 'Rascunho').length, Pencil, 'text-slate-400'], ['stamp', 'Com Carimbo Digital', docs.filter(x => x.signed).length, Hash, 'text-blue-500'],
  ];
  const filters: Record<string, (x: Doc) => boolean> = { total: () => true, pub: x => x.status === 'Publicado', venc: x => x.status === 'Vencido', aprov: x => x.status === 'Em Aprovação', sign: x => x.status === 'Publicado' && !x.signed, read: x => x.status === 'Publicado' && x.reads === 0, draft: x => x.status === 'Rascunho', stamp: x => x.signed };
  const list = docs.filter(filters[f]);
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([k, l, v, I, c]) => <button key={k} onClick={() => setF(k)} className={cx('flex items-center gap-3 rounded-xl border bg-white p-4 text-left', f === k ? 'border-slate-400 shadow' : 'border-slate-200')}><I className={cx('h-5 w-5', c)} /><div><div className="text-lg font-bold">{v}</div><div className="text-[11px] text-slate-500">{l}</div></div></button>)}
      </div>
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 text-sm font-semibold"><ClipboardList className="h-4 w-4" />{list.length} documentos</div>
        {list.length === 0 ? <div className="py-14 text-center"><ClipboardList className="mx-auto mb-2 h-8 w-8 text-slate-300" /><div className="text-sm font-medium text-slate-600">Nenhum documento nesta categoria</div><div className="text-xs text-slate-400">Selecione outro filtro nos cards acima.</div></div>
          : list.map(x => <button key={x.id} onClick={() => nav(`/documents/${x.id}`)} className="flex w-full items-center gap-4 border-b border-slate-50 px-4 py-3 text-left text-sm hover:bg-slate-50"><span className="w-20 font-mono text-xs text-slate-500">{x.code}</span><span className="flex-1">{x.title}</span><span className="text-xs text-slate-400">{x.reads} leituras</span><Badge color={docStatusColor(x.status)}>{x.status}</Badge></button>)}
      </Card>
    </div>
  );
}

function Meus({ onAi, onNew }: { onAi: () => void; onNew: () => void }) {
  const d = useData();
  const nav = useNavigate();
  const [q, setQ] = useState(''); const [st, setSt] = useState<'Todos' | 'Rascunho' | 'Em Aprovação'>('Todos'); const [type, setType] = useState('');
  const list = d.documents.filter(x => (st === 'Todos' || x.status === st) && (!type || x.typeId === type) && (!q || x.title.toLowerCase().includes(q.toLowerCase())));
  const [modelPick, setModelPick] = useState<string | null>(null);
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar por título..." value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">{(['Todos', 'Rascunho', 'Em Aprovação'] as const).map(s => <button key={s} onClick={() => setSt(s)} className={cx('rounded-md px-3 py-1.5', st === s ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600')}>{s}</button>)}</div>
        <Filter className="h-4 w-4 text-slate-400" />
        <select className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs" value={type} onChange={e => setType(e.target.value)}><option value="">Todos os tipos</option>{d.docTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </div>
      {d.documents.length === 0 ? (
        <div className="flex flex-col items-center py-14 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100"><FileText className="h-6 w-6 text-slate-400" /></span>
          <div className="font-semibold text-slate-800">Você ainda não criou documentos</div><div className="mb-4 text-sm text-slate-500">Crie seu primeiro documento usando os botões acima.</div>
          <div className="flex gap-2"><Button onClick={() => onAi()}><Sparkles className="h-4 w-4" />Gerar com IA</Button><Button variant="outline" onClick={onNew}><Plus className="h-4 w-4" />Criar Manualmente</Button></div>
        </div>
      ) : (
        <div className="space-y-2">
          {list.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhum documento encontrado.</Card>}
          {list.map(x => { const t = d.docTypes.find(y => y.id === x.typeId); return (
            <Card key={x.id} onClick={() => nav(`/documents/${x.id}`)} className="flex cursor-pointer items-center gap-4 px-4 py-3 hover:border-blue-200">
              <span className="text-xl">{t?.icon}</span>
              <div className="flex-1"><div className="flex items-center gap-2"><span className="font-mono text-xs font-semibold" style={{ color: t?.color }}>{x.code}</span><span className="font-medium">{x.title}</span></div><div className="text-xs text-slate-400">{t?.name} · v{x.version} · criado em {fmtDate(x.createdAt)} · {x.normIds.map(id => normById(id)?.name).join(', ')}{x.clause ? ` §${x.clause}` : ''}</div></div>
              <Badge color={docStatusColor(x.status)}>{x.status}</Badge><ChevronRight className="h-4 w-4 text-slate-300" />
            </Card>
          ); })}
        </div>
      )}
      <div className="mt-10">
        <div className="font-semibold">Modelos de Atendimento IA</div><p className="mb-3 text-sm text-slate-500">Gere documentos ISO prontos a partir de templates inteligentes.</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {AI_MODELS.map(m => (
            <Card key={m.key} className="flex gap-3 p-4">
              <span className="text-2xl">{m.icon}</span>
              <div className="flex-1"><div className="text-sm font-semibold">{m.name}</div><div className="text-xs text-slate-500">{m.desc}</div><div className="mt-2 flex flex-wrap gap-1">{m.norms.map(n => <span key={n} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">{n}</span>)}</div></div>
              <Button size="sm" className="h-fit" onClick={() => setModelPick(m.key)}><Sparkles className="h-3.5 w-3.5" />Gerar</Button>
            </Card>
          ))}
        </div>
      </div>
      <AiWizard data={modelPick ? { model: modelPick } : null} onClose={() => setModelPick(null)} />
    </div>
  );
}

export function AiWizard({ data, onClose }: { data: { normId?: number; clause?: string; title?: string; model?: string } | null; onClose: () => void }) {
  const d = useData();
  const { update, log, toast, me } = useStore();
  const nav = useNavigate();
  const norms = activeNormDefs(d);
  const [step, setStep] = useState(1);
  const [model, setModel] = useState<string | null>(null);
  const [normId, setNormId] = useState<number | ''>('');
  const [clause, setClause] = useState('');
  const [title, setTitle] = useState('');
  const [ctx, setCtx] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [initKey, setInitKey] = useState<string | null>(null);
  const key = data ? JSON.stringify(data) : null;
  if (key !== initKey) {
    setInitKey(key);
    if (data) { setModel(data.model ?? null); setStep(data.model ? 2 : 1); setNormId(data.normId ?? (norms[0]?.id ?? '')); setClause(data.clause ?? ''); setTitle(data.title ?? ''); setCtx(''); setContent(''); }
  }
  const m = AI_MODELS.find(x => x.key === model);
  const clauses = normId ? normById(Number(normId)).clauses : [];
  const [aiStatus, setAiStatus] = useState<string>('');
  const generate = async () => {
    setStep(3);
    setLoading(true);
    setAiStatus('Consultando IA Central do Gestor Logan...');
    try {
      const res = await generateDocWithAI(d, model!, title.trim(), ctx.trim(), normId ? [normById(Number(normId)).name] : [], clause || null);
      setContent(res.content);
      if (res.isAiGenerated) {
        toast('Documento gerado com sucesso pela IA Gemini central!', 'success');
      } else {
        toast('Documento gerado com estrutura base padrão', 'info');
      }
    } catch {
      toast('Erro na geração com IA. Foi aplicado o modelo base padrão.', 'info');
    } finally {
      setLoading(false);
      setAiStatus('');
    }
  };
  const save = () => {
    const t = d.docTypes.find(x => x.id === m!.typeId)!;
    const id = uid('doc');
    update(x => {
      const tt = x.docTypes.find(y => y.id === t.id)!;
      x.documents.unshift({ id, code: docCode(tt), title: title.trim(), typeId: t.id, status: 'Rascunho', normIds: normId ? [Number(normId)] : [], clause: clause || null, ownerId: me.userId, createdAt: todayISO(), content, version: 1, reads: 0, signed: false });
      tt.seq += 1;
      x.firstSteps[2].done = true;
      if (clause && normId) { const del = x.delegations.find(y => y.normId === Number(normId) && y.code === clause); if (del) del.inSgd = true; }
    });
    log('Documentos', 'Documento gerado com IA'); toast('Rascunho criado — revise antes de enviar para aprovação'); onClose(); nav(`/documents/${id}`);
  };
  return (
    <Modal open={!!data} onClose={onClose} width="max-w-xl" title={<span className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-blue-600" />Gerar Documento com IA</span>}
      footer={step === 1 ? undefined : step === 2 ? <><Button variant="outline" onClick={() => (data?.model ? onClose() : setStep(1))}><ChevronLeft className="h-4 w-4" />Voltar</Button><Button disabled={!title.trim()} onClick={generate}><Sparkles className="h-4 w-4" />Gerar rascunho</Button></>
        : <><Button variant="outline" disabled={loading} onClick={() => setStep(2)}><ChevronLeft className="h-4 w-4" />Ajustar contexto</Button><Button disabled={loading || !content.trim()} onClick={save}><CheckCircle2 className="h-4 w-4" />Salvar como rascunho</Button></>}>
      <div className="-mt-2 mb-4 flex items-center gap-2 text-xs">{['1. Tipo', '2. Contexto', '3. Revisar'].map((s, i) => <span key={s} className="flex items-center gap-2"><span className={step === i + 1 ? 'font-semibold text-blue-700' : 'text-slate-400'}>{s}</span>{i < 2 && <ChevronRight className="h-3 w-3 text-slate-300" />}</span>)}</div>
      {step === 1 && <>
        <p className="mb-3 text-sm text-slate-700">Selecione o tipo de documento que deseja criar para este requisito:</p>
        <div className="space-y-2">{AI_MODELS.map(x => <button key={x.key} onClick={() => { setModel(x.key); setStep(2); }} className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50/30"><span className="text-xl">{x.icon}</span><div className="flex-1"><div className="text-sm font-medium">{x.name}</div><div className="text-xs text-slate-500">{x.small}</div></div><ChevronRight className="h-4 w-4 text-slate-300" /></button>)}</div>
      </>}
      {step === 2 && m && <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="text-lg">{m.icon}</span><b>{m.name}</b></div>
        <Field label="Título do documento" required><input autoFocus className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder={`Ex: ${m.key === 'pol' ? 'Política da Qualidade' : m.key === 'pop' ? 'Procedimento de Compras' : 'Controle de Acesso Físico'}`} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Norma"><select className="input" value={normId} onChange={e => { setNormId(e.target.value ? Number(e.target.value) : ''); setClause(''); }}><option value="">Nenhuma</option>{norms.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>
          <Field label="Requisito"><select className="input" value={clause} onChange={e => { setClause(e.target.value); if (!title) setTitle(clauses.find(c => c.code === e.target.value)?.title ?? ''); }} disabled={!normId}><option value="">—</option>{clauses.map(c => <option key={c.code} value={c.code}>{c.code} — {c.title}</option>)}</select></Field>
        </div>
        <Field label="Contexto adicional (opcional)" hint="A IA também usa automaticamente o Perfil da Empresa (nome, escopo, responsáveis)."><textarea className="input h-24" value={ctx} onChange={e => setCtx(e.target.value)} placeholder="Ex: A empresa usa o sistema X para gerenciar pedidos de compra..." /></Field>
        {!d.company.scope && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">💡 Complete o Perfil da Empresa (escopo e responsáveis) para resultados mais personalizados.</div>}
      </div>}
      {step === 3 && (loading ? <div className="py-12 text-center"><Loader2 className="mx-auto mb-3 h-8 w-8 animate-[spin_1s_linear_infinite] text-blue-600" /><div className="text-sm font-medium">Gerando "{title}" com IA...</div><div className="text-xs text-slate-500 mt-1">{aiStatus || 'Aplicando o padrão do tipo de documento e os dados da empresa'}</div></div>
        : <div><p className="mb-2 text-xs text-slate-500">Revise e edite o rascunho gerado. Ele será salvo com status <b>Rascunho</b>.</p><textarea className="input h-80 font-mono text-xs leading-relaxed" value={content} onChange={e => setContent(e.target.value)} /></div>)}
    </Modal>
  );
}

function NewDoc({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { update, log, toast, me } = useStore();
  const nav = useNavigate();
  const [sel, setSel] = useState('blank');
  const opts = [{ key: 'blank', name: 'Em branco', desc: 'Comece com uma tela em branco e escreva livremente.', icon: '📄' }, ...AI_MODELS.filter(m => m.key !== 'man').map(m => ({ key: m.key, name: m.short, desc: m.tpl, icon: m.icon }))];
  const create = () => {
    const model = AI_MODELS.find(x => x.key === sel);
    const typeId = model?.typeId ?? 'dt-ni';
    const id = uid('doc');
    update(x => {
      const tt = x.docTypes.find(y => y.id === typeId)!;
      const content = model && tt?.sections ? tt.sections.filter(s => s.on && !s.locked).map((s, i) => `${i + 1}. ${s.name.toUpperCase()}\n`).join('\n') : '';
      x.documents.unshift({ id, code: docCode(tt), title: model ? `Novo ${model.short}` : 'Documento sem título', typeId, status: 'Rascunho', normIds: [], clause: null, ownerId: me.userId, createdAt: todayISO(), content, version: 1, reads: 0, signed: false });
      tt.seq += 1;
    });
    log('Documentos', 'Documento criado'); toast('Documento criado'); onClose(); nav(`/documents/${id}`);
  };
  return (
    <Modal open={open} onClose={onClose} title="Escolha um modelo de documento" width="max-w-xl" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={create}>Continuar</Button></>}>
      <p className="-mt-2 mb-4 text-sm text-slate-500">Selecione um modelo pré-estruturado para começar mais rápido, ou crie em branco.</p>
      <div className="grid grid-cols-2 gap-3">{opts.map(o => (
        <button key={o.key} onClick={() => setSel(o.key)} className={cx('relative flex gap-3 rounded-xl border p-3 text-left', sel === o.key ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-200' : 'border-slate-200 hover:bg-slate-50')}>
          <span className="text-xl">{o.icon}</span><div><div className="text-sm font-semibold">{o.name}</div><div className="text-[11px] text-slate-500">{o.desc}</div></div>
          {sel === o.key && <CheckCircle2 className="absolute right-2 top-2 h-4 w-4 text-blue-600" />}
        </button>
      ))}</div>
    </Modal>
  );
}
