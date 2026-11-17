import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, AlertCircle, TrendingUp, CircleHelp, ChevronRight, X, CheckCircle2, Circle, BarChart3, FileText, ListChecks, Bell, AlertTriangle, FileWarning, Users as UsersIcon, Clock, Target, ClipboardCheck, Lightbulb, Plus, Trash2 } from 'lucide-react';
import { useStore, useData, delegationStats, sgiStats, isOverdue, normConformity, activeNormDefs, userById, journeyStats, uid } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Progress, Ring, Tabs } from '@/components/compliance/ui';
import { AssignModal } from '@/components/compliance/Assign';
import type { DelegStatus } from '@/types/compliance';

const statusBadge: Record<DelegStatus, [string, 'gray' | 'blue' | 'amber' | 'green' | 'red' | 'orange']> = {
  sem_dono: ['Sem dono', 'gray'], delegado: ['Delegado', 'blue'], andamento: ['Andamento', 'amber'], aguardando: ['Aguard. aprovação', 'orange'], entregue: ['Entregue', 'green'], aprovado: ['Aprovado', 'green'],
};

function SaibaMais({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"><CircleHelp className="h-3 w-3" />Saiba mais</button>
      {open && <><div className="fixed inset-0 z-20" onClick={() => setOpen(false)} /><div className="animate-in absolute right-0 top-8 z-30 w-72 rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600 shadow-xl">{text}</div></>}
    </div>
  );
}

