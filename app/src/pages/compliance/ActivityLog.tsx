import { useEffect, useMemo, useState } from 'react';
import { Filter, Download, CalendarDays, User as UserIcon, X, ShieldCheck, History } from 'lucide-react';
import { useData, fmtDateTime } from '@/store/complianceStore';
import { useActiveClient } from '@/store/ActiveClientContext';
import { complianceService, type AuditLogPage } from '@/services/complianceService';
import { Badge, Button, Card, cx } from '@/components/compliance/ui';
import { downloadCSV } from './Users';

export default function ActivityLog() {
  const d = useData();
  const { selectedClientId } = useActiveClient();
  const [tab, setTab] = useState<'server' | 'operational'>('server');

  // Estado da trilha imutável (PostgreSQL audit_logs)
  const [show, setShow] = useState(false);
  const [mod, setMod] = useState('');
  const [user, setUser] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [auditData, setAuditData] = useState<AuditLogPage | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (tab !== 'server' || !selectedClientId) return;
    setLoadingAudit(true);
    complianceService.listAuditLogs(selectedClientId, {
      module: mod || undefined,
      user_email: user || undefined,
      from: from || undefined,
      to: to || undefined,
      q: q || undefined,
      page,
      page_size: 20,
    })
      .then((res) => {
        if (!cancelled) setAuditData(res);
      })
      .catch(() => {
        if (!cancelled) setAuditData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });
    return () => { cancelled = true; };
  }, [tab, selectedClientId, mod, user, from, to, q, page]);

  // Estado dos registros operacionais no SGI
  const opModules = [...new Set(d.log.map(l => l.module))].sort();
  const opUsers = [...new Set(d.log.map(l => l.userEmail))].sort();
  const opList = useMemo(
    () => d.log.filter(l => (!mod || l.module === mod) && (!user || l.userEmail === user) && (!from || l.at.slice(0, 10) >= from) && (!to || l.at.slice(0, 10) <= to) && (!q || l.action.toLowerCase().includes(q.toLowerCase()))),
    [d.log, mod, user, from, to, q]
  );
  const per = 15;
  const opPages = Math.max(1, Math.ceil(opList.length / per));
  const opSlice = opList.slice((page - 1) * per, page * per);

  const active = [mod, user, from, to, q].filter(Boolean).length;
  const resetFilters = () => { setMod(''); setUser(''); setFrom(''); setTo(''); setQ(''); setPage(1); };

  const modules = tab === 'server' ? (auditData?.facets.modules || []) : opModules;
  const users = tab === 'server' ? (auditData?.facets.users || []) : opUsers;

  const exportCsv = () => {
    if (tab === 'server') {
      const rows = (auditData?.items || []).map((item) => [
        fmtDateTime(item.created_at),
        item.user_name || '—',
        item.user_email || '—',
        item.user_role || '—',
        item.module,
        item.action,
        item.status,
        item.ip_address || '—',
        item.resource_id || '—',
      ]);
      downloadCSV('trilha-auditoria-imutavel.csv', [['Data/Hora', 'Usuário', 'E-mail', 'Papel', 'Módulo', 'Ação', 'Status', 'IP', 'Recurso'], ...rows]);
    } else {
      downloadCSV('log-operacional-sgi.csv', [['Data/Hora', 'Usuário', 'E-mail', 'Módulo', 'Ação', 'Referência'], ...opList.map(l => [fmtDateTime(l.at), l.userName, l.userEmail, l.module, l.action, l.ref])]);
    }
  };

  return (
    <div className="p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Log de Atividades & Trilha de Auditoria
          </h1>
          <p className="text-sm text-slate-500">
            Rastreabilidade imutável (append-only no PostgreSQL) de acessos, aprovações, alterações e eventos críticos do SGI.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShow(!show)} className={cx(active > 0 && 'border-blue-300 text-blue-700')}>
            <Filter className="h-4 w-4" />Filtros{active > 0 && ` (${active})`}
          </Button>
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" />Exportar CSV
          </Button>
        </div>
      </div>

      <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-1">
        <button
          onClick={() => { setTab('server'); resetFilters(); }}
          className={cx('flex items-center gap-2 rounded-md px-3 py-1.5 text-sm', tab === 'server' ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-500')}
        >
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Trilha Imutável (Servidor)
        </button>
        <button
          onClick={() => { setTab('operational'); resetFilters(); }}
          className={cx('flex items-center gap-2 rounded-md px-3 py-1.5 text-sm', tab === 'operational' ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-500')}
        >
          <History className="h-4 w-4" />
          Eventos Operacionais ({d.log.length})
        </button>
      </div>

      {show && (
        <Card className="mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-5">
          <select className="input" value={mod} onChange={e => { setMod(e.target.value); setPage(1); }}>
            <option value="">Todos os módulos</option>
            {modules.map(m => <option key={m}>{m}</option>)}
          </select>
          <select className="input" value={user} onChange={e => { setUser(e.target.value); setPage(1); }}>
            <option value="">Todos os usuários</option>
            {users.map(u => <option key={u}>{u}</option>)}
          </select>
          <input type="date" className="input" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} title="De" />
          <input type="date" className="input" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} title="Até" />
          <div className="flex gap-2">
            <input className="input" placeholder="Buscar ação..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
            {active > 0 && <button onClick={resetFilters} className="text-slate-400 hover:text-red-600" title="Limpar filtros"><X className="h-4 w-4" /></button>}
          </div>
        </Card>
      )}

      {tab === 'server' ? (
        <>
          <p className="mb-3 text-xs text-slate-500">
            {loadingAudit ? 'Carregando trilha de auditoria…' : `${auditData?.total ?? 0} registro(s) imutável(is) encontrado(s)`}
          </p>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Data/Hora</th>
                  <th>Usuário</th>
                  <th>Módulo</th>
                  <th>Ação / Detalhes</th>
                  <th>Status</th>
                  <th className="px-4">Origem (IP)</th>
                </tr>
              </thead>
              <tbody>
                {!loadingAudit && (auditData?.items || []).length === 0 && (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">Nenhum evento registrado na trilha imutável ainda.</td></tr>
                )}
                {(auditData?.items || []).map((item) => (
                  <tr key={item.id} className="border-b border-slate-50">
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      <span className="flex items-center gap-1.5"><CalendarDays className="h-3 w-3 text-slate-300" />{fmtDateTime(item.created_at)}</span>
                    </td>
                    <td className="py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-500"><UserIcon className="h-3 w-3" /></span>
                        <div>
                          <div className="text-xs font-medium">{item.user_name || 'Sistema'} {item.user_role && <span className="text-[10px] text-slate-400">({item.user_role})</span>}</div>
                          <div className="text-[11px] text-slate-400">{item.user_email || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td><Badge color="gray">{item.module}</Badge></td>
                    <td className="text-xs text-slate-700">
                      <span className="font-mono font-semibold">{item.action}</span>
                      {item.resource_id && <span className="ml-1.5 text-slate-400">[{item.resource_id}]</span>}
                    </td>
                    <td>
                      <Badge color={item.status === 'success' ? 'green' : 'red'}>{item.status}</Badge>
                    </td>
                    <td className="px-4 font-mono text-[11px] text-slate-500">{item.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {(auditData?.totalPages ?? 1) > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</Button>
              <span className="text-slate-500">Página {page} de {auditData?.totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= (auditData?.totalPages ?? 1)} onClick={() => setPage(p => p + 1)}>Próxima</Button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mb-3 text-xs text-slate-500">{opList.length} registros encontrados</p>
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-semibold text-slate-600">
                <tr><th className="px-4 py-3">Data/Hora</th><th>Usuário</th><th>Módulo</th><th>Ação</th></tr>
              </thead>
              <tbody>
                {opSlice.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-slate-400">Nenhum registro.</td></tr>}
                {opSlice.map(l => (
                  <tr key={l.id} className="border-b border-slate-50">
                    <td className="px-4 py-4 text-xs text-slate-600"><span className="flex items-center gap-1.5"><CalendarDays className="h-3 w-3 text-slate-300" />{fmtDateTime(l.at)}</span></td>
                    <td><div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-500"><UserIcon className="h-3 w-3" /></span><div><div className="text-xs font-medium">{l.userName}</div><div className="text-[11px] text-slate-400">{l.userEmail}</div></div></div></td>
                    <td><Badge color="gray">{l.module}</Badge></td>
                    <td className="text-xs text-slate-700">{l.action} <span className="text-slate-400">{l.ref}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {opPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
              <span className="text-slate-500">Página {page} de {opPages}</span>
              <Button variant="outline" size="sm" disabled={page === opPages} onClick={() => setPage(page + 1)}>Próxima</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
