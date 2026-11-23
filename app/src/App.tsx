import { Component, lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/store/AuthContext';
import { ActiveClientProvider } from '@/store/ActiveClientContext';
import { StoreProvider } from '@/store/complianceStore';
import { ComplianceLayout } from '@/components/compliance/ComplianceLayout';
import { Login } from '@/pages/Login';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ResetPassword } from '@/pages/ResetPassword';
import { Admin } from '@/pages/Admin';

const Dashboard = lazy(() => import('@/pages/compliance/Dashboard'));
const DepartmentalPanel = lazy(() => import('@/pages/compliance/DepartmentalPanel'));
const Norms = lazy(() => import('@/pages/compliance/Norms'));
const NormHub = lazy(() => import('@/pages/compliance/NormHub'));
const Journey = lazy(() => import('@/pages/compliance/Journey'));
const Departments = lazy(() => import('@/pages/compliance/Departments'));
const Users = lazy(() => import('@/pages/compliance/Users'));
const DocConfig = lazy(() => import('@/pages/compliance/DocConfig'));
const ApprovalFlows = lazy(() => import('@/pages/compliance/ApprovalFlows'));
const Delegations = lazy(() => import('@/pages/compliance/Delegations'));
const Audits = lazy(() => import('@/pages/compliance/Audits').then((m) => ({ default: m.Audits })));
const AuditDetail = lazy(() => import('@/pages/compliance/Audits').then((m) => ({ default: m.AuditDetail })));
const Documents = lazy(() => import('@/pages/compliance/Documents'));
const DocumentEditor = lazy(() => import('@/pages/compliance/DocumentEditor'));
const Calendar = lazy(() => import('@/pages/compliance/Calendar'));
const Trainings = lazy(() => import('@/pages/compliance/Trainings'));
const TrainingReport = lazy(() => import('@/pages/compliance/TrainingReport'));
const Pendencias = lazy(() => import('@/pages/compliance/Pendencias'));
const Complaints = lazy(() => import('@/pages/compliance/Complaints'));
const Quality = lazy(() => import('@/pages/compliance/Quality'));
const Support = lazy(() => import('@/pages/compliance/Support'));
const Help = lazy(() => import('@/pages/compliance/Help'));
const Settings = lazy(() => import('@/pages/compliance/Settings'));
const EmailTemplates = lazy(() => import('@/pages/compliance/EmailTemplates'));
const SmtpSettings = lazy(() => import('@/pages/compliance/SmtpSettings'));
const Suppliers = lazy(() => import('@/pages/compliance/Suppliers'));
const InterestedParties = lazy(() => import('@/pages/compliance/InterestedParties'));
const ActionPlans = lazy(() => import('@/pages/compliance/ActionPlans'));
const ActivityLog = lazy(() => import('@/pages/compliance/ActivityLog'));
const LegacyImport = lazy(() => import('@/pages/compliance/LegacyImport'));
const MyPanel = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MyPanel })));
const MyTasks = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MyTasks })));
const MyDocuments = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MyDocuments })));
const MyTrainings = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MyTrainings })));
const TakeTraining = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.TakeTraining })));
const MySupport = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MySupport })));
const MyNorm = lazy(() => import('@/pages/compliance/Collaborator').then((m) => ({ default: m.MyNorm })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15000 },
  },
});

function PageLoading() {
  return <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">Carregando…</div>;
}

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function RequireRole({ roles, fallback = '/' }: { roles: string[]; fallback?: string }) {
  const { isRole } = useAuth();
  if (!isRole(...roles)) return <Navigate to={fallback} replace />;
  return <Outlet />;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl p-8 text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-600">Erro 404</p>
      <h1 className="mt-2 text-2xl font-black text-slate-900">Página não encontrada</h1>
      <a href="/" className="mt-5 inline-flex rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800">Voltar ao painel</a>
    </div>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('[AppErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
            <p className="text-xs font-bold uppercase tracking-widest text-rose-600">Erro inesperado</p>
            <h1 className="mt-2 text-xl font-black text-slate-900">Algo deu errado nesta tela</h1>
            <p className="mt-2 text-sm text-slate-500">Seus dados salvos no servidor estão protegidos. Recarregue a página para continuar.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800"
            >
              Recarregar aplicação
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route element={<Protected />}>
                <Route
                  path="/"
                  element={
                    <ActiveClientProvider>
                      <StoreProvider>
                        <ComplianceLayout />
                      </StoreProvider>
                    </ActiveClientProvider>
                  }
                >
                  <Route index element={<Dashboard />} />
                  <Route path="departmental-panel" element={<DepartmentalPanel />} />
                  <Route path="norms" element={<Norms />} />
                  <Route path="norms/:id" element={<NormHub />} />
                  <Route path="certification-journey" element={<Journey />} />
                  <Route path="delegations" element={<Delegations />} />
                  <Route path="audits" element={<Audits />} />
                  <Route path="audits/:id" element={<AuditDetail />} />
                  <Route path="documents" element={<Documents />} />
                  <Route path="documents/:id" element={<DocumentEditor />} />
                  <Route path="calendar" element={<Calendar />} />
                  <Route path="trainings" element={<Trainings />} />
                  <Route path="trainings/:id/report" element={<TrainingReport />} />
                  <Route path="pendencias" element={<Pendencias />} />
                  <Route path="complaints" element={<Complaints />} />
                  <Route path="qualidade" element={<Quality />} />
                  <Route path="support" element={<Support />} />
                  <Route path="help" element={<Help />} />
                  <Route path="suppliers" element={<Suppliers />} />
                  <Route path="interested-parties" element={<InterestedParties />} />
                  <Route path="action-plans" element={<ActionPlans />} />

                  <Route element={<RequireRole roles={['ADMIN', 'GESTOR', 'AUDITOR']} fallback="/user/painel" />}>
                    <Route path="activity-log" element={<ActivityLog />} />
                  </Route>

                  <Route element={<RequireRole roles={['ADMIN', 'GESTOR']} fallback="/user/painel" />}>
                    <Route path="departments" element={<Departments />} />
                    <Route path="users" element={<Users />} />
                    <Route path="doc-config" element={<DocConfig />} />
                    <Route path="approval-flows" element={<ApprovalFlows />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="email-templates" element={<EmailTemplates />} />
                    <Route path="smtp-settings" element={<SmtpSettings />} />
                    <Route path="legacy-import" element={<LegacyImport />} />
                  </Route>

                  <Route element={<RequireRole roles={['ADMIN']} fallback="/" />}>
                    <Route path="admin" element={<Admin />} />
                  </Route>

                  <Route path="user/painel" element={<MyPanel />} />
                  <Route path="user/tasks" element={<MyTasks />} />
                  <Route path="user/documents" element={<MyDocuments />} />
                  <Route path="user/trainings" element={<MyTrainings />} />
                  <Route path="user/trainings/:id" element={<TakeTraining />} />
                  <Route path="user/support" element={<MySupport />} />
                  <Route path="user/norms/:id" element={<MyNorm />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
    </AppErrorBoundary>
  );
}