export default function Dashboard() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [view, setView] = useState<'op' | 'exec'>('op');
  const [assign, setAssign] = useState<string | null>(null);
  const [kpiOpen, setKpiOpen] = useState(false);

  const ds = delegationStats(d);
  const ss = sgiStats(d);
  const assigned = ds.items.filter(i => i.ownerId);
  const delegTotal = assigned.length + d.sgiItems.length;
  const delivered = assigned.filter(i => ['entregue', 'aprovado'].includes(i.status)).length + ss.ok;
  const overdue = assigned.filter(i => !['entregue', 'aprovado'].includes(i.status) && isOverdue(i.due)).length;

  const alerts = [
    { label: 'Docs aguardando aprovação', icon: FileText, n: d.documents.filter(x => x.status === 'Em Aprovação').length, to: '/documents', tone: 'slate' },
    { label: 'Requisitos aguardando aprovação', icon: ListChecks, n: ds.items.filter(i => i.status === 'aguardando').length, to: '/delegations', tone: 'orange' },
    { label: 'Reclamações em aberto', icon: Bell, n: d.complaints.filter(c => c.status === 'Aberta' || c.status === 'Em tratamento').length, to: '/complaints', tone: 'slate' },
    { label: 'Delegações com prazo vencido', icon: Clock, n: overdue, to: '/delegations', tone: 'red' },
    { label: 'Docs sem aceite de leitura', icon: FileWarning, n: d.documents.filter(x => x.status === 'Publicado' && x.reads === 0).length, to: '/documents', tone: 'slate' },
    { label: 'Planos de ação em aberto', icon: TrendingUp, n: d.actionPlans.filter(a => a.status !== 'Concluído').length, to: '/action-plans', tone: 'slate' },
    { label: 'Delegações sem responsável', icon: UsersIcon, n: ds.semDono, to: '/delegations', tone: 'orange' },
  ];
  const alertTotal = alerts.reduce((a, x) => a + x.n, 0);
  const alertsRequiringAction = alerts.filter(a => a.tone !== 'slate').reduce((a, x) => a + x.n, 0);

  const sgiPct = ss.total ? Math.round((ss.ok / ss.total) * 100) : 0;
  const delegPct = delegTotal ? Math.round((delivered / delegTotal) * 100) : 0;
  const required = ds.total;
  const published = d.documents.filter(x => x.status === 'Publicado').length;
  const confPct = required ? Math.round((published / required) * 100) : 0;
  const readiness = Math.round((sgiPct + delegPct + confPct) / 3);
  const nextAudit = d.audits.filter(a => a.status === 'Planejada').sort((a, b) => a.date.localeCompare(b.date))[0];
  const norms = activeNormDefs(d);
  const fsDone = d.firstSteps.filter(f => f.done).length;
  const fsPct = Math.round((fsDone / d.firstSteps.length) * 100);
  const item = d.sgiItems.find(s => s.id === assign);

  return (
    <div>
      {!d.onboardingDismissed && (
        <div className="border-b border-slate-200 bg-gradient-to-r from-blue-50/80 to-violet-50/60 px-5 py-4">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="mb-2.5 flex items-center gap-2 text-[13px] font-bold text-blue-700">🚀 PRIMEIROS PASSOS — {d.firstSteps.every(f => f.done) ? 'CONCLUÍDO' : 'TRIAL'}<span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold">{fsPct}% concluído</span></div>
              <div className="flex flex-wrap gap-2">
                {d.firstSteps.map((f, i) => {
                  const routes = ['/settings', '/norms', '/documents', '/users', '/delegations'];
                  return (
                    <button key={f.label} onClick={() => nav(routes[i])} className={cx('flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs', f.done ? 'border-green-300 bg-green-50 text-green-700 line-through' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300')}>
                      {f.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5 text-slate-400" />}{f.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 h-1.5 w-96 max-w-full rounded-full bg-slate-200"><div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${fsPct}%` }} /></div>
            </div>
            <button onClick={() => update(x => { x.onboardingDismissed = true; })} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      <div className="p-4">
        <div className="mb-3 flex items-end justify-between">
          <div><h1 className="text-[15px] font-bold text-slate-900">{view === 'op' ? 'Dashboard Operacional' : 'Dashboard Executivo'}</h1><p className="text-[11px] text-slate-500">{view === 'op' ? 'Visão consolidada dos itens que requerem atenção' : 'Indicadores estratégicos de conformidade e certificação'}</p></div>
          <Tabs variant="segment" value={view} onChange={setView} tabs={[{ key: 'op', label: <span className="text-xs">Operacional</span> }, { key: 'exec', label: <span className="text-xs">Executivo</span>, icon: 'BarChart3' }]} />
        </div>

        {view === 'op' ? (
          <>
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                [delegTotal, 'Delegações', 'total SGI', 'text-blue-700', '/delegations'],
                [delivered, 'Entregues', `${delegTotal ? Math.round((delivered / delegTotal) * 100) : 0}% do total`, 'text-green-600', '/delegations'],
                [alertsRequiringAction, 'Alertas', 'requerem ação', 'text-red-600', null],
                [`${readiness}%`, 'Prontidão', 'para auditoria', 'text-red-600', '/audits'],
              ].map(([v, l, s, c, to]) => (
                <Card key={l as string} onClick={() => to && nav(to as string)} className={cx('flex items-center gap-3 px-4 py-8', to && 'cursor-pointer hover:border-blue-200')}>
                  <span className={cx('text-3xl font-bold', c as string)}>{v}</span>
                  <div><div className="text-xs font-semibold text-slate-800">{l}</div><div className="text-[10px] text-slate-400">{s}</div></div>
                </Card>
              ))}
              <Card className="border-2 border-violet-300 px-4 py-4">
                <div className="text-[10px] font-bold uppercase text-violet-700">Indicadores KPI</div>
                <div className="mt-1 text-3xl font-bold text-violet-700">{d.kpis.length}</div>
                <div className="text-[11px] text-violet-500">monitorados</div>
                <button onClick={() => setKpiOpen(true)} className="mt-2 text-[11px] text-violet-500 hover:underline">Ver tabela →</button>
              </Card>
            </div>

            <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
              {/* SGI */}
              <Card className="flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Shield className="h-4 w-4 text-blue-600" />Delegações SGI</div>
                  <SaibaMais text="Itens estruturais do SGI (escopo, política, RACI, riscos...) que precisam de um dono. Clique em um item para designar o responsável." />
                </div>
                <div className="flex gap-8 px-4 pt-4">
                  {[[ss.total, 'total', 'text-slate-900'], [ss.ok, 'ok', 'text-green-600'], [ss.andamento, 'andamento', 'text-amber-500'], [ss.atrasados, 'atrasados', 'text-red-600']].map(([v, l, c]) => (
                    <div key={l as string}><div className={cx('text-lg font-bold', c as string)}>{v}</div><div className="text-[10px] text-slate-400">{l}</div></div>
                  ))}
                </div>
                <div className="px-4 py-3">
                  <div className="flex h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="bg-green-500" style={{ width: `${ss.total ? (ss.ok / ss.total) * 100 : 0}%` }} />
                    <div className="bg-amber-400" style={{ width: `${ss.total ? (ss.andamento / ss.total) * 100 : 0}%` }} />
                  </div>
                  <div className="mt-1.5 flex gap-3 text-[9px]"><span className="text-green-600">● Entregue</span><span className="text-amber-500">● Andamento</span><span className="text-red-500">● Atrasado</span><span className="text-slate-400">● Sem dono</span></div>
                </div>
                <div className="scroll-thin max-h-[300px] flex-1 overflow-y-auto border-t border-slate-100">
                  {d.sgiItems.length === 0 && <p className="py-10 text-center text-xs text-slate-400">Ative uma norma para carregar os itens do SGI.</p>}
                  {d.sgiItems.map(s => {
                    const u = userById(d, s.ownerId); const [lbl, col] = statusBadge[s.status];
                    return (
                      <button key={s.id} onClick={() => setAssign(s.id)} className="flex w-full items-center gap-2 border-b border-slate-50 px-4 py-2.5 text-left hover:bg-slate-50">
                        <span className="flex-1 text-xs font-medium text-slate-800">{s.title}</span>
                        <Badge color={col}>{lbl}</Badge>
                        <span className={cx('flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold', u ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-400')}>{u ? u.name[0].toUpperCase() : '?'}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                      </button>
                    );
                  })}
                </div>
              </Card>

              {/* Alerts */}
              <Card className="flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-2 text-sm font-semibold"><AlertCircle className="h-4 w-4 text-red-500" />Alertas do Dia<span className="rounded-full bg-red-100 px-1.5 text-[10px] font-bold text-red-600">{alertTotal}</span></div>
                  <SaibaMais text="Itens que exigem ação hoje. Clique em qualquer linha para ir direto ao módulo correspondente." />
                </div>
                <div className="flex-1">
                  {alerts.map(a => (
                    <button key={a.label} onClick={() => nav(a.to)} className="flex w-full items-center gap-3 border-b border-slate-50 px-4 py-[13px] text-left hover:bg-slate-50">
                      <span className={cx('flex h-7 w-7 items-center justify-center rounded-md', a.tone === 'red' ? 'bg-red-50 text-red-500' : a.tone === 'orange' ? 'bg-orange-50 text-orange-500' : 'bg-slate-50 text-slate-400')}><a.icon className="h-4 w-4" /></span>
                      <span className="flex-1 text-xs text-slate-700">{a.label}</span>
                      <span className={cx('text-base font-bold', a.n === 0 ? 'text-slate-400' : a.tone === 'red' ? 'text-red-600' : 'text-orange-500')}>{a.n}</span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                    </button>
                  ))}
                </div>
                <p className="py-2.5 text-center text-[10px] text-slate-400">Atualizado agora · clique em qualquer item para navegar</p>
              </Card>

              {/* Readiness */}
              <Card className="flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-2 text-sm font-semibold"><TrendingUp className="h-4 w-4 text-blue-600" />Prontidão para Auditoria</div>
                  <SaibaMais text="Média entre itens do SGI entregues, delegações entregues e conformidade documental (documentos publicados vs. exigidos)." />
                </div>
                <div className="flex-1 px-4 py-4">
                  <div className="flex items-center gap-5">
                    <Ring value={readiness} size={80} stroke={6} color={readiness >= 70 ? '#16a34a' : readiness >= 40 ? '#f59e0b' : '#dc2626'} track="#f1f5f9">
                      <span className="text-base font-bold text-red-600" style={{ color: readiness >= 70 ? '#16a34a' : readiness >= 40 ? '#d97706' : undefined }}>{readiness}%</span><span className="text-[8px] text-slate-400">prontidão</span>
                    </Ring>
                    <div className="flex-1 space-y-3">
                      {[[`SGI (${ss.ok}/${ss.total})`, sgiPct], [`Delegações (${delivered}/${delegTotal})`, delegPct], ['Conformidade', confPct]].map(([l, v]) => (
                        <div key={l as string}><div className="mb-1 flex justify-between text-[10px]"><span className="text-slate-600">{l}</span><span className="font-bold text-red-600">{v}%</span></div><Progress value={v as number} color="bg-red-400" /></div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-6 text-[10px] font-bold text-slate-600">POR NORMA</div>
                  {norms.map(n => { const v = normConformity(d, n.id); return (
                    <div key={n.id} className="mt-2 flex items-center gap-3 text-[10px]"><span className="w-16 text-slate-500">{n.name}</span><Progress value={v} color="bg-blue-500" /><span className="w-8 text-right font-bold text-red-600">{v}%</span></div>
                  ); })}
                  <div className="mt-6 text-[10px] font-bold text-slate-600">PRÓXIMA AUDITORIA</div>
                  {nextAudit ? (
                    <button onClick={() => nav(`/audits/${nextAudit.id}`)} className="mt-2 w-full rounded-lg border border-slate-200 p-2 text-left text-xs hover:bg-slate-50"><b>{nextAudit.title}</b><div className="text-slate-400">{new Date(nextAudit.date + 'T12:00').toLocaleDateString('pt-BR')}</div></button>
                  ) : <p className="mt-6 text-center text-[11px] text-slate-400">Nenhuma auditoria agendada</p>}
                </div>
                <button onClick={() => nav('/audits')} className="border-t border-slate-100 py-2.5 text-center text-[11px] font-semibold text-blue-700 hover:bg-slate-50">Ver auditorias ›</button>
              </Card>
            </div>

            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-slate-800"><Target className="h-4 w-4 text-slate-500" />Ciclo PDCA — Melhoria Contínua</div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {[
                ['P', 'Planejar', 'Plan', `${d.kpis.filter(k => k.objective).length} objetivos · ${d.kpis.length} KPIs configurados`, 'border-blue-200 bg-blue-50/40', 'text-blue-700', Target, () => setKpiOpen(true)],
                ['D', 'Executar', 'Do', `${d.actionPlans.filter(a => a.status !== 'Concluído').length} planos de ação em aberto`, 'border-blue-200 bg-blue-50/40', 'text-blue-700', ListChecks, () => nav('/action-plans')],
                ['C', 'Verificar', 'Check', `${d.audits.filter(a => a.status === 'Concluída').length} análises críticas realizadas`, 'border-violet-200 bg-violet-50/40', 'text-violet-700', ClipboardCheck, () => nav('/audits')],
                ['A', 'Agir', 'Act', `${d.improvements.length} melhorias (Kaizen)`, 'border-amber-200 bg-amber-50/50', 'text-amber-700', Lightbulb, () => nav('/qualidade?tab=melhoria')],
              ].map(([l, t, en, s, box, col, Ic, fn]) => {
                const I = Ic as typeof Target;
                return (
                  <div key={l as string} className={cx('rounded-xl border p-4', box as string)}>
                    <div className="flex items-center gap-3">
                      <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg bg-white', col as string)}><I className="h-4 w-4" /></span>
                      <div><div className="text-sm font-semibold text-slate-900"><span className={col as string}>{l as string}</span> {t as string} <span className="text-[10px] font-normal text-slate-400">({en as string})</span></div><div className="text-xs text-slate-500">{s as string}</div></div>
                    </div>
                    <button onClick={fn as () => void} className="mt-3 text-[11px] text-slate-500 hover:text-blue-700">Acessar ›</button>
                  </div>
                );
              })}
            </div>
          </>
        ) : <Executive />}
      </div>

      <AssignModal open={!!item} onClose={() => setAssign(null)} title={`Designar responsável — ${item?.title ?? ''}`} current={item?.ownerId ?? null}
        subtitle="O responsável recebe o item na sua Bancada de Trabalho e será notificado por e-mail."
        onSave={(u) => { if (!item) return; update(x => { const s = x.sgiItems.find(y => y.id === item.id)!; s.ownerId = u; if (u && s.status === 'sem_dono') s.status = 'delegado'; if (!u && !['entregue', 'aprovado'].includes(s.status)) s.status = 'sem_dono'; }); log('sgi_delegation', u ? 'Responsável atualizado' : 'Responsável removido'); toast('Responsável atualizado'); }} />
      <KpiModal open={kpiOpen} onClose={() => setKpiOpen(false)} />
    </div>
  );
}

function KpiModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useData();
  const { update, log, toast } = useStore();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: '', objective: '', target: '', current: '', unit: '%', frequency: 'Mensal', normId: '' });
  const norms = activeNormDefs(d);
  const save = () => {
    update(x => { x.kpis.push({ id: uid('kpi'), name: f.name, objective: f.objective, target: Number(f.target) || 0, current: Number(f.current) || 0, unit: f.unit, frequency: f.frequency, normId: f.normId ? Number(f.normId) : null }); });
    log('KPI', 'Indicador criado'); toast('Indicador cadastrado'); setAdding(false); setF({ name: '', objective: '', target: '', current: '', unit: '%', frequency: 'Mensal', normId: '' });
  };
  return (
    <Modal open={open} onClose={onClose} title="Indicadores KPI monitorados" width="max-w-3xl"
      footer={adding ? <><Button variant="outline" onClick={() => setAdding(false)}>Cancelar</Button><Button disabled={!f.name.trim()} onClick={save}>Salvar indicador</Button></> : <><Button variant="outline" onClick={onClose}>Fechar</Button><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Novo indicador</Button></>}>
      {adding ? (
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><Field label="Nome do indicador" required><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Ex: Índice de satisfação do cliente" /></Field></div>
          <div className="col-span-2"><Field label="Objetivo vinculado (SMART)"><input className="input" value={f.objective} onChange={e => setF({ ...f, objective: e.target.value })} placeholder="Ex: Atingir 90% de satisfação até dez/2026" /></Field></div>
          <Field label="Meta"><input type="number" className="input" value={f.target} onChange={e => setF({ ...f, target: e.target.value })} /></Field>
          <Field label="Valor atual"><input type="number" className="input" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></Field>
          <Field label="Unidade"><select className="input" value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })}><option>%</option><option>un</option><option>dias</option><option>horas</option><option>R$</option></select></Field>
          <Field label="Frequência"><select className="input" value={f.frequency} onChange={e => setF({ ...f, frequency: e.target.value })}><option>Mensal</option><option>Trimestral</option><option>Semestral</option><option>Anual</option></select></Field>
          <div className="col-span-2"><Field label="Norma"><select className="input" value={f.normId} onChange={e => setF({ ...f, normId: e.target.value })}><option value="">Todas / SGI</option>{norms.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field></div>
        </div>
      ) : d.kpis.length === 0 ? (
        <div className="py-10 text-center"><BarChart3 className="mx-auto mb-2 h-10 w-10 text-slate-300" /><p className="font-medium text-slate-500">Nenhum indicador monitorado</p><p className="text-sm text-slate-400">Cadastre KPIs para acompanhar os objetivos do SGI (§6.2 e §9.1).</p></div>
      ) : (
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2">Indicador</th><th>Meta</th><th>Atual</th><th>Frequência</th><th>Status</th><th /></tr></thead>
          <tbody>{d.kpis.map(k => { const ok = k.current >= k.target; return (
            <tr key={k.id} className="border-b border-slate-50"><td className="py-2.5"><div className="font-medium">{k.name}</div><div className="text-xs text-slate-400">{k.objective}</div></td><td>{k.target}{k.unit}</td><td>{k.current}{k.unit}</td><td>{k.frequency}</td>
              <td><Badge color={ok ? 'green' : 'red'}>{ok ? 'Na meta' : 'Abaixo da meta'}</Badge></td>
              <td><button onClick={() => update(x => { x.kpis = x.kpis.filter(y => y.id !== k.id); })} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td></tr>
          ); })}</tbody>
        </table>
      )}
    </Modal>
  );
}

function Executive() {
  const d = useData();
  const nav = useNavigate();
  const norms = activeNormDefs(d);
  const js = journeyStats(d);
  const ds = delegationStats(d);
  const trainingStats = useMemo(() => {
    const all = d.trainings.flatMap(t => t.assignments.map(a => ({ a, t })));
    const done = all.filter(x => x.a.completedAt).length;
    return { total: all.length, done, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
  }, [d.trainings]);
  const byStatus = [
    ['Sem dono', ds.semDono, 'bg-slate-300'], ['Em andamento', ds.andamento, 'bg-amber-400'], ['Concluídos', ds.concluidos, 'bg-green-500'],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {[[`${js.pct}%`, 'Jornada de certificação', `${js.completed} de 6 passos concluídos`, 'text-blue-700'], [`${trainingStats.pct}%`, 'Conclusão de treinamentos', `${trainingStats.done}/${trainingStats.total} atribuições`, 'text-green-600'],
          [norms.length, 'Normas ativas', norms.map(n => n.name).join(' · ') || '—', 'text-violet-700'], [d.users.filter(u => u.status === 'ativo').length, 'Colaboradores ativos', `${d.departments.length} departamentos`, 'text-slate-900']].map(([v, l, s, c]) => (
          <Card key={l as string} className="p-5"><div className={cx('text-3xl font-bold', c as string)}>{v}</div><div className="mt-1 text-sm font-semibold text-slate-800">{l}</div><div className="text-xs text-slate-400">{s}</div></Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Conformidade por norma</div>
          {norms.length === 0 && <p className="text-sm text-slate-400">Nenhuma norma ativa.</p>}
          {norms.map(n => { const v = normConformity(d, n.id); return (
            <button key={n.id} onClick={() => nav(`/norms/${n.id}`)} className="mb-4 block w-full text-left">
              <div className="mb-1 flex justify-between text-sm"><span className={cx('font-semibold', n.color.text)}>{n.name}</span><span className="font-bold text-slate-700">{v}%</span></div>
              <div className="relative"><Progress value={v} color={n.color.dot} h="h-3" /><div className="absolute top-0 h-3 border-l-2 border-slate-800" style={{ left: '80%' }} title="Meta 80%" /></div>
            </button>
          ); })}
          <p className="text-[11px] text-slate-400">A linha vertical indica a meta de conformidade configurada em Alertas Proativos (80%).</p>
        </Card>
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Distribuição das delegações</div>
          <div className="flex h-6 overflow-hidden rounded-lg">{byStatus.map(([l, v, c]) => <div key={l} className={c} style={{ width: `${ds.total ? (v / ds.total) * 100 : 0}%` }} title={`${l}: ${v}`} />)}</div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {byStatus.map(([l, v, c]) => <div key={l} className="rounded-lg border border-slate-100 p-3"><div className="flex items-center gap-2 text-xs text-slate-500"><span className={cx('h-2.5 w-2.5 rounded-sm', c)} />{l}</div><div className="mt-1 text-xl font-bold">{v}</div><div className="text-[10px] text-slate-400">{ds.total ? Math.round((v / ds.total) * 100) : 0}% de {ds.total}</div></div>)}
          </div>
          <div className="mt-5 text-sm font-semibold">Jornada de certificação</div>
          <div className="mt-2 space-y-2">
            {d.journey.map((s, i) => <div key={s.id} className="flex items-center gap-3 text-xs"><span className={cx('flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold', s.completed ? 'bg-green-500 text-white' : 'bg-slate-100 text-slate-500')}>{s.completed ? '✓' : s.id}</span><span className="flex-1 text-slate-700">{s.title}</span><span className="text-slate-400">{js.statuses[i]}</span></div>)}
          </div>
        </Card>
      </div>
      <Card className="flex items-center gap-3 p-4 text-sm text-slate-600"><AlertTriangle className="h-4 w-4 text-amber-500" />Para relatórios detalhados por cláusula, acesse <button onClick={() => nav('/documents')} className="font-semibold text-blue-700 hover:underline">Documentos › Saúde Documental</button>.</Card>
    </div>
  );
}
