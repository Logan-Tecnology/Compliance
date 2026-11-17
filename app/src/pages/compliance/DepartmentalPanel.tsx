import { Sparkles, BarChart3, AlertTriangle, CheckCircle2, TrendingUp, Building2, Users, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useData, userById } from '@/store/complianceStore';
import { Card, cx } from '@/components/compliance/ui';

export default function DepartmentalPanel() {
  const d = useData();
  const nav = useNavigate();
  const withResp = d.departments.filter(x => x.responsibleId).length;
  return (
    <div className="max-w-6xl p-8">
      <div className="flex items-center gap-3"><h1 className="text-2xl font-bold">Painel Departamental</h1><span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Em desenvolvimento</span></div>
      <p className="mt-1 text-sm text-slate-600">Acompanhe os processos, KPIs, riscos e conformidade de cada departamento.</p>

      <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50/60 p-5">
        <div className="flex gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <div className="font-semibold text-blue-800">Funcionalidade em construção</div>
            <p className="mt-1 text-sm text-blue-700">O <b>Painel Departamental</b> permitirá que gestores acompanhem, em tempo real, os processos mapeados por cada responsável de departamento — KPIs, riscos, oportunidades, planos de ação e evidências — tudo integrado ao ciclo PDCA e às cláusulas da ISO.</p>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[[BarChart3, 'KPIs por departamento', 'text-blue-600'], [AlertTriangle, 'Riscos críticos', 'text-amber-500'], [CheckCircle2, 'Planos de ação', 'text-green-600'], [TrendingUp, 'Score de conformidade', 'text-violet-600']].map(([I, l, c]) => {
                const Ic = I as typeof BarChart3;
                return <div key={l as string} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><Ic className={cx('h-4 w-4', c as string)} />{l as string}</div>;
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5"><div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-600"><Building2 className="h-4 w-4" />Departamentos</div><div className="mt-2 text-3xl font-bold">{d.departments.length}</div><div className="text-xs text-slate-400">cadastrados</div></Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-600"><Users className="h-4 w-4 text-green-600" />Com responsável</div><div className="mt-2 text-3xl font-bold text-green-600">{withResp}</div><div className="text-xs text-slate-400">responsável definido</div></Card>
        <Card className="border-amber-300 p-5"><div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-600"><Clock className="h-4 w-4 text-amber-500" />Sem responsável</div><div className="mt-2 text-3xl font-bold text-amber-600">{d.departments.length - withResp}</div><div className="text-xs text-slate-400">aguardando atribuição</div></Card>
      </div>

      <div className="mb-3 mt-8 flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-slate-500" />Departamentos</div>
      {d.departments.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-400">Nenhum departamento cadastrado. <button onClick={() => nav('/departments')} className="font-semibold text-blue-700 hover:underline">Cadastrar departamentos</button></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {d.departments.map(dep => {
            const u = userById(d, dep.responsibleId);
            return (
              <Card key={dep.id} className="p-5">
                <div className="flex items-start justify-between"><div className="font-semibold">{dep.name}</div><span className={cx('h-2.5 w-2.5 rounded-full', u ? 'bg-green-500' : 'bg-amber-400')} /></div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{dep.description}</p>
                {u ? <div className="mt-4 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">{u.name[0].toUpperCase()}</span><div><div className="text-sm font-medium">{u.name}</div><div className="text-[11px] text-slate-400">{u.email}</div></div></div>
                  : <div className="mt-4 text-xs text-amber-600">Sem responsável definido</div>}
                <div className="mt-4 flex justify-between border-t border-slate-100 pt-3 text-[10px] text-slate-400"><span>KPIs · Riscos · Ações</span><i>em breve</i></div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
