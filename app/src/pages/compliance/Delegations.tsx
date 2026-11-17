import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Shield, AlertCircle, User as UserIcon, CalendarX, ChevronRight, ChevronDown, Info, UserPlus, Search, LayoutList, Users as UsersIcon, Sparkles, Check, RotateCcw, CheckCircle2, Clock, Filter } from 'lucide-react';
import { useStore, useData, delegationStats, userById, activeUsers, isOverdue, daysLate, fmtDate, activeNormDefs } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Progress, Ring } from '@/components/compliance/ui';
import { CLAUSE_GROUPS, groupOfClause, normById } from '@/data/compliance/norms';
import type { Delegation, DelegStatus } from '@/types/compliance';
import { generateJson } from '@/lib/complianceAi';

const ST: Record<DelegStatus, [string, 'gray' | 'blue' | 'amber' | 'green' | 'orange']> = {
  sem_dono: ['Sem dono', 'gray'], delegado: ['Delegado', 'blue'], andamento: ['Em andamento', 'amber'], aguardando: ['Aguard. aprovação', 'orange'], entregue: ['Entregue', 'green'], aprovado: ['Aprovado', 'green'],
};
const normTag = (id: number) => { const n = normById(id); return <span key={id} className={cx('rounded border px-1.5 py-0.5 text-[10px] font-semibold', n.code === '9001' ? 'border-blue-200 bg-blue-50 text-blue-700' : n.code === '27701' ? 'border-purple-200 bg-purple-50 text-purple-700' : n.code === '27001' ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-green-200 bg-green-50 text-green-700')}>{n.name}</span>; };

export default function Delegations() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<'norma' | 'usuarios' | 'deptos'>('norma');
  const [norm, setNorm] = useState<number | 'all'>(sp.get('norm') ? Number(sp.get('norm')) : 'all');
  const [status, setStatus] = useState<'all' | DelegStatus>('all');
  const [mode, setMode] = useState<'modulo' | 'responsavel'>('modulo');
  const [q, setQ] = useState('');
  const [adv, setAdv] = useState(false);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [onlyNoSgd, setOnlyNoSgd] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [assignAll, setAssignAll] = useState<{ key: string; ids: string[] } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [reject, setReject] = useState<Delegation | null>(null);

  const stats = delegationStats(d);
  const norms = activeNormDefs(d);
  const filtered = useMemo(() => stats.items.filter(i =>
    (norm === 'all' || i.normId === norm) && (status === 'all' || i.status === status) &&
    (!q || `${i.code} ${i.title}`.toLowerCase().includes(q.toLowerCase())) && (!onlyOverdue || (isOverdue(i.due) && !['entregue', 'aprovado'].includes(i.status))) && (!onlyNoSgd || !i.inSgd) &&
    (ownerFilter === null || (ownerFilter === '' ? !i.ownerId : i.ownerId === ownerFilter))
  ), [stats.items, norm, status, q, onlyOverdue, onlyNoSgd, ownerFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; title: string; items: Delegation[] }>();
    for (const i of filtered) {
      const key = mode === 'modulo' ? groupOfClause(i.code) : i.ownerId ?? '__none';
      const title = mode === 'modulo' ? `${key === 'A' ? '' : key + ' '}${CLAUSE_GROUPS[key]}` : (userById(d, i.ownerId)?.name ?? 'Sem responsável');
      if (!map.has(key)) map.set(key, { key, title, items: [] });
      map.get(key)!.items.push(i);
    }
    return [...map.values()].sort((a, b) => mode === 'modulo' ? (a.key === 'A' ? 99 : Number(a.key)) - (b.key === 'A' ? 99 : Number(b.key)) : a.title.localeCompare(b.title));
  }, [filtered, mode, d]);

  const setItem = (id: string, patch: Partial<Delegation>, action: string) => {
    update(x => { const it = x.delegations.find(y => y.id === id)!; Object.assign(it, patch, { lastActivity: new Date().toISOString().slice(0, 10) }); if (patch.ownerId !== undefined) { if (patch.ownerId && it.status === 'sem_dono') it.status = 'delegado'; if (!patch.ownerId && !['entregue', 'aprovado'].includes(it.status)) it.status = 'sem_dono'; x.firstSteps[4].done = true; } });
    log('iso_delegation', action, `#${id.replace(/\D/g, '') || id}`);
  };
  const toggle = (k: string) => setExpanded(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const allExpanded = groups.length > 0 && groups.every(g => expanded.has(g.key));

  const ownersLoad = useMemo(() => {
    const m = new Map<string, Delegation[]>();
    stats.items.forEach(i => { if (i.ownerId) { if (!m.has(i.ownerId)) m.set(i.ownerId, []); m.get(i.ownerId)!.push(i); } });
    return [...m.entries()];
  }, [stats.items]);

  return (
    <div>
      <div className="border-b border-slate-200 bg-white px-4 pt-3">
        <div className="flex items-start justify-between">
          <div><div className="text-[10px] text-slate-400">Início / <span className="text-slate-700">Delegações</span></div><h1 className="text-sm font-bold">Centro de Delegações</h1></div>
          <Button size="sm" onClick={() => setAiOpen(true)}>+ Delegar com IA</Button>
        </div>
        <div className="mt-2 flex gap-1">
          {([['norma', 'Carga por Norma'], ['usuarios', 'Carga por Usuários'], ['deptos', 'Carga por Departamentos']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cx('-mb-px border-b-2 px-3 py-2 text-xs', tab === k ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-500')}>{l}</button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-6 border-b border-slate-200 bg-white px-4 py-3">
        {[[stats.total, 'Total de itens', 'text-slate-900'], [stats.semDono, 'Sem responsável', 'text-red-600'], [stats.andamento, 'Em andamento', 'text-blue-600'], [stats.concluidos, 'Concluídos', 'text-green-600']].map(([v, l, c]) => (
          <span key={l as string} className="flex items-baseline gap-1.5"><b className={cx('text-lg', c as string)}>{v}</b><span className="text-[10px] text-slate-400">{l}</span></span>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-500"><span className="h-2 w-2 rounded-full bg-green-500" />Atualizado agora</span>
      </div>
      <div className="space-y-2 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-[10px]">
          <span className="font-semibold text-slate-500">NORMA:</span>
          <button onClick={() => setNorm('all')} className={cx('rounded-full px-2.5 py-1 font-semibold', norm === 'all' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600')}>Todas</button>
          {norms.map(n => <button key={n.id} onClick={() => setNorm(n.id)} className={cx('rounded-full px-2.5 py-1', norm === n.id ? 'bg-slate-900 font-semibold text-white' : 'border border-slate-200 text-slate-600')}>{n.name}</button>)}
          {ownerFilter !== null && <button onClick={() => setOwnerFilter(null)} className="ml-2 rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">Responsável: {ownerFilter === '' ? 'Sem responsável' : userById(d, ownerFilter)?.name} ✕</button>}
        </div>
        {tab === 'norma' && (
          <div className="flex flex-wrap items-center gap-2">
            <select className="input !w-36 !py-1.5 !text-xs" value={status} onChange={e => setStatus(e.target.value as typeof status)}><option value="all">Todos</option>{Object.entries(ST).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[10px]">
              <button onClick={() => setMode('modulo')} className={cx('flex items-center gap-1 rounded-md px-2.5 py-1', mode === 'modulo' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-500')}><LayoutList className="h-3 w-3" />Por módulo</button>
              <button onClick={() => setMode('responsavel')} className={cx('flex items-center gap-1 rounded-md px-2.5 py-1', mode === 'responsavel' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-500')}><UsersIcon className="h-3 w-3" />Por responsável</button>
            </div>
            <div className="relative"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar nome ou código..." className="input !w-56 !py-1.5 pl-8 !text-xs" /></div>
            <div className="relative">
              <button onClick={() => setAdv(!adv)} className={cx('flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[10px]', onlyOverdue || onlyNoSgd ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600')}><Filter className="h-3 w-3" />Filtros avançados ▾</button>
              {adv && <><div className="fixed inset-0 z-20" onClick={() => setAdv(false)} /><div className="absolute left-0 top-8 z-30 w-60 space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-blue-600" checked={onlyOverdue} onChange={e => setOnlyOverdue(e.target.checked)} />Somente com prazo vencido</label>
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-blue-600" checked={onlyNoSgd} onChange={e => setOnlyNoSgd(e.target.checked)} />Somente sem documento no SGD</label>
              </div></>}
            </div>
            <button onClick={() => setExpanded(allExpanded ? new Set() : new Set(groups.map(g => g.key)))} className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[10px] text-slate-600"><ChevronDown className="h-3 w-3" />Expandir/Fechar todos</button>
            <span className="ml-auto text-[10px] text-slate-400">{filtered.length} itens</span>
          </div>
        )}
      </div>

      {tab === 'norma' && (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[10px] text-slate-500">
            <b>LEGENDA:</b><span>● Sem dono</span><span className="text-blue-600">● Delegado</span><span className="text-amber-500">● Em andamento</span><span className="text-green-600">● Aprovado</span>
            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-amber-700">⏱ Aguard. aprovação</span><i>= entregue, mas o documento ainda precisa ser aprovado em <b>Documentos SGD → Aprovações</b></i>
          </div>
          <div className="space-y-3 p-4">
            {groups.length === 0 && <Card className="p-10 text-center text-sm text-slate-400">{stats.total === 0 ? 'Ative uma norma em Minhas Normas para carregar os requisitos.' : 'Nenhum item encontrado com os filtros atuais.'}</Card>}
            {groups.map(g => {
              const total = g.items.length;
              const deleg = g.items.filter(i => i.ownerId).length;
              const deliv = g.items.filter(i => ['entregue', 'aprovado'].includes(i.status)).length;
              const semResp = total - deleg;
              const inSgd = g.items.filter(i => i.inSgd).length;
              const approved = g.items.filter(i => i.status === 'aprovado').length;
              const owners = [...new Set(g.items.map(i => i.ownerId).filter(Boolean))] as string[];
              const lateMax = Math.max(0, ...g.items.filter(i => i.ownerId && !['entregue', 'aprovado'].includes(i.status)).map(i => daysLate(i.due)));
              const lastAct = g.items.map(i => i.lastActivity).filter(Boolean).sort().pop();
              const normIds = [...new Set(g.items.map(i => i.normId))];
              const pct = Math.round((deleg / total) * 100);
              const open = expanded.has(g.key);
              return (
                <Card key={g.key} className={cx('overflow-hidden', deleg === total ? 'border-green-200' : 'border-blue-100')}>
                  <div className="flex gap-3 px-4 py-3">
                    <Shield className="mt-1 h-4 w-4 text-blue-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap gap-1">{normIds.map(normTag)}</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{mode === 'modulo' ? <><span className="text-blue-600">{g.key === 'A' ? '' : g.key}</span> {CLAUSE_GROUPS[g.key]}</> : g.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>{total} subitens</span><span className="text-blue-600">· {inSgd} no SGD</span>
                        {semResp > 0 && <span className="flex items-center gap-1 text-red-600"><AlertCircle className="h-3 w-3" />{semResp} sem responsável</span>}
                        {owners.length > 0 && <span className="flex items-center gap-1"><UserIcon className="h-3 w-3" />{owners.map(o => userById(d, o)?.name).join(', ')}</span>}
                        {lateMax > 0 && <span className="flex items-center gap-1 font-semibold text-red-600"><CalendarX className="h-3 w-3" />Atrasada {lateMax} dias</span>}
                        {approved > 0 && <span className="text-green-600">{approved} aprovado{approved > 1 ? 's' : ''}</span>}
                        {lastAct && <span className="text-slate-400">Últ. atividade: {fmtDate(lastAct)}</span>}
                      </div>
                      <div className="mt-2 flex items-center gap-4">
                        <div className="flex-1 space-y-1.5"><Progress value={pct} color={pct === 100 ? 'bg-green-500' : pct >= 40 ? 'bg-orange-400' : 'bg-red-400'} /><Progress value={(deliv / total) * 100} color="bg-green-500" /></div>
                        <div className="w-36 text-right text-[11px]"><div className="font-semibold text-slate-700">{deleg}/{total} delegados ({pct}%)</div><div className={deliv === total ? 'text-green-600' : 'text-slate-500'}>{deliv}/{total} entregues ({Math.round((deliv / total) * 100)}%)</div></div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <button onClick={() => toggle(g.key)}><ChevronRight className={cx('h-4 w-4 text-slate-400 transition', open && 'rotate-90')} /></button>
                      <Button size="xs" onClick={() => toggle(g.key)}><Info className="h-3 w-3" />{open ? 'Ocultar itens' : 'Veja Detalhes do Item'}</Button>
                      <Button size="xs" variant="outline" className="text-blue-700" onClick={() => setAssignAll({ key: g.title, ids: g.items.map(i => i.id) })}><UserPlus className="h-3 w-3" />Atribuir todos</Button>
                    </div>
                  </div>
                  {open && (
                    <div className="border-t border-slate-100">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-left text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-2">Requisito</th><th>Status</th><th>Responsável</th><th>Prazo</th><th>SGD</th><th className="px-4 text-right">Ações</th></tr></thead>
                        <tbody>
                          {g.items.map(i => {
                            const [lbl, col] = ST[i.status];
                            const late = i.ownerId && isOverdue(i.due) && !['entregue', 'aprovado'].includes(i.status);
                            return (
                              <tr key={i.id} className="border-t border-slate-50 hover:bg-slate-50/60">
                                <td className="px-4 py-2"><div className="flex items-center gap-2">{normTag(i.normId)}<span className="font-mono text-slate-400">{i.code}</span></div><div className="mt-0.5 font-medium text-slate-800">{i.title}</div>{i.note && <div className={cx('text-[10px]', i.note === 'Importado por IA' ? 'text-violet-600' : 'text-amber-600')}>{i.note === 'Importado por IA' ? '✦ Importado por IA' : `Ressalva: ${i.note}`}</div>}</td>
                                <td><Badge color={col}>{lbl}</Badge></td>
                                <td><select className="w-36 rounded border border-slate-200 bg-white px-1.5 py-1" value={i.ownerId ?? ''} onChange={e => setItem(i.id, { ownerId: e.target.value || null }, e.target.value ? 'Responsável atribuído' : 'Responsável removido')}><option value="">— Sem dono —</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
                                <td><input type="date" className={cx('rounded border px-1.5 py-1', late ? 'border-red-300 text-red-600' : 'border-slate-200')} value={i.due ?? ''} onChange={e => setItem(i.id, { due: e.target.value || null }, 'Prazo atualizado')} />{late && <div className="text-[10px] text-red-600">{daysLate(i.due)} dias de atraso</div>}</td>
                                <td>{i.inSgd ? <span className="text-blue-600">✓</span> : <button onClick={() => nav('/documents?tab=meus')} className="text-[10px] text-slate-400 hover:text-blue-600">criar doc</button>}</td>
                                <td className="px-4 text-right">
                                  <div className="flex justify-end gap-1">
                                    {['delegado', 'andamento'].includes(i.status) && <button onClick={() => { setItem(i.id, { status: 'aguardando' }, 'Entrega registrada'); toast('Entrega registrada — aguardando aprovação'); }} className="rounded border border-slate-200 px-2 py-1 text-[10px] hover:bg-white">Registrar entrega</button>}
                                    {i.status === 'aguardando' && <><button onClick={() => { setItem(i.id, { status: 'aprovado', note: undefined }, 'Requisito aprovado'); toast('Requisito aprovado'); }} className="flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-[10px] text-white"><Check className="h-3 w-3" />Aprovar</button><button onClick={() => setReject(i)} className="flex items-center gap-1 rounded border border-amber-300 px-2 py-1 text-[10px] text-amber-700"><RotateCcw className="h-3 w-3" />Ressalva</button></>}
                                    {i.status === 'aprovado' && <span className="flex items-center gap-1 text-[10px] text-green-600"><CheckCircle2 className="h-3 w-3" />Concluído</span>}
                                    {i.status === 'sem_dono' && <span className="text-[10px] text-slate-400">Atribua um responsável</span>}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      {tab === 'usuarios' && (
        <div className="p-4">
          <div className="mb-2 text-[10px] text-slate-400">{ownersLoad.length} responsáveis · delegações ativas</div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ownersLoad.map(([uid, items]) => {
              const u = userById(d, uid)!; const done = items.filter(i => ['entregue', 'aprovado'].includes(i.status)).length; const pct = Math.round((done / items.length) * 100);
              return (
                <Card key={uid} className="p-4">
                  <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{u?.name[0].toUpperCase()}</span><div><div className="text-sm font-semibold">{u?.name}</div><div className="text-[10px] text-slate-400">{u?.email}</div></div></div>
                  <div className="my-4 grid grid-cols-3 text-center"><div><div className="font-bold">{items.length}</div><div className="text-[9px] text-slate-400">Total</div></div><div><div className="font-bold text-blue-600">{items.length - done}</div><div className="text-[9px] text-blue-500">Em curso</div></div><div><div className="font-bold text-green-600">{done}</div><div className="text-[9px] text-green-600">Concluídos</div></div></div>
                  <div className="flex justify-between text-[9px] text-slate-400"><span>Progresso</span><span>{pct}%</span></div><Progress value={pct} color="bg-green-500" />
                  <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-100 p-2.5"><Ring value={pct} size={28} stroke={3} color="#ef4444" /><div><div className="text-[10px] font-semibold">{pct}% concluído</div><div className="text-[9px] text-slate-400">{done}/{items.length} itens finalizados</div></div></div>
                  <button onClick={() => { setOwnerFilter(uid); setTab('norma'); setExpanded(new Set(groups.map(gg => gg.key))); }} className="mt-3 w-full rounded-lg border border-slate-200 py-1.5 text-[10px] text-slate-700 hover:bg-slate-50">Ver delegações →</button>
                </Card>
              );
            })}
            <Card className="border-red-200 bg-red-50/50 p-4">
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-slate-500">?</span><div><div className="text-sm font-semibold">Sem responsável</div><div className="text-[10px] text-red-500">Requer delegação</div></div></div>
              <div className="mt-4 text-3xl font-bold text-red-600">{stats.semDono}</div><div className="text-[10px] text-slate-500">itens aguardando atribuição</div>
              <button onClick={() => { setOwnerFilter(''); setTab('norma'); }} className="mt-4 w-full rounded-lg bg-red-600 py-2 text-[11px] font-semibold text-white hover:bg-red-700">Ver itens sem responsável →</button>
            </Card>
          </div>
        </div>
      )}

      {tab === 'deptos' && (
        <div className="p-4">
          <div className="mb-2 text-[10px] text-slate-400">{d.departments.length} departamentos</div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {d.departments.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhum departamento cadastrado.</Card>}
            {d.departments.map(dep => {
              const members = d.users.filter(u => u.deptIds.includes(dep.id)).map(u => u.id);
              const items = stats.items.filter(i => !!i.ownerId && members.includes(i.ownerId));
              return (
                <Card key={dep.id} className="p-4">
                  <div className="flex items-start gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">{dep.name.slice(0, 2).toUpperCase()}</span><div className="flex-1"><div className="text-sm font-semibold">{dep.name}</div><div className="text-[10px] text-slate-400">{items.length} delegações · {members.length} membro(s)</div></div><div className="text-center"><div className="text-lg font-bold">{items.length}</div><div className="text-[9px] text-slate-400">itens</div></div></div>
                  {items.length === 0 ? <p className="py-6 text-center text-[10px] italic text-slate-400">Nenhum item delegado a este departamento</p>
                    : <div className="my-3 space-y-1">{items.slice(0, 5).map(i => <div key={i.id} className="flex items-center gap-2 text-[11px]"><span className="font-mono text-slate-400">{i.code}</span><span className="flex-1 truncate">{i.title}</span><Badge color={ST[i.status][1]}>{ST[i.status][0]}</Badge></div>)}{items.length > 5 && <div className="text-[10px] text-slate-400">+{items.length - 5} itens</div>}</div>}
                  <button onClick={() => { if (members[0]) { setOwnerFilter(members[0]); setTab('norma'); } else toast('Nenhum membro vinculado a este departamento', 'info'); }} className="w-full rounded-lg border border-slate-200 py-1.5 text-[10px] text-slate-700 hover:bg-slate-50">Ver delegações do departamento →</button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <AssignAllModal data={assignAll} onClose={() => setAssignAll(null)} onSave={(userId, due, onlyEmpty) => {
        if (!assignAll) return;
        update(x => { x.delegations.forEach(it => { if (assignAll.ids.includes(it.id) && (!onlyEmpty || !it.ownerId)) { it.ownerId = userId; if (it.status === 'sem_dono') it.status = 'delegado'; if (due) it.due = due; it.lastActivity = new Date().toISOString().slice(0, 10); } }); x.firstSteps[4].done = true; });
        log('iso_delegation', 'Delegação em lote', `${assignAll.ids.length} itens`); toast(`Itens de "${assignAll.key}" atribuídos`);
      }} />
      <AiDelegate open={aiOpen} onClose={() => setAiOpen(false)} />
      <RejectModal item={reject} onClose={() => setReject(null)} onSave={note => { if (!reject) return; setItem(reject.id, { status: 'andamento', note }, 'Devolvido com ressalva'); toast('Item devolvido ao responsável com ressalva', 'info'); }} />
    </div>
  );
}

function AssignAllModal({ data, onClose, onSave }: { data: { key: string; ids: string[] } | null; onClose: () => void; onSave: (u: string, due: string | null, onlyEmpty: boolean) => void }) {
  const d = useData();
  const [u, setU] = useState(''); const [due, setDue] = useState(''); const [onlyEmpty, setOnlyEmpty] = useState(true);
  return (
    <Modal open={!!data} onClose={onClose} title={`Atribuir todos — ${data?.key ?? ''}`} width="max-w-md"
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={!u} onClick={() => { onSave(u, due || null, onlyEmpty); setU(''); setDue(''); onClose(); }}>Atribuir {data?.ids.length} itens</Button></>}>
      <div className="space-y-4">
        <Field label="Responsável" required><select className="input" value={u} onChange={e => setU(e.target.value)}><option value="">Selecione...</option>{activeUsers(d).map(x => <option key={x.id} value={x.id}>{x.name} ({x.email})</option>)}</select></Field>
        <Field label="Prazo (opcional)"><input type="date" className="input" value={due} onChange={e => setDue(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-blue-600" checked={onlyEmpty} onChange={e => setOnlyEmpty(e.target.checked)} />Atribuir apenas itens sem responsável</label>
      </div>
    </Modal>
  );
}

function RejectModal({ item, onClose, onSave }: { item: Delegation | null; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Modal open={!!item} onClose={onClose} title="Devolver com ressalva" width="max-w-md"
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button variant="amber" disabled={!note.trim()} onClick={() => { onSave(note.trim()); setNote(''); onClose(); }}>Devolver</Button></>}>
      <p className="mb-3 text-sm text-slate-600"><b>{item?.code}</b> — {item?.title}</p>
      <Field label="Observação do aprovador" required><textarea className="input h-24" value={note} onChange={e => setNote(e.target.value)} placeholder="Descreva o que precisa ser ajustado..." /></Field>
    </Modal>
  );
}

function AiDelegate({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useData();
  const { update, log, toast } = useStore();
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<{ id: string; userId: string }[] | null>(null);
  const pool = activeUsers(d).filter(u => u.role !== 'Auditor');
  const close = () => { setPlan(null); setLoading(false); onClose(); };
  const generate = async () => {
    const unassigned = d.delegations.filter(i => d.activeNorms.includes(i.normId) && !i.ownerId);
    if (!unassigned.length || !pool.length) { setPlan([]); return; }
    const buildRoundRobin = (baseMap: Record<string, string> = {}) => {
      const byGroup: Record<string, string> = { ...baseMap };
      let k = 0;
      return unassigned.map(i => {
        const g = groupOfClause(i.code);
        if (!byGroup[g]) { byGroup[g] = pool[k % pool.length].id; k++; }
        return { id: i.id, userId: byGroup[g] };
      });
    };
    setLoading(true);
    try {
      const groups = [...new Set(unassigned.map(i => groupOfClause(i.code)))];
      const groupLines = groups.map(g => {
        const items = unassigned.filter(i => groupOfClause(i.code) === g);
        const examples = items.slice(0, 3).map(i => `${i.code} (${i.title})`).join('; ');
        return `- Grupo "${g}" (${CLAUSE_GROUPS[g] ?? 'Geral'}): ${items.length} itens — ex.: ${examples}`;
      });
      const userLines = pool.map(u => {
        const depts = d.departments.filter(dep => u.deptIds.includes(dep.id)).map(dep => dep.name).join(', ') || 'Sem departamento';
        return `- id: "${u.id}" | ${u.name} | Papel: ${u.role} | Departamentos: ${depts}`;
      });
      const raw = await generateJson<Record<string, string> | { group: string; userId: string }[]>(
        `Empresa: ${d.company.name || 'Organização'}\n\nGrupos de cláusulas ISO pendentes:\n${groupLines.join('\n')}\n\nColaboradores disponíveis:\n${userLines.join('\n')}`,
        `Associe cada grupo de cláusula (${groups.join(', ')}) ao "userId" do colaborador mais adequado considerando papel e departamento, distribuindo a carga entre os colaboradores disponíveis. Retorne um objeto JSON no formato { "grupo": "userId" } usando exatamente os IDs informados.`,
        800,
      );
      const validIds = new Set(pool.map(u => u.id));
      const mapped: Record<string, string> = {};
      if (Array.isArray(raw)) {
        raw.forEach(item => {
          if (item?.group && validIds.has(item.userId)) mapped[String(item.group)] = item.userId;
        });
      } else if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([g, uidVal]) => {
          if (typeof uidVal === 'string' && validIds.has(uidVal)) mapped[g] = uidVal;
        });
      }
      if (!Object.keys(mapped).length) throw new Error('Mapeamento inválido');
      setPlan(buildRoundRobin(mapped));
      toast('Sugestão de delegação gerada pela IA');
    } catch {
      setPlan(buildRoundRobin());
      toast('IA indisponível no momento — aplicada distribuição padrão', 'info');
    } finally {
      setLoading(false);
    }
  };
  const summary = plan ? Object.entries(plan.reduce<Record<string, number>>((a, x) => { a[x.userId] = (a[x.userId] ?? 0) + 1; return a; }, {})) : [];
  return (
    <Modal open={open} onClose={close} title={<span className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-purple-600" />Delegar com IA</span>} width="max-w-lg"
      footer={plan ? <><Button variant="outline" onClick={() => setPlan(null)}>Refazer</Button><Button disabled={!plan.length} onClick={() => { update(x => { plan.forEach(p => { const it = x.delegations.find(y => y.id === p.id)!; it.ownerId = p.userId; it.status = 'delegado'; it.lastActivity = new Date().toISOString().slice(0, 10); }); x.firstSteps[4].done = true; }); log('iso_delegation', 'Delegação com IA', `${plan.length} itens`); toast(`${plan.length} itens delegados`); close(); }}>Aplicar delegações</Button></> : <><Button variant="outline" onClick={close}>Cancelar</Button><Button variant="ai" loading={loading} disabled={!pool.length} onClick={generate}><Sparkles className="h-4 w-4" />Gerar sugestão</Button></>}>
      {!plan ? (
        <div className="space-y-3 text-sm text-slate-600">
          <p>A IA analisa os requisitos sem responsável e sugere a distribuição entre os colaboradores ativos, agrupando cada módulo (cláusula) em um único responsável para facilitar a gestão.</p>
          <div className="rounded-lg bg-slate-50 p-3 text-xs"><b>{d.delegations.filter(i => d.activeNorms.includes(i.normId) && !i.ownerId).length}</b> itens sem responsável · <b>{pool.length}</b> colaboradores disponíveis</div>
          <p className="text-xs text-slate-400">Você poderá revisar a sugestão antes de aplicar.</p>
        </div>
      ) : plan.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Todos os itens já possuem responsável. 🎉</p> : (
        <div>
          <p className="mb-3 text-sm text-slate-600">Sugestão de distribuição para <b>{plan.length}</b> itens:</p>
          <div className="space-y-2">{summary.map(([uid, n]) => <div key={uid} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{userById(d, uid)?.name[0].toUpperCase()}</span><span className="flex-1 text-sm">{userById(d, uid)?.name}</span><Badge color="purple">{n} itens</Badge></div>)}</div>
          <p className="mt-3 flex items-center gap-1 text-xs text-slate-400"><Clock className="h-3 w-3" />Os responsáveis serão notificados após aplicar.</p>
        </div>
      )}
    </Modal>
  );
}
