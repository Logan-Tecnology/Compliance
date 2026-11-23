import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { Building2, KeyRound, Loader2, Save, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { useActiveClient } from '@/store/ActiveClientContext';
import { useStore } from '@/store/complianceStore';
import { adminService } from '@/services/adminService';
import { aiService } from '@/services/aiService';
import { authService } from '@/services/authService';
import { Button, Card, Field } from '@/components/compliance/ui';

export function Admin() {
  const { user, isRole } = useAuth();
  const { clients, selectedClient, setSelectedClientId } = useActiveClient();
  const { reload } = useStore();
  const queryClient = useQueryClient();

  const [clientForm, setClientForm] = useState({ nome: '', cnpj: '' });
  const [userForm, setUserForm] = useState({ full_name: '', email: '', password: '', role: 'USER' });
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [aiForm, setAiForm] = useState({ provider: 'openai', model: '', endpoint: '', apiKey: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isAdminUser = isRole('ADMIN');

  const usersQuery = useQuery({
    queryKey: ['admin-users', selectedClient?.id],
    queryFn: () => adminService.listUsers(selectedClient?.id),
    enabled: isAdminUser && Boolean(selectedClient?.id),
  });

  const aiConfigQuery = useQuery({
    queryKey: ['compliance-ai-config'],
    queryFn: async () => {
      const config = await aiService.getConfig();
      setAiForm((current) => ({
        provider: config.provider || current.provider,
        model: config.model || '',
        endpoint: config.endpoint || '',
        apiKey: '',
      }));
      return config;
    },
    enabled: isAdminUser,
  });

  const createClient = useMutation({
    mutationFn: () => adminService.createClient(clientForm),
    onSuccess: async (client) => {
      setClientForm({ nome: '', cnpj: '' });
      setMessage('Cliente criado e vinculado ao seu usuário.');
      await queryClient.invalidateQueries({ queryKey: ['compliance-clients'] });
      setSelectedClientId(client.id);
      await reload();
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao criar cliente.'),
  });

  const createUser = useMutation({
    mutationFn: () => adminService.createUser({ ...userForm, client_id: selectedClient?.id }),
    onSuccess: async () => {
      setUserForm({ full_name: '', email: '', password: '', role: 'USER' });
      setMessage('Usuário criado e vinculado ao cliente selecionado.');
      await queryClient.invalidateQueries({ queryKey: ['admin-users', selectedClient?.id] });
      await reload();
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao criar usuário.'),
  });

  const saveAi = useMutation({
    mutationFn: () => aiService.saveConfig({
      provider: aiForm.provider,
      model: aiForm.model,
      endpoint: aiForm.endpoint || undefined,
      apiKey: aiForm.apiKey || undefined,
    }),
    onSuccess: () => {
      setMessage('Configuração de IA salva.');
      setAiForm((current) => ({ ...current, apiKey: '' }));
      queryClient.invalidateQueries({ queryKey: ['compliance-ai-config'] });
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao salvar IA.'),
  });

  const testAi = useMutation({
    mutationFn: () => aiService.testConnection({ provider: aiForm.provider, model: aiForm.model, endpoint: aiForm.endpoint || undefined, apiKey: aiForm.apiKey || undefined }),
    onSuccess: () => setMessage('Conexão com o provedor de IA testada com sucesso.'),
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao testar IA.'),
  });

  const changePassword = useMutation({
    mutationFn: () => authService.changePassword(passwordForm.current, passwordForm.next, passwordForm.confirm),
    onSuccess: () => {
      setPasswordForm({ current: '', next: '', confirm: '' });
      setMessage('Senha alterada com sucesso.');
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao alterar senha.'),
  });

  const toggleUserActive = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      adminService.updateUser(userId, { is_active: isActive }),
    onSuccess: async (_res, vars) => {
      setError('');
      setMessage(vars.isActive ? 'Usuário reativado com sucesso.' : 'Usuário desativado e sessões encerradas.');
      await queryClient.invalidateQueries({ queryKey: ['admin-users', selectedClient?.id] });
      await reload();
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao alterar status do usuário.'),
  });

  const revokeSessions = useMutation({
    mutationFn: (userId: string) => adminService.revokeUserSessions(userId),
    onSuccess: (res) => {
      setError('');
      setMessage(`Sessões revogadas (${res.revokedSessions} encerrada(s)).`);
    },
    onError: (err: unknown) => setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha ao revogar sessões.'),
  });

  if (!isRole('ADMIN')) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-black text-slate-900">Administração do Compliance</h1>
        <p className="mt-1 text-xs text-slate-500">Clientes, usuários de acesso e configuração própria de IA.</p>
      </div>

      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{message}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Building2 className="h-4 w-4 text-blue-600" /> Empresa / Cliente</h2>
          <p className="mt-1 text-xs text-slate-500">Crie a empresa que terá o SGI. Ela será vinculada ao seu usuário administrador.</p>
          <div className="mt-4 space-y-3">
            <Field label="Nome da empresa">
              <input className="input w-full" value={clientForm.nome} onChange={(e) => setClientForm({ ...clientForm, nome: e.target.value })} placeholder="Razão social" />
            </Field>
            <Field label="CNPJ">
              <input className="input w-full" value={clientForm.cnpj} onChange={(e) => setClientForm({ ...clientForm, cnpj: e.target.value })} placeholder="00.000.000/0000-00" />
            </Field>
            <Button onClick={() => createClient.mutate()} loading={createClient.isPending}><Save className="h-4 w-4" /> Criar cliente</Button>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Clientes existentes</p>
            <div className="mt-2 space-y-1">
              {clients.map((client) => (
                <button key={client.id} type="button" onClick={() => setSelectedClientId(client.id)} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${selectedClient?.id === client.id ? 'border-blue-300 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <span className="font-semibold">{client.nome}</span>
                  <span className="text-[10px] text-slate-400">{client.cnpj || 'sem CNPJ'}</span>
                </button>
              ))}
              {clients.length === 0 && <p className="text-xs text-slate-400">Nenhum cliente criado ainda.</p>}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><UserPlus className="h-4 w-4 text-blue-600" /> Usuário de acesso</h2>
          <p className="mt-1 text-xs text-slate-500">Crie o login de um colaborador e vincule ao cliente selecionado.</p>
          <div className="mt-4 space-y-3">
            <Field label="Nome completo"><input className="input w-full" value={userForm.full_name} onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })} /></Field>
            <Field label="E-mail"><input className="input w-full" type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></Field>
            <Field label="Senha inicial"><input className="input w-full" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} placeholder="Mín. 8 chars, maiúscula, número e especial" /></Field>
            <Field label="Papel">
              <select className="input w-full" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                <option value="USER">Usuário</option>
                <option value="GESTOR">Gestor</option>
                <option value="AUDITOR">Auditor</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </Field>
            <Button onClick={() => createUser.mutate()} loading={createUser.isPending} disabled={!selectedClient}><UserPlus className="h-4 w-4" /> Criar usuário</Button>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Usuários do cliente</p>
            {usersQuery.isLoading ? <p className="mt-2 text-xs text-slate-400">Carregando…</p> : (
              <div className="mt-2 space-y-1">
                {(usersQuery.data || []).map((accessUser) => (
                  <div key={accessUser.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-700">
                        {accessUser.full_name}
                        {accessUser.is_active === false && <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">Inativo</span>}
                      </span>
                      <span className="block truncate text-[10px] text-slate-400">{accessUser.email}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{accessUser.role}</span>
                      <button
                        type="button"
                        onClick={() => revokeSessions.mutate(accessUser.id)}
                        className="rounded border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
                        title="Encerrar todas as sessões ativas"
                      >
                        Deslogar
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserActive.mutate({ userId: accessUser.id, isActive: accessUser.is_active === false })}
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${accessUser.is_active === false ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' : 'border-rose-200 text-rose-700 hover:bg-rose-50'}`}
                      >
                        {accessUser.is_active === false ? 'Reativar' : 'Desativar'}
                      </button>
                    </div>
                  </div>
                ))}
                {(usersQuery.data || []).length === 0 && <p className="text-xs text-slate-400">Nenhum usuário vinculado.</p>}
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Sparkles className="h-4 w-4 text-purple-600" /> Inteligência Artificial</h2>
          <p className="mt-1 text-xs text-slate-500">Configuração de IA exclusiva do Compliance. A chave fica criptografada no banco.</p>
          <div className="mt-4 space-y-3">
            <Field label="Provedor">
              <select className="input w-full" value={aiForm.provider} onChange={(e) => setAiForm({ ...aiForm, provider: e.target.value })}>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="google">Google Gemini</option>
                <option value="deepseek">DeepSeek</option>
                <option value="groq">Groq</option>
                <option value="custom">Outro / compatível OpenAI</option>
              </select>
            </Field>
            <Field label="Modelo"><input className="input w-full" value={aiForm.model} onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })} placeholder="gpt-4o-mini" /></Field>
            <Field label="Endpoint (opcional)"><input className="input w-full" value={aiForm.endpoint} onChange={(e) => setAiForm({ ...aiForm, endpoint: e.target.value })} placeholder="https://..." /></Field>
            <Field label={`Chave de API${aiConfigQuery.data?.hasApiKey ? ' (já configurada — preencha para trocar)' : ''}`}>
              <input className="input w-full" type="password" value={aiForm.apiKey} onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })} placeholder={aiConfigQuery.data?.hasApiKey ? '••••••••' : 'Cole a nova chave'} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => saveAi.mutate()} loading={saveAi.isPending}><Save className="h-4 w-4" /> Salvar IA</Button>
              <Button variant="outline" onClick={() => testAi.mutate()} loading={testAi.isPending}>Testar conexão</Button>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><KeyRound className="h-4 w-4 text-slate-600" /> Segurança</h2>
          <p className="mt-1 text-xs text-slate-500">Altere a senha do seu usuário ({user?.email}).</p>
          <div className="mt-4 space-y-3">
            <Field label="Senha atual"><input className="input w-full" type="password" value={passwordForm.current} onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })} /></Field>
            <Field label="Nova senha"><input className="input w-full" type="password" value={passwordForm.next} onChange={(e) => setPasswordForm({ ...passwordForm, next: e.target.value })} /></Field>
            <Field label="Confirmar nova senha"><input className="input w-full" type="password" value={passwordForm.confirm} onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })} /></Field>
            <Button onClick={() => changePassword.mutate()} loading={changePassword.isPending}>Alterar senha</Button>
          </div>
        </Card>
      </div>

      {(createClient.isPending || createUser.isPending || saveAi.isPending || testAi.isPending || changePassword.isPending) && (
        <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Processando…</p>
      )}
    </div>
  );
}
