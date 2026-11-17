import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { useActiveClient } from '@/store/ActiveClientContext';
import {
  AdminSidebar,
  ChatBot,
  HelpButton,
  ImpersonationBanner,
  JourneyFooter,
  Notifications,
  SearchTrigger,
  Toasts,
} from './Shell';

export function ComplianceLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const { clients, selectedClient, setSelectedClientId } = useActiveClient();

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <AdminSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <ImpersonationBanner />
        <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={selectedClient?.id || ''}
              onChange={(event) => setSelectedClientId(event.target.value)}
              className="max-w-[220px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              aria-label="Cliente ativo"
            >
              {clients.length === 0 && <option value="">Nenhum cliente vinculado</option>}
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.nome}</option>
              ))}
            </select>
            <SearchTrigger />
          </div>
          <div className="flex items-center gap-1.5">
            <HelpButton path={location.pathname} />
            <Notifications />
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
        <JourneyFooter />
      </div>
      <Toasts />
      <ChatBot />
    </div>
  );
}
