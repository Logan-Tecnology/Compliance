import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, ThumbsUp, TrendingUp, Info, MessageSquareWarning, ClipboardList, ArrowRight, BarChart3, ChevronRight, Plus } from 'lucide-react';
import { useStore, useData, activeUsers, userById, uid, todayISO, fmtDate } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal } from '@/components/compliance/ui';
import { AssignModal } from '@/components/compliance/Assign';
import type { Improvement } from '@/types/compliance';

export default function Quality() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<'nc' | 'sat' | 'mel'>(sp.get('tab') === 'melhoria' ? 'mel' : 'nc');
  const [satOpen, setSatOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [f, setF] = useState({ title: '', description: '', origin: 'Sugestão de colaborador', ownerId: '' });
  const ncs = [
    ...d.audits.flatMap(a => a.ncs.map(n => ({ id: n.id, title: n.description, src: a.title, sev: n.severity, open: !d.actionPlans.some(p => p.title.includes(`§${n.clause}`) && p.status === 'Concluído') }))),
    ...d.complaints.map(c => ({ id: c.id, title: c.title, src: c.protocol, sev: c.severity === 'Crítica' ? 'Maior' : 'Menor', open: ['Aberta', 'Em tratamento'].includes(c.status) })),
  ];
  const corrective = d.actionPlans.filter(p => p.nature === 'Corretiva' && p.status !== 'Concluído');
  const sev = ['Baixa', 'Média', 'Alta', 'Crítica'].map(s => [s, d.complaints.filter(c => c.severity === s).length] as const);
  const satOwner = userById(d, d.satisfactionOwnerId);

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6">
      <h1 className="text-xl font-bold">Módulo Qualidade</h1>
      <p className="mb-5 text-sm text-slate-500">ISO 9001 — cláusulas 8, 9 e 10</p>
      <div className="mb-6 inline-flex rounded-lg bg-slate-100 p-1">
        {([['nc', 'Não Conformidades', ShieldCheck], ['sat', 'Satisfação do Cliente', ThumbsUp], ['mel', 'Melhoria Contínua', TrendingUp]] as const).map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={cx('flex items-center gap-2 rounded-md px-3 py-1.5 text-sm', tab === k ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500')}><I className="h-4 w-4" />{l}</button>)}
      </div>

      {tab === 'nc' && <>
        <div className="mb-5 grid grid-cols-4 px-4">{[['Total de NCs', ncs.length, 'text-slate-900'], ['Abertas', ncs.filter(n => n.open).length, 'text-orange-600'], ['Encerradas', ncs.filter(n => !n.open).length, 'text-green-600'], ['Críticas', ncs.filter(n => n.sev === 'Maior').length, 'text-red-600']].map(([l, v, c]) => <div key={l as string}><div className="text-xs text-slate-500">{l}</div><div className={cx('mt-1 font-mono text-lg font-bold', c as string)}>{v}</div></div>)}</div>
        <div className="mb-4 flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><Info className="mt-0.5 h-4 w-4 shrink-0" /><span><b>§8.7 — Controle de saídas não conformes:</b> qualquer produto ou serviço que não atenda aos requisitos deve ser identificado, segregado e tratado. Toda NC deve gerar uma ação corretiva documentada (§10.2).</span></div>
        <Card className="mb-4 p-5"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><MessageSquareWarning className="h-4 w-4 text-red-500" />Não Conformidades / Reclamações recentes</div><Button variant="outline" size="sm" onClick={() => nav('/complaints')}>Ver todas <ArrowRight className="h-3.5 w-3.5" /></Button></div>
          {ncs.length === 0 ? <p className="py-6 text-center text-slate-400">Nenhuma NC registrada</p> : ncs.slice(0, 6).map(n => <div key={n.id} className="flex items-center gap-3 border-b border-slate-50 py-2 text-sm"><span className="flex-1">{n.title}</span><span className="text-xs text-slate-400">{n.src}</span><Badge color={n.open ? 'orange' : 'green'}>{n.open ? 'Aberta' : 'Encerrada'}</Badge></div>)}
        </Card>
        <Card className="p-5"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><ClipboardList className="h-4 w-4 text-orange-500" />Ações Corretivas (§10.2)</div><Button variant="outline" size="sm" onClick={() => nav('/action-plans')}>Ver planos <ArrowRight className="h-3.5 w-3.5" /></Button></div>
          {corrective.length === 0 ? <p className="py-6 text-center text-slate-400">Nenhuma ação corretiva aberta</p> : corrective.map(p => <div key={p.id} className="flex items-center gap-3 border-b border-slate-50 py-2 text-sm"><span className="flex-1">{p.title}</span><span className="text-xs text-slate-400">{p.due ? `prazo ${fmtDate(p.due)}` : 'sem prazo'}</span><Badge color="amber">{p.status}</Badge></div>)}
        </Card>
      </>}

      {tab === 'sat' && <>
        <div className="mb-5 grid grid-cols-3 px-4">{[['Total de registros', d.complaints.length, 'text-slate-900'], ['Em aberto', d.complaints.filter(c => ['Aberta', 'Em tratamento'].includes(c.status)).length, 'text-orange-600'], ['Críticos/Altos', d.complaints.filter(c => ['Alta', 'Crítica'].includes(c.severity)).length, 'text-red-600']].map(([l, v, c]) => <div key={l as string}><div className="text-xs text-slate-500">{l}</div><div className={cx('mt-1 font-mono text-lg font-bold', c as string)}>{v}</div></div>)}</div>
        <div className="mb-4 flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><Info className="mt-0.5 h-4 w-4 shrink-0" /><span><b>§9.1.1 — Satisfação do cliente:</b> a organização deve monitorar as percepções dos clientes sobre o grau de atendimento de seus requisitos. O método e a frequência de coleta devem ser definidos e registrados.</span></div>
        <div className={cx('mb-4 flex items-center gap-4 rounded-xl border px-5 py-4', satOwner ? 'border-green-200 bg-green-50/60' : 'border-amber-200 bg-amber-50/60')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-600"><ThumbsUp className="h-5 w-5" /></span>
          <div className="flex-1"><div className="font-semibold">Pesquisas de Satisfação (SGI-08 · §9.1.2)</div><div className={cx('text-xs', satOwner ? 'text-green-700' : 'text-orange-600')}>{satOwner ? `Delegado a ${satOwner.name}` : 'Não delegado — atribua um responsável pelo monitoramento da satisfação'}</div></div>
          <Button variant="outline" size="sm" onClick={() => setSatOpen(true)}>Configurar <ArrowRight className="h-3.5 w-3.5" /></Button>
        </div>
        <Card className="mb-4 p-5"><div className="mb-3 flex items-center gap-2 font-semibold"><BarChart3 className="h-4 w-4 text-violet-600" />Distribuição por severidade</div>
          {d.complaints.length === 0 ? <p className="py-4 text-center text-slate-400">Sem dados</p> : sev.map(([s, v]) => <div key={s} className="mb-2 flex items-center gap-3 text-xs"><span className="w-14">{s}</span><div className="h-3 flex-1 rounded bg-slate-100"><div className={cx('h-3 rounded', s === 'Crítica' ? 'bg-red-500' : s === 'Alta' ? 'bg-orange-400' : s === 'Média' ? 'bg-amber-300' : 'bg-slate-300')} style={{ width: `${(v / d.complaints.length) * 100}%` }} /></div><b className="w-6 text-right">{v}</b></div>)}
        </Card>
        <div className="flex gap-3"><Button variant="outline" onClick={() => nav('/complaints')}><MessageSquareWarning className="h-4 w-4" />Gerenciar reclamações</Button><Button variant="outline" onClick={() => nav('/')}><ChevronRight className="h-4 w-4" />Estrutura do SGI</Button></div>
      </>}

      {tab === 'mel' && <>
        <div className="mb-5 grid grid-cols-3 px-4">{[['Total de melhorias', d.improvements.length, 'text-slate-900'], ['Em andamento', d.improvements.filter(i => i.status === 'Em andamento').length, 'text-orange-600'], ['Concluídas', d.improvements.filter(i => i.status === 'Concluída').length, 'text-green-600']].map(([l, v, c]) => <div key={l as string}><div className="text-xs text-slate-500">{l}</div><div className={cx('mt-1 font-mono text-lg font-bold', c as string)}>{v}</div></div>)}</div>
        <div className="mb-4 flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><Info className="mt-0.5 h-4 w-4 shrink-0" /><span><b>§10.1 — Melhoria contínua:</b> a organização deve melhorar continuamente a adequação, suficiência e eficácia do SGQ. As melhorias podem vir de análise de dados, auditorias, análise crítica e sugestões de colaboradores.</span></div>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><TrendingUp className="h-4 w-4 text-green-600" />Ações de Melhoria</div><div className="flex gap-2"><Button variant="success" size="sm" onClick={() => setImpOpen(true)}><Plus className="h-4 w-4" />Nova melhoria</Button></div></div>
          {d.improvements.length === 0 ? (
            <div className="py-10 text-center"><TrendingUp className="mx-auto mb-2 h-8 w-8 text-slate-300" /><p className="mb-3 text-slate-400">Nenhuma ação de melhoria ainda</p><Button variant="success" size="sm" onClick={() => setImpOpen(true)}><Plus className="h-4 w-4" />Registrar primeira melhoria</Button></div>
          ) : d.improvements.map(i => (
            <div key={i.id} className="flex items-center gap-3 border-b border-slate-50 py-2.5 text-sm">
              <div className="flex-1"><div className="font-medium">{i.title}</div><div className="text-xs text-slate-400">{i.origin} · {userById(d, i.ownerId)?.name ?? 'Sem responsável'} · {fmtDate(i.createdAt)}</div></div>
              <select className="rounded-md border border-slate-200 px-2 py-1 text-xs" value={i.status} onChange={e => { update(x => { x.improvements.find(y => y.id === i.id)!.status = e.target.value as Improvement['status']; }); log('Qualidade', 'Melhoria atualizada'); }}><option>Planejada</option><option>Em andamento</option><option>Concluída</option></select>
            </div>
          ))}
        </Card>
      </>}

      <AssignModal open={satOpen} onClose={() => setSatOpen(false)} title="Responsável pelas pesquisas de satisfação" current={d.satisfactionOwnerId} subtitle="O responsável define o método e a frequência de coleta das pesquisas (§9.1.2)." onSave={u => { update(x => { x.satisfactionOwnerId = u; }); log('Qualidade', 'Responsável pela satisfação definido'); toast('Responsável atualizado'); }} />
      <Modal open={impOpen} onClose={() => setImpOpen(false)} title="Nova ação de melhoria" footer={<><Button variant="outline" onClick={() => setImpOpen(false)}>Cancelar</Button><Button variant="success" disabled={!f.title.trim()} onClick={() => { update(x => { x.improvements.unshift({ id: uid('im'), title: f.title.trim(), description: f.description, origin: f.origin, status: 'Planejada', ownerId: f.ownerId || null, createdAt: todayISO() }); }); log('Qualidade', 'Melhoria registrada'); toast('Melhoria registrada'); setImpOpen(false); setF({ title: '', description: '', origin: 'Sugestão de colaborador', ownerId: '' }); }}>Registrar</Button></>}>
        <div className="space-y-4">
          <Field label="Título" required><input autoFocus className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Origem"><select className="input" value={f.origin} onChange={e => setF({ ...f, origin: e.target.value })}>{['Sugestão de colaborador', 'Análise de dados', 'Auditoria', 'Análise crítica', 'Reclamação de cliente'].map(o => <option key={o}>{o}</option>)}</select></Field>
          <Field label="Responsável"><select className="input" value={f.ownerId} onChange={e => setF({ ...f, ownerId: e.target.value })}><option value="">—</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <Field label="Descrição"><textarea className="input h-20" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
