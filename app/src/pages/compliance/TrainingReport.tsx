import { Fragment, useState } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ArrowLeft, Download, FileText, ShieldCheck, SlidersHorizontal, Search, Users as UsersIcon, CheckCircle2, Clock, BarChart3, Award, ChevronDown, RotateCcw, CheckCircle } from 'lucide-react';
import { useStore, useData, userById, fmtDate, isOverdue, todayISO } from '@/store/complianceStore';
import { Badge, Button, Card, cx } from '@/components/compliance/ui';
import { downloadCSV } from './Users';
import type { Assignment, Training } from '@/types/compliance';

export const assignmentStatus = (t: Training, a: Assignment): 'Concluído' | 'Reprovado' | 'Em andamento' | 'Não iniciado' =>
  a.completedAt ? 'Concluído' : a.attempts >= t.maxAttempts ? 'Reprovado' : a.attempts > 0 ? 'Em andamento' : 'Não iniciado';

const COLS = ['E-mail', 'Departamento', 'Atribuído', 'Prazo', 'Concluído', 'Nota', 'Tentativas', 'Status', 'Validade', 'Desempenho'] as const;

export default function TrainingReport() {
  const { id } = useParams();
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<'all' | 'done' | 'pend' | 'fail'>('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [cols, setCols] = useState<Set<string>>(new Set(COLS));
  const [colsOpen, setColsOpen] = useState(false);
  const [exp, setExp] = useState<string | null>(null);
  const t = d.trainings.find(x => x.id === id);
  if (!t) return <Navigate to="/trainings" replace />;
  const rows = t.assignments.map(a => ({ a, u: userById(d, a.userId), st: assignmentStatus(t, a) }));
  const done = rows.filter(r => r.st === 'Concluído'); const fail = rows.filter(r => r.st === 'Reprovado'); const pend = rows.filter(r => r.st === 'Em andamento' || r.st === 'Não iniciado');
  const list = (tab === 'all' ? rows : tab === 'done' ? done : tab === 'pend' ? pend : fail).filter(r => !q || `${r.u?.name} ${r.u?.email}`.toLowerCase().includes(q.toLowerCase()));
  const avg = done.length ? Math.round(done.reduce((s, r) => s + (r.a.score ?? 0), 0) / done.length) : 0;
  const finalized = done.length + fail.length;
  const deptName = (uid: string) => d.users.find(u => u.id === uid)?.deptIds.map(i => d.departments.find(x => x.id === i)?.name).filter(Boolean).join(', ') || '—';
  const validity = (a: Assignment) => (t.validityMonths && a.completedAt ? fmtDate(new Date(new Date(a.completedAt).setMonth(new Date(a.completedAt).getMonth() + t.validityMonths)).toISOString().slice(0, 10)) : '—');
  const show = (c: string) => cols.has(c);

  return (
    <div className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={() => nav(`/trainings?id=${t.id}`)} className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />Voltar aos treinamentos</button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => { downloadCSV(`relatorio-${t.title}.csv`, [['Colaborador', 'E-mail', 'Departamento', 'Atribuído', 'Prazo', 'Concluído', 'Nota', 'Tentativas', 'Status'], ...rows.map(r => [r.u?.name ?? '', r.u?.email ?? '', deptName(r.a.userId), fmtDate(r.a.assignedAt), fmtDate(r.a.due), fmtDate(r.a.completedAt), r.a.score === null ? '' : `${r.a.score}%`, `${r.a.attempts}/${t.maxAttempts}`, r.st])]); toast('Planilha exportada'); }}><Download className="h-4 w-4" />Exportar Excel</Button>
          <Button variant="outline" onClick={() => window.print()}><FileText className="h-4 w-4" />PDF do relatório</Button>
          <Button disabled={!sel.size} onClick={() => { log('Treinamento', `Evidência de competência gerada (${sel.size} colaboradores)`); toast(`Evidência formal gerada para ${sel.size} colaborador(es) — registrada com IP e dispositivo`); setSel(new Set()); }} className={cx(!sel.size && '!bg-blue-300')}><ShieldCheck className="h-4 w-4" />Gerar evidência</Button>
        </div>
      </div>
      <div className="mb-4 flex items-center justify-between">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          {([['all', 'Todos', rows.length], ['done', 'Concluídos', done.length], ['pend', 'Pendentes', pend.length], ['fail', 'Reprovados', fail.length]] as const).map(([k, l, n]) => (
            <button key={k} onClick={() => setTab(k)} className={cx('flex items-center gap-1.5 rounded-md px-3 py-1.5', tab === k ? 'bg-blue-700 font-semibold text-white' : 'text-slate-600')}>{l}<span className={cx('rounded px-1 text-[10px]', tab === k ? 'bg-white/25' : 'bg-slate-100')}>{n}</span></button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Button variant="outline" onClick={() => setColsOpen(!colsOpen)}><SlidersHorizontal className="h-4 w-4" />Colunas<ChevronDown className="h-3.5 w-3.5" /></Button>
            {colsOpen && <><div className="fixed inset-0 z-20" onClick={() => setColsOpen(false)} /><div className="absolute right-0 top-10 z-30 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">{COLS.map(c => <label key={c} className="flex items-center gap-2 px-2 py-1 text-xs"><input type="checkbox" className="accent-blue-600" checked={cols.has(c)} onChange={e => setCols(s => { const n = new Set(s); e.target.checked ? n.add(c) : n.delete(c); return n; })} />{c}</label>)}</div></>}
          </div>
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input w-56 pl-9" placeholder="Buscar colaborador..." value={q} onChange={e => setQ(e.target.value)} /></div>
        </div>
      </div>
      <Card className="mb-4 p-4">
        <div className="text-[11px] text-slate-400">{d.company.name} · Relatório de participação</div>
        <h1 className="text-lg font-bold">{t.title}</h1>
        <div className="mt-2 flex flex-wrap gap-2">{['ISO 7.2 Competência', 'ISO 7.3 Conscientização', `Nota mínima ${t.minScore}%`, `Até ${t.maxAttempts} tentativas`].map(x => <span key={x} className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700">{x}</span>)}</div>
        <div className="mt-3 text-[10px] text-slate-400">Gerado em {new Date().toLocaleString('pt-BR')}</div>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[[UsersIcon, 'Atribuídos', rows.length, `${finalized} finalizaram`, 'text-blue-700'], [CheckCircle2, 'Concluídos', done.length, `${rows.length ? Math.round((done.length / rows.length) * 100) : 0}% da equipe`, 'text-green-600'], [Clock, 'Pendentes', pend.length, `${pend.filter(r => r.st === 'Em andamento').length} em andamento · ${pend.filter(r => r.st === 'Não iniciado').length} não iniciados`, 'text-orange-500'],
          [BarChart3, 'Taxa de conclusão', `${rows.length ? Math.round((done.length / rows.length) * 100) : 0}%`, 'meta 100%', 'text-cyan-700'], [Award, 'Média de acertos', `${avg}%`, 'entre os concluídos', 'text-green-600'], [Award, 'Taxa de aprovação', `${finalized ? Math.round((done.length / finalized) * 100) : 0}%`, `${done.length} de ${finalized} finalizados`, 'text-blue-700']].map(([I, l, v, s, c]) => { const Ic = I as typeof UsersIcon; return (
          <Card key={l as string} className="p-4"><div className="flex items-center gap-1.5 text-[11px] text-slate-500"><Ic className="h-3.5 w-3.5" />{l as string}</div><div className={cx('mt-1 text-2xl font-bold', c as string)}>{v as string}</div><div className="text-[10px] text-slate-400">{s as string}</div></Card>
        ); })}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="border-b border-slate-200 text-left text-[10px] uppercase text-slate-500"><tr>
            <th className="px-4 py-3"><input type="checkbox" className="accent-blue-600" checked={list.length > 0 && list.every(r => sel.has(r.a.userId))} onChange={e => setSel(e.target.checked ? new Set(list.map(r => r.a.userId)) : new Set())} /></th>
            <th>Colaborador</th>{COLS.filter(show).map(c => <th key={c} className="px-2">{c}</th>)}<th />
          </tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={13} className="py-10 text-center text-slate-400">Nenhum colaborador nesta categoria.</td></tr>}
            {list.map(({ a, u, st }) => {
              const late = !a.completedAt && isOverdue(a.due);
              return (
                <Fragment key={a.userId}>
                  <tr key={a.userId} className={cx('border-b border-slate-50', st === 'Não iniciado' && 'bg-amber-50/40')}>
                    <td className="px-4 py-3"><input type="checkbox" className="accent-blue-600" checked={sel.has(a.userId)} onChange={e => setSel(s => { const n = new Set(s); e.target.checked ? n.add(a.userId) : n.delete(a.userId); return n; })} /></td>
                    <td><div className="flex items-center gap-2"><span className={cx('flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold text-white', ['bg-blue-600', 'bg-cyan-600', 'bg-violet-600', 'bg-amber-600', 'bg-red-600', 'bg-emerald-700', 'bg-pink-700', 'bg-slate-600'][(u?.name.charCodeAt(0) ?? 0) % 8])}>{u?.name[0].toUpperCase()}</span><span className="font-semibold">{u?.name ?? 'Usuário removido'}</span></div></td>
                    {show('E-mail') && <td className="px-2 text-xs text-blue-700">{u?.email}</td>}
                    {show('Departamento') && <td className="px-2 text-xs">{deptName(a.userId)}</td>}
                    {show('Atribuído') && <td className="px-2 text-xs">{fmtDate(a.assignedAt)}</td>}
                    {show('Prazo') && <td className={cx('px-2 text-xs', late && 'font-medium text-red-600')}>{fmtDate(a.due)}{late && ' · atrasado'}</td>}
                    {show('Concluído') && <td className="px-2 text-xs">{fmtDate(a.completedAt)}</td>}
                    {show('Nota') && <td className={cx('px-2 font-bold', a.score === null ? 'text-slate-400' : a.score >= t.minScore ? 'text-green-600' : 'text-red-600')}>{a.score === null ? '—' : `${a.score}%`}</td>}
                    {show('Tentativas') && <td className="px-2 text-sm"><b>{a.attempts}</b><span className="text-slate-400">/{t.maxAttempts}</span></td>}
                    {show('Status') && <td className="px-2"><Badge color={st === 'Concluído' ? 'green' : st === 'Reprovado' ? 'red' : st === 'Em andamento' ? 'amber' : 'indigo'}>{st === 'Concluído' ? '✓ ' : st === 'Reprovado' ? '✕ ' : ''}{st}</Badge></td>}
                    {show('Validade') && <td className="px-2 text-xs">{validity(a)}</td>}
                    {show('Desempenho') && <td className="px-2 w-44">{a.score === null ? <span className="text-[10px] text-slate-400">Aguardando início</span> : <><div className="relative h-1.5 rounded-full bg-slate-100"><div className={cx('h-1.5 rounded-full', a.score >= t.minScore ? 'bg-green-500' : 'bg-red-500')} style={{ width: `${a.score}%` }} /><div className="absolute -top-0.5 h-2.5 border-l-2 border-slate-500" style={{ left: `${t.minScore}%` }} /></div><div className="text-[9px] text-slate-400">meta {t.minScore}%</div></>}</td>}
                    <td className="pr-3"><div className="flex items-center gap-2">
                      {a.attempts > 0 && <button onClick={() => setExp(exp === a.userId ? null : a.userId)} className="text-slate-400"><ChevronDown className={cx('h-4 w-4 transition', exp === a.userId && 'rotate-180')} /></button>}
                      {(st === 'Reprovado' || st === 'Concluído') && <button title="Liberar nova tentativa" onClick={() => { update(x => { const aa = x.trainings.find(y => y.id === t.id)!.assignments.find(y => y.userId === a.userId)!; aa.attempts = 0; aa.completedAt = null; aa.score = null; aa.assignedAt = todayISO(); }); log('Treinamento', 'Tentativas liberadas'); toast(`Novas tentativas liberadas para ${u?.name}`); }} className="text-slate-400 hover:text-blue-600"><RotateCcw className="h-4 w-4" /></button>}
                    </div></td>
                  </tr>
                  {exp === a.userId && <tr key={a.userId + '-x'} className="bg-slate-50/60"><td /><td colSpan={12} className="px-2 py-2 text-xs text-slate-600"><CheckCircle className="mr-1 inline h-3 w-3 text-slate-400" />{a.attempts} tentativa(s) registrada(s) · última nota {a.score ?? 0}% · {a.completedAt ? `aprovado em ${fmtDate(a.completedAt)}` : st === 'Reprovado' ? 'limite de tentativas atingido' : 'em andamento'}</td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs text-blue-800">✓ Marque os colaboradores e clique em <b>Gerar evidência</b> para emitir um registro formal (com trilha de auditoria: IP e dispositivo da conclusão). Evidência de <b>competência e conscientização (ISO 7.2 / 7.3)</b>. Linhas em amarelo são <b>pendências</b>; a barra marca a nota mínima ({t.minScore}%).</div>
    </div>
  );
}
