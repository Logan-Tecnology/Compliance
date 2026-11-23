import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Upload, UserPlus, Users as UsersIcon, Mail, Clock, Pencil, Copy, X, LogIn, Send, Building2, UserX, UserCheck, Building } from 'lucide-react';
import { useStore, useData, fmtDate, fmtLong, todayISO, addDays } from '@/store/complianceStore';
import { useAuth } from '@/store/AuthContext';
import { Badge, Button, Card, Confirm, cx, Field, Modal, PageHeader } from '@/components/compliance/ui';
import type { Role, User } from '@/types/compliance';
import { useActiveClient } from '@/store/ActiveClientContext';
import { complianceService } from '@/services/complianceService';

const ROLES: Role[] = ['Administrador', 'Gestor', 'Usuário', 'Auditor'];
const roleColor = (r: Role) => (r === 'Administrador' ? 'blue' : r === 'Gestor' ? 'green' : r === 'Auditor' ? 'red' : 'gray') as 'blue' | 'green' | 'red' | 'gray';

function downloadCSV(name: string, rows: string[][]) {
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
}
export { downloadCSV };

export default function Users() {
  const d = useData();
  const { update, log, toast, setState, state, reload } = useStore();
  const { isRole } = useAuth();
  const nav = useNavigate();
  const { selectedClient } = useActiveClient();
  const canInvite = isRole('ADMIN', 'GESTOR');
  const invitableRoles: Role[] = isRole('ADMIN') ? ROLES : ['Gestor', 'Usuário', 'Auditor'];
  const noClient = !selectedClient;
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'all' | 'users' | 'invites'>('all');
  const [invite, setInvite] = useState<{ email: string; role: Role; deptIds: string[] } | null>(null);
  const [edit, setEdit] = useState<User | null>(null);
  const [depts, setDepts] = useState<User | null>(null);
  const [toggle, setToggle] = useState<User | null>(null);
  const [cancel, setCancel] = useState<User | null>(null);
  const [impersonate, setImpersonate] = useState<User | null>(null);
  const [inviting, setInviting] = useState(false);

  const members = d.users.filter(u => u.status !== 'convite');
  const invites = d.users.filter(u => u.status === 'convite');
  const list = [...d.users].filter(u => tab === 'all' || (tab === 'users' ? u.status !== 'convite' : u.status === 'convite')).sort((a, b) => (a.email.split('@')[0]).localeCompare(b.email.split('@')[0]));
  const expired = (u: User) => !!u.inviteExpires && u.inviteExpires < todayISO();

  const sendInvite = async () => {
    if (!invite || inviting) return;
    const email = invite.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast('Informe um e-mail inválido', 'error'); return; }
    if (d.users.some(u => u.email.toLowerCase() === email)) { toast('Já existe um usuário ou convite com este e-mail', 'error'); return; }
    if (!selectedClient?.id) { toast('Crie ou selecione uma empresa antes de convidar usuários', 'error'); return; }
    setInviting(true);
    try {
      await complianceService.sendInvite(selectedClient.id, { email, full_name: email.split('@')[0], role: invite.role, deptIds: invite.deptIds });
      await reload();
      log('Usuário', `Convite enviado para ${email}`);
      toast(`Convite enviado para ${email}`);
      setInvite(null);
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao enviar o convite por e-mail';
      toast(message, 'error');
    } finally {
      setInviting(false);
    }
  };

  const importCSV = async (f: File) => {
    if (!selectedClient?.id || !canInvite) {
      toast('Apenas administradores e gestores podem importar convites.', 'error');
      return;
    }
    const text = await f.text();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const seen = new Set(d.users.map(u => u.email.toLowerCase()));
    const toInvite: { email: string; role: Role }[] = [];
    for (const line of lines) {
      const [emailRaw, roleRaw] = line.split(/[;,]/).map(s => s.replace(/"/g, '').trim());
      const email = emailRaw?.toLowerCase();
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || seen.has(email)) continue;
      seen.add(email);
      const parsedRole = (ROLES.find(r => r.toLowerCase() === (roleRaw ?? '').toLowerCase()) ?? 'Usuário') as Role;
      const role = invitableRoles.includes(parsedRole) ? parsedRole : 'Usuário';
      toInvite.push({ email, role });
    }
    if (!toInvite.length) { toast('Nenhum e-mail novo encontrado na planilha (formato: email;papel por linha)', 'info'); return; }
    let sentCount = 0;
    for (const item of toInvite) {
      try {
        await complianceService.sendInvite(selectedClient.id, { email: item.email, full_name: item.email.split('@')[0], role: item.role });
        sentCount += 1;
      } catch {
        // continua com os demais convites
      }
    }
    if (sentCount > 0) {
      await reload();
      log('Usuário', `Importação via planilha (${sentCount})`);
      toast(`${sentCount} de ${toInvite.length} convite(s) enviado(s) por e-mail`);
    } else {
      toast('Nenhum convite pôde ser enviado. Verifique os e-mails e o SMTP.', 'error');
    }
  };

  return (
    <div className="p-6">
      <PageHeader title="Gestão de Usuários" sub="Convide, gerencie roles e atribua departamentos aos membros da equipe"
        actions={<>
          <Button variant="outline" size="lg" onClick={() => { downloadCSV('acessos-usuarios.csv', [['Nome', 'E-mail', 'Papel', 'Status', 'Departamentos', 'Criado em', 'Última atividade'], ...d.users.map(u => [u.name, u.email, u.role, u.status === 'convite' ? 'Convite pendente' : u.status, u.deptIds.map(id => d.departments.find(x => x.id === id)?.name ?? '').join(', '), fmtDate(u.createdAt), fmtDate(u.lastActivity)])]); toast('Exportação gerada'); }}><Download className="h-4 w-4" />Exportar acessos</Button>
          <Button variant="outline" size="lg" disabled={noClient || !canInvite} onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Importar via Planilha</Button>
          <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importCSV(f); e.target.value = ''; }} />
          <Button size="lg" disabled={noClient || !canInvite} onClick={() => setInvite({ email: '', role: 'Usuário', deptIds: [] })}><UserPlus className="h-4 w-4" />Convidar Usuário</Button>
        </>} />
      {noClient && (
        <Card className="mb-5 flex flex-wrap items-center gap-4 border-amber-200 bg-amber-50 px-5 py-4">
          <Building2 className="h-5 w-5 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-900">Nenhuma empresa vinculada</p>
            <p className="text-xs text-amber-800">Os usuários do SGI pertencem a uma empresa. Crie a empresa em Administração — seu usuário será vinculado automaticamente e aparecerá aqui.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => nav('/admin')}><Building2 className="h-4 w-4" />Ir para Administração</Button>
        </Card>
      )}
      <div className="mb-5 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card className="border-blue-100 bg-blue-50/60 py-5 text-center"><div className="text-2xl font-bold text-blue-700">{members.length}</div><div className="text-xs text-blue-700">Total</div></Card>
        <Card className="border-green-100 bg-green-50/60 py-5 text-center"><div className="text-2xl font-bold text-green-700">{members.filter(u => u.status === 'ativo').length}</div><div className="text-xs text-green-700">Ativos</div></Card>
        <Card className="py-5 text-center"><div className="text-2xl font-bold">{members.filter(u => u.role === 'Administrador').length}</div><div className="text-xs text-slate-500">Admins</div></Card>
        <Card className="border-amber-100 bg-amber-50/60 py-5 text-center"><div className="text-2xl font-bold text-amber-700">{invites.length}</div><div className="text-xs text-amber-700">Convites pendentes</div></Card>
      </div>
      <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-1">
        {([['all', `Todos (${d.users.length})`, UsersIcon], ['users', `Usuários (${members.length})`, UsersIcon], ['invites', `Convites pendentes (${invites.length})`, Mail]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('flex items-center gap-2 rounded-md px-3 py-1.5 text-sm', tab === k ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500')}><I className="h-4 w-4" />{l}</button>
        ))}
      </div>
      <div className="space-y-2.5">
        {list.length === 0 && (
          <Card className="px-5 py-8 text-center">
            <UsersIcon className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">{noClient ? 'Nenhuma empresa selecionada' : 'Nenhum usuário cadastrado'}</p>
            <p className="mt-1 text-xs text-slate-500">{noClient ? 'Crie a empresa em Administração para começar a gerenciar usuários e convites.' : 'Use "Convidar Usuário" para adicionar colaboradores a esta empresa.'}</p>
          </Card>
        )}
        {list.map(u => u.status === 'convite' ? (
          <Card key={u.id} className="flex items-center gap-4 border-amber-100 bg-amber-50/30 px-5 py-4">
            <Clock className="h-5 w-5 text-amber-400" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="text-slate-700">{u.email}</span><Badge color="gray">{u.role}</Badge><Badge color="amber">Convite pendente</Badge>{expired(u) && <Badge color="red">Expirado</Badge>}</div>
              <div className="text-xs text-slate-400">Expira: {fmtDate(u.inviteExpires)}</div>
              {u.deptIds.length > 0 && <div className="mt-1 flex gap-1">{u.deptIds.map(id => <span key={id} className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500"><Building2 className="h-2.5 w-2.5" />{d.departments.find(x => x.id === id)?.name}</span>)}</div>}
            </div>
            <div className="flex gap-3 text-slate-400">
              <button title="Editar convite" onClick={() => setEdit(u)} className="hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
              <button title="Reenviar convite" onClick={() => { update(x => { const y = x.users.find(z => z.id === u.id)!; y.inviteExpires = addDays(todayISO(), 7); }); log('Usuário', 'Convite reenviado'); toast(`Convite reenviado para ${u.email}`); }} className="hover:text-blue-600"><Mail className="h-4 w-4" /></button>
              <button title="Copiar link do convite" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/login?invite=${u.id}`); toast('Link do convite copiado'); }} className="hover:text-blue-600"><Copy className="h-4 w-4" /></button>
              <button title="Cancelar convite" onClick={() => setCancel(u)} className="hover:text-red-600"><X className="h-4 w-4" /></button>
            </div>
          </Card>
        ) : (
          <Card key={u.id} className={cx('flex items-center gap-4 px-5 py-4', u.status === 'inativo' && 'opacity-60')}>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">{u.name[0].toUpperCase()}</span>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{u.name}</span><Badge color={roleColor(u.role)}>{u.role}</Badge>{u.status === 'inativo' && <Badge color="red">Inativo</Badge>}
                {u.deptIds.map(id => <span key={id} className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500"><Building2 className="h-2.5 w-2.5" />{d.departments.find(x => x.id === id)?.name}</span>)}</div>
              <div className="text-sm text-slate-500">{u.email}</div>
              <div className="flex items-center gap-1 text-xs text-slate-400"><Clock className="h-3 w-3" />{fmtLong(u.lastActivity)}</div>
            </div>
            <div className="flex gap-4 text-slate-400">
              <button title="Acessar como este usuário" disabled={u.status !== 'ativo'} onClick={() => setImpersonate(u)} className="hover:text-blue-600 disabled:opacity-30"><LogIn className="h-4 w-4" /></button>
              <button title="Reenviar acesso por e-mail" onClick={async () => {
                if (!selectedClient?.id) return;
                try {
                  await complianceService.resendUserAccess(selectedClient.id, u.id);
                  log('Usuário', `Acesso reenviado para ${u.email}`);
                  toast(`Link de acesso enviado por e-mail para ${u.email}`);
                } catch (err: unknown) {
                  const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao reenviar acesso por e-mail';
                  toast(msg, 'error');
                }
              }} className="hover:text-blue-600"><Send className="h-4 w-4" /></button>
              <button title="Editar usuário" onClick={() => setEdit(u)} className="hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
              <button title="Departamentos" onClick={() => setDepts(u)} className="hover:text-blue-600"><Building className="h-4 w-4" /></button>
              <button title={u.status === 'ativo' ? 'Desativar usuário' : 'Reativar usuário'} onClick={() => setToggle(u)} className={u.status === 'ativo' ? 'hover:text-red-600' : 'hover:text-green-600'}>{u.status === 'ativo' ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}</button>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={!!invite} onClose={() => setInvite(null)} title="Convidar Usuário"
        footer={<><Button variant="outline" onClick={() => setInvite(null)}>Cancelar</Button><Button disabled={!invite?.email.trim() || inviting} loading={inviting} onClick={sendInvite}><Mail className="h-4 w-4" />Enviar convite</Button></>}>
        {invite && <div className="space-y-4">
          <Field label="E-mail" required><input autoFocus type="email" className="input" value={invite.email} onChange={e => setInvite({ ...invite, email: e.target.value })} placeholder="colaborador@empresa.com.br" /></Field>
          <Field label="Papel" hint="Administrador: acesso total · Gestor: documentos, delegações e auditorias · Usuário: portal do colaborador · Auditor: somente auditorias atribuídas">
            <select className="input" value={invite.role} onChange={e => setInvite({ ...invite, role: e.target.value as Role })}>{invitableRoles.map(r => <option key={r}>{r}</option>)}</select>
          </Field>
          <Field label="Departamentos"><DeptPicker value={invite.deptIds} onChange={v => setInvite({ ...invite, deptIds: v })} /></Field>
          <p className="text-xs text-slate-400">O convite expira em 7 dias. {d.company.smtp.enabled ? 'O e-mail será enviado pelo SMTP configurado.' : 'SMTP não configurado — copie o link do convite manualmente.'}</p>
        </div>}
      </Modal>
      <EditUser user={edit} onClose={() => setEdit(null)} />
      <Modal open={!!depts} onClose={() => setDepts(null)} title={`Departamentos — ${depts?.name ?? ''}`} footer={<Button onClick={() => setDepts(null)}>Concluir</Button>}>
        {depts && <DeptPicker value={d.users.find(x => x.id === depts.id)?.deptIds ?? []} onChange={v => update(x => { x.users.find(y => y.id === depts.id)!.deptIds = v; })} />}
      </Modal>
      <Confirm open={!!toggle} onClose={() => setToggle(null)} danger={toggle?.status === 'ativo'} confirmLabel={toggle?.status === 'ativo' ? 'Desativar' : 'Reativar'}
        title={toggle?.status === 'ativo' ? 'Desativar usuário?' : 'Reativar usuário?'} message={toggle?.status === 'ativo' ? <>{toggle?.email} perderá o acesso à plataforma imediatamente e todas as suas sessões serão encerradas.</> : <>{toggle?.email} voltará a ter acesso à plataforma.</>}
        onConfirm={async () => {
          if (!toggle || !selectedClient?.id) return;
          if (toggle.role === 'Administrador' && toggle.status === 'ativo' && d.users.filter(u => u.role === 'Administrador' && u.status === 'ativo').length <= 1) { toast('A empresa precisa de pelo menos um administrador ativo', 'error'); return; }
          try {
            const nextActive = toggle.status !== 'ativo';
            await complianceService.updateClientUser(selectedClient.id, toggle.id, { is_active: nextActive });
            await reload();
            log('Usuário', nextActive ? `Usuário reativado: ${toggle.email}` : `Usuário desativado: ${toggle.email}`);
            toast(nextActive ? 'Usuário reativado' : 'Usuário desativado e sessões revogadas');
          } catch (err: unknown) {
            const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao atualizar status do usuário';
            toast(msg, 'error');
          }
        }} />
      <Confirm open={!!cancel} onClose={() => setCancel(null)} danger confirmLabel="Cancelar convite" title="Cancelar convite?" message={<>O convite para <b>{cancel?.email}</b> será removido.</>}
        onConfirm={() => { if (!cancel) return; update(x => { x.users = x.users.filter(y => y.id !== cancel.id); }); log('Usuário', 'Convite cancelado'); toast('Convite cancelado'); }} />
      <Confirm open={!!impersonate} onClose={() => setImpersonate(null)} confirmLabel="Acessar" title="Acessar como este usuário?"
        message={<>Você verá o Portal do Colaborador exatamente como <b>{impersonate?.name}</b> vê. Para voltar, use "Sair" no menu do usuário e entre novamente.</>}
        onConfirm={() => { if (!impersonate) return; log('Usuário', `Acesso como ${impersonate.email}`); setState(s => ({ ...s, session: { kind: 'user', accountId: null, tenantId: state.session.tenantId, userId: impersonate.id, impersonating: false } })); nav(['Administrador', 'Gestor'].includes(impersonate.role) ? '/' : '/user/painel'); }} />
    </div>
  );
}

function DeptPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const d = useData();
  if (!d.departments.length) return <p className="text-sm text-slate-400">Nenhum departamento cadastrado.</p>;
  return (
    <div className="space-y-1.5">
      {d.departments.map(dep => (
        <label key={dep.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={value.includes(dep.id)} onChange={e => onChange(e.target.checked ? [...value, dep.id] : value.filter(v => v !== dep.id))} />{dep.name}
        </label>
      ))}
    </div>
  );
}

function EditUser({ user, onClose }: { user: User | null; onClose: () => void }) {
  const d = useData();
  const { log, toast, reload } = useStore();
  const { selectedClient } = useActiveClient();
  const { isRole } = useAuth();
  const editableRoles: Role[] = isRole('ADMIN') ? ROLES : ['Gestor', 'Usuário', 'Auditor'];
  const [f, setF] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setF(user ? { ...user } : null); }, [user]);
  const close = () => { setF(null); onClose(); };
  return (
    <Modal open={!!user && !!f} onClose={close} title={user?.status === 'convite' ? 'Editar convite' : 'Editar usuário'}
      footer={<><Button variant="outline" onClick={close}>Cancelar</Button><Button loading={saving} onClick={async () => {
        if (!f || !selectedClient?.id) return;
        if (!f.name.trim()) { toast('Informe o nome', 'error'); return; }
        if (user?.role === 'Administrador' && f.role !== 'Administrador' && d.users.filter(u => u.role === 'Administrador' && u.status === 'ativo').length <= 1) { toast('A empresa precisa de pelo menos um administrador', 'error'); return; }
        setSaving(true);
        try {
          await complianceService.updateClientUser(selectedClient.id, f.id, {
            full_name: f.name.trim(),
            role: f.role,
            deptIds: f.deptIds,
          });
          await reload();
          log('Usuário', `Usuário atualizado: ${f.email}`);
          toast('Usuário atualizado no banco de dados');
          close();
        } catch (err: unknown) {
          const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao atualizar usuário';
          toast(msg, 'error');
        } finally {
          setSaving(false);
        }
      }}>Salvar</Button></>}>
      {f && <div className="space-y-4">
        <Field label="Nome de exibição" required><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="E-mail"><input className="input" value={f.email} disabled /></Field>
        <Field label="Papel"><select className="input" value={f.role} onChange={e => setF({ ...f, role: e.target.value as Role })}>{editableRoles.map(r => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Departamentos"><DeptPicker value={f.deptIds} onChange={v => setF({ ...f, deptIds: v })} /></Field>
      </div>}
    </Modal>
  );
}
