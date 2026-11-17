import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Download, ClipboardCheck, Target, SquareCheck, Award, AlertTriangle, ListChecks, FolderOpen, FileText } from 'lucide-react';
import { useData, todayISO, addDays, userById } from '@/store/complianceStore';
import { Button, Card, cx } from '@/components/compliance/ui';

type Kind = 'Auditoria' | 'Análise Crítica' | 'Tarefa' | 'Certificado' | 'Não-Conformidade' | 'Plano de Ação' | 'Coleta Evidências' | 'Revisão Documento';
const KINDS: [Kind, typeof ClipboardCheck, string][] = [
  ['Auditoria', ClipboardCheck, 'text-purple-600'], ['Análise Crítica', Target, 'text-blue-600'], ['Tarefa', SquareCheck, 'text-slate-700'], ['Certificado', Award, 'text-amber-600'],
  ['Não-Conformidade', AlertTriangle, 'text-red-600'], ['Plano de Ação', ListChecks, 'text-orange-600'], ['Coleta Evidências', FolderOpen, 'text-teal-600'], ['Revisão Documento', FileText, 'text-indigo-600'],
];

export default function Calendar() {
  const d = useData();
  const nav = useNavigate();
  const [hidden, setHidden] = useState<Set<Kind>>(new Set());
  const today = todayISO(); const limit = addDays(today, 90);
  const events = useMemo(() => {
    const ev: { date: string; kind: Kind; title: string; sub: string; to: string }[] = [];
    d.audits.filter(a => a.status !== 'Concluída').forEach(a => ev.push({ date: a.date, kind: 'Auditoria', title: a.title, sub: a.type, to: `/audits/${a.id}` }));
    d.tasks.filter(t => t.status === 'Pendente' && t.due).forEach(t => ev.push({ date: t.due!, kind: 'Tarefa', title: t.title, sub: userById(d, t.userId)?.name ?? '', to: '/pendencias' }));
    d.actionPlans.filter(p => p.status !== 'Concluído' && p.due).forEach(p => ev.push({ date: p.due!, kind: p.ncType.startsWith('NC') ? 'Não-Conformidade' : 'Plano de Ação', title: p.title, sub: p.responsible || 'Sem responsável', to: '/action-plans' }));
    d.trainings.forEach(t => t.assignments.filter(a => !a.completedAt && a.due).forEach(a => ev.push({ date: a.due!, kind: 'Tarefa', title: `Treinamento: ${t.title}`, sub: userById(d, a.userId)?.name ?? '', to: `/trainings/${t.id}/report` })));
    d.documents.filter(x => x.status === 'Publicado').forEach(x => { const t = d.docTypes.find(y => y.id === x.typeId); ev.push({ date: addDays(x.createdAt, (t?.validityMonths ?? 12) * 30), kind: 'Revisão Documento', title: `${x.code} — ${x.title}`, sub: 'Revisão periódica', to: `/documents/${x.id}` }); });
    d.delegations.filter(x => x.ownerId && x.due && !['entregue', 'aprovado'].includes(x.status) && d.activeNorms.includes(x.normId)).forEach(x => ev.push({ date: x.due!, kind: 'Coleta Evidências', title: `§${x.code} ${x.title}`, sub: userById(d, x.ownerId)?.name ?? '', to: '/delegations' }));
    d.interestedParties.filter(p => p.nextReview).forEach(p => ev.push({ date: p.nextReview!, kind: 'Análise Crítica', title: `Revisão: ${p.name}`, sub: 'Partes interessadas', to: '/interested-parties' }));
    return ev.filter(e => e.date >= today && e.date <= limit).sort((a, b) => a.date.localeCompare(b.date));
  }, [d, today, limit]);
  const visible = events.filter(e => !hidden.has(e.kind));
  const byDate = visible.reduce<Record<string, typeof visible>>((acc, e) => { (acc[e.date] ||= []).push(e); return acc; }, {});

  const exportIcs = () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Logan Compliance//Calendario//PT-BR'];
    visible.forEach((e, i) => { const dt = e.date.replace(/-/g, ''); lines.push('BEGIN:VEVENT', `UID:lc-${i}-${dt}@logancompliance`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;VALUE=DATE:${dt}`, `SUMMARY:[${e.kind}] ${e.title.replace(/[,;]/g, ' ')}`, `DESCRIPTION:${e.sub.replace(/[,;]/g, ' ')}`, 'END:VEVENT'); });
    lines.push('END:VCALENDAR');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })); a.download = 'calendario-conformidade.ics'; a.click();
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-2 flex items-start justify-between">
        <div><h1 className="flex items-center gap-2 text-xl font-bold"><CalendarDays className="h-5 w-5 text-blue-600" />Calendário de Conformidade</h1><p className="text-xs text-slate-500">Eventos críticos dos próximos 90 dias — auditorias, prazos, reuniões e vencimentos.</p></div>
        <Button variant="outline" size="sm" disabled={!visible.length} onClick={exportIcs}><Download className="h-3.5 w-3.5" />Exportar .ics</Button>
      </div>
      <div className="mb-8 flex flex-wrap gap-x-4 gap-y-1">
        {KINDS.map(([k, I, c]) => <button key={k} onClick={() => setHidden(h => { const n = new Set(h); n.has(k) ? n.delete(k) : n.add(k); return n; })} className={cx('flex items-center gap-1 text-[11px]', c, hidden.has(k) && 'line-through opacity-40')}><I className="h-3 w-3" />{k}</button>)}
      </div>
      {visible.length === 0 ? (
        <div className="py-10 text-center"><CalendarDays className="mx-auto mb-3 h-10 w-10 text-slate-300" /><div className="font-medium text-slate-600">Nenhum evento nos próximos 90 dias</div><div className="text-xs text-slate-400">Cadastre auditorias, tarefas e prazos para vê-los aqui.</div></div>
      ) : Object.entries(byDate).map(([date, list]) => {
        const dt = new Date(date + 'T12:00');
        return (
          <div key={date} className="mb-4 flex gap-4">
            <div className="w-14 shrink-0 text-center"><div className="text-[10px] uppercase text-slate-400">{dt.toLocaleDateString('pt-BR', { weekday: 'short' })}</div><div className="text-2xl font-bold text-slate-800">{dt.getDate()}</div><div className="text-[10px] uppercase text-slate-400">{dt.toLocaleDateString('pt-BR', { month: 'short' })}</div></div>
            <div className="flex-1 space-y-2">{list.map((e, i) => { const k = KINDS.find(x => x[0] === e.kind)!; const I = k[1]; return (
              <Card key={i} onClick={() => nav(e.to)} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:border-blue-200"><I className={cx('h-4 w-4', k[2])} /><div className="flex-1"><div className="text-sm font-medium">{e.title}</div><div className="text-[11px] text-slate-400">{e.kind} · {e.sub}</div></div></Card>
            ); })}</div>
          </div>
        );
      })}
    </div>
  );
}
