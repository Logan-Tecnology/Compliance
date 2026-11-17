import { useNavigate } from 'react-router-dom';
import { Clock, LogIn, Building2 } from 'lucide-react';
import { useStore, brl, overallConformity, fmtDate } from '@/store/complianceStore';
import { Badge, Card } from '@/components/compliance/ui';

export default function Partner() {
  const { state, setState } = useStore();
  const nav = useNavigate();
  const tenants = state.tenants;
  const active = tenants.filter(t => t.status === 'Ativo').length;
  const revenue = tenants.reduce((a, t) => a + t.price, 0);

  const access = (id: string) => {
    const now = new Date().toISOString();
    setState(s => {
      const d = structuredClone(s.data[id]);
      const acc = s.accounts.find(a => a.id === s.session.accountId);
      d.log.unshift({ id: `l-${Date.now()}`, at: now, userName: acc?.name ?? '', userEmail: acc?.email ?? '', module: 'Parceiro', action: 'Impersonação iniciada', ref: '' });
      return { ...s, tenants: s.tenants.map(t => (t.id === id ? { ...t, lastAccess: now } : t)), data: { ...s.data, [id]: d }, session: { ...s.session, tenantId: id, impersonating: true } };
    });
    nav('/');
  };

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold">Meus Clientes</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">{tenants.length} empresas vinculadas à sua conta</p>
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="py-6 text-center"><div className="text-2xl font-bold">{tenants.length}</div><div className="mt-1 text-xs text-slate-500">Total de clientes</div></Card>
        <Card className="py-6 text-center"><div className="text-2xl font-bold text-green-700">{active}</div><div className="mt-1 text-xs text-slate-500">Ativos</div></Card>
        <Card className="py-6 text-center"><div className="text-2xl font-bold text-blue-700">{brl(revenue)}</div><div className="mt-1 text-xs text-slate-500">Faturamento mensal estimado</div></Card>
      </div>
      <div className="space-y-3">
        {tenants.map(t => {
          const conf = overallConformity(state.data[t.id]);
          return (
            <Card key={t.id} className="flex items-center gap-4 px-4 py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Building2 className="h-5 w-5" /></div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-slate-900">{t.name}</span>
                  <Badge color={t.status === 'Trial' ? 'orange' : t.status === 'Ativo' ? 'green' : 'red'}>{t.status === 'Trial' && <Clock className="h-3 w-3" />}{t.status}</Badge>
                  <Badge color="white">{t.plan}</Badge>
                  <Badge color={conf >= 70 ? 'green' : conf >= 30 ? 'amber' : 'red'}>{conf}% conforme</Badge>
                </div>
                <div className="mt-1 flex items-center gap-4 text-xs text-slate-400">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{t.lastAccess ? `Último acesso em ${fmtDate(t.lastAccess)}` : 'Nunca acessado'}</span>
                  <span>{brl(t.price)}/mês</span>
                </div>
              </div>
              <button onClick={() => access(t.id)} className="flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><LogIn className="h-4 w-4" />Acessar</button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
