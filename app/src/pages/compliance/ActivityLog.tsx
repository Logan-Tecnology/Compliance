import { useMemo, useState } from 'react';
import { Filter, Download, CalendarDays, User as UserIcon, X } from 'lucide-react';
import { useData, fmtDateTime } from '@/store/complianceStore';
import { Button, Card, cx } from '@/components/compliance/ui';
import { downloadCSV } from './Users';

export default function ActivityLog() {
  const d = useData();
  const [show, setShow] = useState(false);
  const [mod, setMod] = useState(''); const [user, setUser] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const modules = [...new Set(d.log.map(l => l.module))].sort();
  const users = [...new Set(d.log.map(l => l.userEmail))].sort();
  const list = useMemo(() => d.log.filter(l => (!mod || l.module === mod) && (!user || l.userEmail === user) && (!from || l.at.slice(0, 10) >= from) && (!to || l.at.slice(0, 10) <= to) && (!q || l.action.toLowerCase().includes(q.toLowerCase()))), [d.log, mod, user, from, to, q]);
  const per = 15; const pages = Math.max(1, Math.ceil(list.length / per)); const slice = list.slice((page - 1) * per, page * per);
  const active = [mod, user, from, to, q].filter(Boolean).length;
  const modColor = (m: string) => m === 'Usuário' ? 'border-purple-200 text-purple-700' : m === 'Norma' ? 'border-slate-200 text-slate-700' : 'border-slate-200 text-slate-700';
  return (
    <div className="p-6">
      <div className="mb-2 flex items-start justify-between">
        <div><h1 className="text-xl font-bold">Log de Atividades</h1><p className="text-sm text-slate-500">Rastreabilidade completa de todas as ações realizadas no sistema</p></div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => setShow(!show)} className={cx(active > 0 && 'border-blue-300 text-blue-700')}><Filter className="h-4 w-4" />Filtros{active > 0 && ` (${active})`}</Button><Button variant="outline" onClick={() => downloadCSV('log-de-atividades.csv', [['Data/Hora', 'Usuário', 'E-mail', 'Módulo', 'Ação', 'Referência'], ...list.map(l => [fmtDateTime(l.at), l.userName, l.userEmail, l.module, l.action, l.ref])])}><Download className="h-4 w-4" />Exportar CSV</Button></div>
      </div>
      {show && (
        <Card className="mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-5">
          <select className="input" value={mod} onChange={e => { setMod(e.target.value); setPage(1); }}><option value="">Todos os módulos</option>{modules.map(m => <option key={m}>{m}</option>)}</select>
          <select className="input" value={user} onChange={e => { setUser(e.target.value); setPage(1); }}><option value="">Todos os usuários</option>{users.map(u => <option key={u}>{u}</option>)}</select>
          <input type="date" className="input" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} title="De" />
          <input type="date" className="input" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} title="Até" />
          <div className="flex gap-2"><input className="input" placeholder="Buscar ação..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />{active > 0 && <button onClick={() => { setMod(''); setUser(''); setFrom(''); setTo(''); setQ(''); }} className="text-slate-400 hover:text-red-600" title="Limpar filtros"><X className="h-4 w-4" /></button>}</div>
        </Card>
      )}
      <p className="mb-3 mt-4 text-xs text-slate-500">{list.length} registros encontrados</p>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-semibold text-slate-600"><tr><th className="px-4 py-3">Data/Hora</th><th>Usuário</th><th>Módulo</th><th>Ação</th></tr></thead>
          <tbody>
            {slice.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-slate-400">Nenhum registro.</td></tr>}
            {slice.map(l => (
              <tr key={l.id} className="border-b border-slate-50">
                <td className="px-4 py-4 text-xs text-slate-600"><span className="flex items-center gap-1.5"><CalendarDays className="h-3 w-3 text-slate-300" />{fmtDateTime(l.at)}</span></td>
                <td><div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-500"><UserIcon className="h-3 w-3" /></span><div><div className="text-xs font-medium">{l.userName}</div><div className="text-[11px] text-slate-400">{l.userEmail}</div></div></div></td>
                <td><span className={cx('rounded-md border px-2 py-0.5 text-xs font-medium', modColor(l.module))}>{l.module}</span></td>
                <td className="text-xs text-slate-700">{l.action} <span className="text-slate-400">{l.ref}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {pages > 1 && <div className="mt-4 flex items-center justify-center gap-2 text-sm"><Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button><span className="text-slate-500">Página {page} de {pages}</span><Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)}>Próxima</Button></div>}
    </div>
  );
}
