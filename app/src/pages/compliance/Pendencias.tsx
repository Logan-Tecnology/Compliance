import { useMemo, useState } from 'react';
import { Users as UsersIcon, GraduationCap, Briefcase, AlertTriangle, Search, ChevronDown } from 'lucide-react';
import { useData, isOverdue, fmtLong, fmtDate } from '@/store/complianceStore';
import { Avatar, Button, Card, cx } from '@/components/compliance/ui';
import { downloadCSV } from './Users';
import { assignmentStatus } from './TrainingReport';

export default function Pendencias() {
  const d = useData();
  const [only, setOnly] = useState(true);
  const [q, setQ] = useState('');
  const [exp, setExp] = useState<string | null>(null);
  const rows = useMemo(() => d.users.filter(u => u.status === 'ativo').map(u => {
    const trainings = d.trainings.flatMap(t => t.assignments.filter(a => a.userId === u.id && assignmentStatus(t, a) !== 'Concluído').map(a => ({ t, a })));
    const tasks = d.tasks.filter(t => t.userId === u.id && t.status === 'Pendente');
    const late = trainings.filter(x => isOverdue(x.a.due)).length + tasks.filter(t => isOverdue(t.due)).length;
    return { u, trainings, tasks, total: trainings.length + tasks.length, late };
  }).sort((a, b) => b.total - a.total || a.u.name.localeCompare(b.u.name)), [d]);
  const visible = rows.filter(r => (!only || r.total > 0) && (!q || `${r.u.name} ${r.u.email}`.toLowerCase().includes(q.toLowerCase())));
  const dept = (ids: string[]) => ids.map(i => d.departments.find(x => x.id === i)?.name).filter(Boolean).join(', ') || '—';

  return (
    <div className="p-6">
      <div className="mb-5 flex items-start justify-between">
        <div><h1 className="text-xl font-bold">Pendências por colaborador</h1><p className="text-sm text-slate-500">Quem tem treinamentos e tarefas em aberto — os com mais pendências aparecem primeiro.</p></div>
        <Button variant="outline" size="lg" onClick={() => downloadCSV('pendencias-colaboradores.csv', [['Colaborador', 'E-mail', 'Departamento', 'Treinamentos', 'Tarefas', 'Total', 'Atrasados', 'Última atividade'], ...visible.map(r => [r.u.name, r.u.email, dept(r.u.deptIds), String(r.trainings.length), String(r.tasks.length), String(r.total), String(r.late), fmtDate(r.u.lastActivity)])])}>Exportar Excel</Button>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[[UsersIcon, 'Colaboradores com pendência', rows.filter(r => r.total).length, `de ${rows.length} no total`, 'text-orange-500'], [GraduationCap, 'Treinamentos pendentes', rows.reduce((s, r) => s + r.trainings.length, 0), 'atribuídos e não concluídos', 'text-blue-700'], [Briefcase, 'Tarefas pendentes', rows.reduce((s, r) => s + r.tasks.length, 0), 'atribuídas e não concluídas', 'text-cyan-700'], [AlertTriangle, 'Itens atrasados', rows.reduce((s, r) => s + r.late, 0), 'passaram do prazo', 'text-red-600']].map(([I, l, v, s, c]) => { const Ic = I as typeof UsersIcon; return (
          <Card key={l as string} className="p-5"><div className="flex items-center gap-2 text-xs text-slate-600"><Ic className="h-4 w-4" />{l as string}</div><div className={cx('mt-2 text-2xl font-bold', c as string)}>{v as number}</div><div className="text-[11px] text-slate-400">{s as string}</div></Card>
        ); })}
      </div>
      <div className="mb-4 flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-blue-600" checked={only} onChange={e => setOnly(e.target.checked)} />Mostrar só quem tem pendência</label>
        <div className="relative w-56"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar colaborador..." value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      <Card>
        <div className="grid grid-cols-[2fr_1.2fr_1fr_1fr_0.6fr_1fr] border-b border-slate-200 px-4 py-3 text-[11px] font-semibold uppercase text-slate-500"><span>Colaborador</span><span>Departamento</span><span>Treinamentos</span><span>Tarefas</span><span>Total</span><span>Última atividade</span></div>
        {visible.length === 0 && <div className="py-10 text-center text-sm text-slate-400">Nenhum colaborador com pendências. 🎉</div>}
        {visible.map(r => (
          <div key={r.u.id} className="border-b border-slate-50">
            <button onClick={() => setExp(exp === r.u.id ? null : r.u.id)} className="grid w-full grid-cols-[2fr_1.2fr_1fr_1fr_0.6fr_1fr] items-center px-4 py-3 text-left hover:bg-slate-50">
              <span className="flex items-center gap-3"><Avatar name={r.u.name} /><span><span className="block font-medium">{r.u.name}</span><span className="block text-xs text-slate-400">{r.u.email}</span></span></span>
              <span className="text-slate-400">{dept(r.u.deptIds)}</span>
              <span className="flex items-center gap-1.5">{r.trainings.length ? <><GraduationCap className="h-4 w-4 text-slate-400" /><b>{r.trainings.length}</b></> : <span className="text-slate-300">—</span>}</span>
              <span className="flex items-center gap-1.5">{r.tasks.length ? <><Briefcase className="h-4 w-4 text-slate-400" /><b>{r.tasks.length}</b></> : <span className="text-slate-300">—</span>}</span>
              <b>{r.total}</b>
              <span className="flex items-center justify-between text-sm text-slate-500">{fmtLong(r.u.lastActivity)}{r.total > 0 && <ChevronDown className={cx('h-4 w-4 text-slate-300 transition', exp === r.u.id && 'rotate-180')} />}</span>
            </button>
            {exp === r.u.id && r.total > 0 && (
              <div className="space-y-1 bg-slate-50/60 px-16 py-3 text-xs">
                {r.trainings.map(({ t, a }) => <div key={t.id} className="flex items-center gap-2"><GraduationCap className="h-3.5 w-3.5 text-blue-600" />{t.title}<span className="text-slate-400">· {assignmentStatus(t, a)}{a.due ? ` · prazo ${fmtDate(a.due)}` : ''}</span>{isOverdue(a.due) && <span className="text-red-600">atrasado</span>}</div>)}
                {r.tasks.map(t => <div key={t.id} className="flex items-center gap-2"><Briefcase className="h-3.5 w-3.5 text-cyan-700" />{t.title}<span className="text-slate-400">· prazo {fmtDate(t.due)}</span>{isOverdue(t.due) && <span className="text-red-600">atrasado</span>}</div>)}
              </div>
            )}
          </div>
        ))}
      </Card>
      <p className="mt-4 text-xs text-slate-500">Pendências consideradas: treinamentos atribuídos e não concluídos (e periódicos vencidos) + tarefas atribuídas e não concluídas. Gerado em {new Date().toLocaleString('pt-BR')}.</p>
    </div>
  );
}
