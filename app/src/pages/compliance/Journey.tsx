import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ArrowRight, ChevronDown, ChevronUp, Upload, Sparkles, FolderOpen, AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { useStore, useData, journeyStats, activeNormDefs } from '@/store/complianceStore';
import { Badge, Button, cx } from '@/components/compliance/ui';

export default function Journey() {
  const d = useData();
  const { update, log } = useStore();
  const nav = useNavigate();
  const js = journeyStats(d);
  const [open, setOpen] = useState<number | null>(js.current);
  const [normFilter, setNormFilter] = useState<number | 'all'>('all');
  const norms = activeNormDefs(d);
  const dotColor: Record<string, string> = { '27701': 'bg-orange-500', '9001': 'bg-blue-600', '27001': 'bg-purple-600', '14001': 'bg-green-600' };
  const imported = d.delegations.filter(x => x.note === 'Importado por IA').length;

  return (
    <div>
      <div className="flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4">
        <div>
          <div className="text-[11px] text-slate-400">Início / <span className="text-slate-700">Jornada de Certificação</span></div>
          <h1 className="text-[15px] font-bold">Jornada de Certificação</h1>
          <p className="text-xs text-slate-500">Siga os passos abaixo para preparar sua organização para a certificação ISO.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[[js.concluidos, 'Concluídos', 'border-green-200 bg-green-50 text-green-700'], [js.andamento, 'Em andamento', 'border-blue-200 bg-blue-50 text-blue-700'], [js.pendentes, 'Pendentes', 'border-amber-200 bg-amber-50 text-amber-700'], [js.bloqueados, 'Bloqueados', 'border-slate-200 bg-slate-50 text-slate-600'], [imported, 'Docs importados', 'border-violet-200 bg-violet-50 text-violet-700']].map(([v, l, c]) => (
              <span key={l as string} className={cx('flex items-center gap-2 rounded-lg border px-3 py-2 text-xs', c as string)}><b className="text-base">{v}</b>{l}</span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => setNormFilter('all')} className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold', normFilter === 'all' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600')}>Todas as normas</button>
            {norms.map(n => <button key={n.id} onClick={() => setNormFilter(n.id)} className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold', normFilter === n.id ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600')}><span className={cx('h-2 w-2 rounded-full', dotColor[n.code])} />{n.name}</button>)}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px]"><span className="text-red-500">🚀</span><div><div className="font-bold text-blue-700">{js.certPct}% concluído</div><div className="text-slate-400">Passo {Math.min(6, js.completed + 1)} de 6</div></div></div>
          <div className="flex w-56 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><div className="h-1.5 flex-1 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${js.pct}%` }} /></div><span className="text-xs font-bold text-blue-700">{js.pct}%</span><span className="text-[11px] text-slate-400">concluído</span></div>
        </div>
      </div>

      <div className="max-w-3xl p-5">
        <div className="mb-6 overflow-hidden rounded-xl border-2 border-violet-200 bg-white shadow-sm">
          <div className="flex gap-3 bg-violet-50/60 px-5 py-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-violet-600"><FolderOpen className="h-5 w-5" /></span>
            <div>
              <div className="flex items-center gap-2 font-semibold text-violet-800">📁 Base Documental de Legado <Badge color="purple"><Sparkles className="h-3 w-3" />IA</Badge><span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-white">Comece aqui</span></div>
              <p className="text-sm text-violet-700">Sua organização já possui documentos ISO? Faça upload aqui. A IA analisa cada arquivo, identifica o tipo de documento SGI e os gaps vs. a norma — e cria as delegações automaticamente para revisão.</p>
            </div>
          </div>
          <div className="flex items-center justify-between px-5 py-3 text-xs text-slate-500">
            <div className="space-y-1"><div className="flex gap-4"><span className="flex items-center gap-1"><Upload className="h-3 w-3" />PDF, DOCX, TXT, CSV, ZIP</span><span className="flex items-center gap-1 text-violet-600"><Sparkles className="h-3 w-3" />Análise automática por IA</span></div><div>→ Delegações criadas com status "Importado por IA"</div></div>
            <Button variant="ai" onClick={() => nav('/legacy-import')}><Upload className="h-4 w-4" />Importar Documentos</Button>
          </div>
        </div>

        {d.journey.map((s, i) => {
          const st = js.statuses[i];
          const isOpen = open === s.id;
          const done = s.checklist.filter(c => c.done).length;
          const current = !s.completed && st === 'Em andamento';
          return (
            <div key={s.id} className="flex gap-4">
              <div className="flex flex-col items-center">
                <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm', s.completed ? 'bg-green-500' : current ? 'bg-blue-600' : 'bg-slate-300')}>{s.completed ? <Check className="h-5 w-5" /> : current ? <ArrowRight className="h-5 w-5" /> : s.id}</span>
                {i < d.journey.length - 1 && <span className={cx('my-1 w-0.5 flex-1', s.completed ? 'bg-green-400' : 'bg-slate-200')} />}
              </div>
              <div className={cx('mb-5 flex-1 overflow-hidden rounded-xl border bg-white shadow-sm', s.completed ? 'border-green-200' : current ? 'border-blue-300' : 'border-slate-200')}>
                <button onClick={() => setOpen(isOpen ? null : s.id)} className={cx('flex w-full items-center gap-3 px-4 py-3 text-left', s.completed ? 'bg-green-50/50' : current ? 'bg-blue-50/40' : '')}>
                  <span className="text-lg">{s.icon}</span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">Passo {s.id} — {s.title}<Badge color={s.completed ? 'green' : current ? 'blue' : 'gray'}>{st}</Badge></div>
                    <div className="text-xs text-slate-500">{s.description}</div>
                  </div>
                  <div className="text-center"><div className="text-sm font-bold">{done}/{s.checklist.length}</div><div className="text-[10px] text-slate-400">itens ok</div></div>
                  {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-4 py-4">
                    {s.warning && <div className="mb-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertTriangle className="h-3.5 w-3.5 shrink-0" />{s.warning}</div>}
                    <p className="text-sm text-slate-700">{s.detail}</p>
                    <div className="mb-2 mt-4 text-[11px] font-bold uppercase text-slate-400">Checklist deste passo</div>
                    <div className="space-y-2">
                      {s.checklist.map((c, ci) => (
                        <button key={c.label} onClick={() => { update(x => { const st2 = x.journey[i]; st2.checklist[ci].done = !st2.checklist[ci].done; st2.completed = st2.checklist.every(cc => cc.done); }); log('Jornada', `Checklist do passo ${s.id} atualizado`); }}
                          className={cx('flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm', c.done ? 'border-green-200 bg-green-50/60 text-green-700 line-through' : 'border-slate-200 text-slate-700 hover:bg-slate-50')}>
                          {c.done ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Circle className="h-4 w-4 text-slate-300" />}{c.label}
                        </button>
                      ))}
                    </div>
                    {s.id === 6 && (
                      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs">
                        <div className="font-semibold text-amber-800">↳ 6.1 — Validação do Plano de Auditoria</div>
                        <p className="mt-1 text-amber-700">Upload do plano de auditoria, cruzamento com itens da plataforma e geração do relatório de gaps para certificação.</p>
                        <div className="mt-2 rounded border border-amber-300 bg-amber-100/60 px-2 py-1.5 font-medium text-amber-800">⚠ Em desenvolvimento — será implementado na revisão do módulo de Auditoria.</div>
                      </div>
                    )}
                    <div className="mt-4 flex items-center justify-between">
                      <Button variant={current ? 'primary' : 'outline'} size="sm" onClick={() => nav(s.route)}>Ir para {s.short} →</Button>
                      <span className="font-mono text-[11px] text-slate-400">{s.route}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
