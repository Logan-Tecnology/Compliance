import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, ChevronRight, ShieldCheck, CheckCircle2, Building2, User as UserIcon, Mail, Server, Eye, EyeOff, Send, Palette, Upload, Bell, TrendingUp, AlertTriangle, Info } from 'lucide-react';
import { useStore, useData } from '@/store/complianceStore';
import { useActiveClient } from '@/store/ActiveClientContext';
import { complianceService } from '@/services/complianceService';
import { Button, Card, Confirm, cx, Field, Modal, Toggle } from '@/components/compliance/ui';
import type { CompanyProfile } from '@/types/compliance';

const SEGMENTS = ['Tecnologia / TI', 'Indústria', 'Saúde', 'Serviços', 'Comércio', 'Construção Civil', 'Logística', 'Educação', 'Financeiro', 'Pesquisa Clínica', 'Outro'];
const SIZES = ['Micro (até 9 funcionários)', 'Pequena (10–49 funcionários)', 'Média (50–249 funcionários)', 'Grande (250+ funcionários)'];
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const fmtCnpj = (v: string) => v.replace(/\D/g, '').slice(0, 14);
const validCnpj = (v: string) => {
  const c = v.replace(/\D/g, ''); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => { const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = w.reduce((a, x, i) => a + x * Number(c[i]), 0); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
};

export default function Settings() {
  const d = useData();
  const { update, log, toast, tenant } = useStore();
  const { selectedClientId } = useActiveClient();
  const nav = useNavigate();
  const [c, setC] = useState<CompanyProfile>(() => structuredClone(d.company));
  const [hasSmtpPassword, setHasSmtpPassword] = useState(false);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null); const favRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setC(structuredClone(d.company)); }, [d.company]);
  useEffect(() => {
    let cancelled = false;
    if (!selectedClientId) return;
    complianceService.getSmtpConfig(selectedClientId)
      .then((cfg) => {
        if (cancelled) return;
        setHasSmtpPassword(Boolean(cfg.hasPassword));
        setC((prev) => ({
          ...prev,
          smtp: {
            enabled: Boolean(cfg.enabled),
            host: cfg.host || '',
            port: String(cfg.port || '587'),
            security: cfg.security || 'STARTTLS (porta 587)',
            user: cfg.user || '',
            password: '',
            from: cfg.from || '',
          },
        }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedClientId]);
  const complete = !!(d.company.name && d.company.cnpj && d.company.segment && d.company.size && d.company.elaborator.name && d.company.elaborator.role && d.company.approver.name && d.company.approver.role);

  const saveProfile = () => {
    if (!c.name.trim()) { toast('Informe a razão social', 'error'); return; }
    if (!validCnpj(c.cnpj)) { toast('CNPJ inválido — verifique os 14 dígitos', 'error'); return; }
    if (!c.segment || !c.size) { toast('Informe o segmento e o porte da empresa', 'error'); return; }
    if (!c.elaborator.name.trim() || !c.elaborator.role.trim() || !c.approver.name.trim() || !c.approver.role.trim()) { toast('Preencha nome e cargo do responsável e do aprovador', 'error'); return; }
    update(x => { x.company = { ...x.company, name: c.name.trim(), cnpj: c.cnpj, phone: c.phone, segment: c.segment, size: c.size, address: c.address, city: c.city, state: c.state, scope: c.scope, elaborator: c.elaborator, approver: c.approver }; x.firstSteps[0].done = true; });
    log('Perfil da Empresa', 'Perfil atualizado'); toast('Perfil da empresa salvo');
  };
  const saveSmtp = async () => {
    if (!selectedClientId) { toast('Selecione uma empresa', 'error'); return; }
    if (c.smtp.enabled && (!c.smtp.host || !c.smtp.port || !c.smtp.user || !c.smtp.from)) { toast('Preencha host, porta, usuário e remetente', 'error'); return; }
    setSavingSmtp(true);
    try {
      const persisted = await complianceService.saveSmtpConfig(selectedClientId, {
        enabled: c.smtp.enabled,
        host: c.smtp.host,
        port: c.smtp.port,
        security: c.smtp.security,
        user: c.smtp.user,
        password: c.smtp.password || undefined,
        from: c.smtp.from,
      });
      setHasSmtpPassword(Boolean(persisted.hasPassword));
      setC((prev) => ({ ...prev, smtp: { ...prev.smtp, password: '' } }));
      update(x => { x.company.smtp = { enabled: persisted.enabled, host: persisted.host, port: persisted.port, security: persisted.security, user: persisted.user, password: '', from: persisted.from }; });
      log('SMTP', 'Configurações de e-mail salvas com criptografia');
      toast('Configurações de e-mail salvas com segurança');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao salvar configurações SMTP';
      toast(msg, 'error');
    } finally {
      setSavingSmtp(false);
    }
  };
  const readFile = (f: File, field: 'logo' | 'favicon') => { if (f.size > 3 * 1024 * 1024) { toast('Arquivo acima de 3 MB', 'error'); return; } const r = new FileReader(); r.onload = () => setC(cc => ({ ...cc, whiteLabel: { ...cc.whiteLabel, [field]: String(r.result) } })); r.readAsDataURL(f); };
  const setAlert = (key: string, patch: Partial<CompanyProfile['alerts'][number]>) => setC(cc => ({ ...cc, alerts: cc.alerts.map(a => (a.key === key ? { ...a, ...patch } : a)) }));
  const saveAlert = (key: string) => { const a = c.alerts.find(x => x.key === key)!; update(x => { x.company.alerts = x.company.alerts.map(y => (y.key === key ? a : y)); }); toast(`Alerta "${a.title}" salvo`); };
  const smtp = (p: Partial<CompanyProfile['smtp']>) => setC({ ...c, smtp: { ...c.smtp, ...p } });

  return (
    <div className="max-w-[760px] space-y-6 p-6">
      <div className="grid grid-cols-1 gap-4">
        <button onClick={() => nav('/doc-config')} className="flex items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-5 text-left hover:bg-indigo-50 transition-colors">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white"><FileText className="h-5 w-5" /></span>
          <div className="flex-1 min-w-0"><div className="font-semibold text-indigo-800">Documentos do SGI</div><div className="text-xs text-indigo-700">Prefixo, numeração, validade e tipo</div></div><ChevronRight className="h-4 w-4 shrink-0 text-indigo-400" />
        </button>
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="h-5 w-5 text-blue-600" />Segurança do acesso</div>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="font-medium">Verificação em duas etapas (2FA / TOTP ou código por e-mail)</div>
            <p className="text-sm text-slate-500">Autenticação multifator está planejada no roadmap de segurança. Atualmente o acesso utiliza sessões HttpOnly com proteção CSRF, política de senha forte e bloqueio de força bruta.</p>
          </div>
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Em breve</span>
        </div>
      </Card>

      {complete ? <div className="flex gap-3 rounded-xl border border-green-200 bg-green-50 p-5"><CheckCircle2 className="h-5 w-5 text-green-600" /><div><div className="font-semibold text-green-800">Perfil completo! Seus documentos serão gerados com os dados da empresa.</div><div className="text-sm text-green-700">Nome da empresa, responsável e aprovador serão incluídos automaticamente no cabeçalho de todos os documentos.</div></div></div>
        : <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5"><AlertTriangle className="h-5 w-5 text-amber-600" /><div><div className="font-semibold text-amber-800">Perfil incompleto</div><div className="text-sm text-amber-700">Preencha os campos obrigatórios (*) para que a IA gere documentos personalizados.</div></div></div>}

      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2 text-lg font-semibold"><Building2 className="h-5 w-5 text-blue-600" />Dados da Empresa</div>
        <Field label="Razão Social / Nome da Empresa" required><input className="input" value={c.name} onChange={e => setC({ ...c, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="CNPJ" required hint={c.cnpj && !validCnpj(c.cnpj) ? <span className="text-red-500">CNPJ inválido</span> : undefined}><input className="input" value={c.cnpj} onChange={e => setC({ ...c, cnpj: fmtCnpj(e.target.value) })} placeholder="Somente números" /></Field>
          <Field label="Telefone"><input className="input" value={c.phone} onChange={e => setC({ ...c, phone: e.target.value.replace(/[^\d()+\- ]/g, '') })} /></Field>
          <Field label="Segmento de Atuação" required><select className="input" value={c.segment} onChange={e => setC({ ...c, segment: e.target.value })}><option value="">Selecione...</option>{SEGMENTS.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Porte da Empresa" required><select className="input" value={c.size} onChange={e => setC({ ...c, size: e.target.value })}><option value="">Selecione...</option>{SIZES.map(s => <option key={s}>{s}</option>)}</select></Field>
        </div>
        <div className="grid grid-cols-[1fr_220px] gap-4"><Field label="Endereço"><input className="input" value={c.address} onChange={e => setC({ ...c, address: e.target.value })} placeholder="Rua, número, bairro" /></Field><Field label="Cidade"><input className="input" value={c.city} onChange={e => setC({ ...c, city: e.target.value })} /></Field></div>
        <Field label="Estado"><select className="input w-52" value={c.state} onChange={e => setC({ ...c, state: e.target.value })}><option value="">UF</option>{UFS.map(u => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Escopo do Sistema de Gestão"><textarea className="input h-24" value={c.scope} onChange={e => setC({ ...c, scope: e.target.value })} /></Field>
      </Card>
      {(['elaborator', 'approver'] as const).map(k => (
        <Card key={k} className="space-y-4 p-6">
          <div className="flex items-center gap-2 text-lg font-semibold">{k === 'elaborator' ? <UserIcon className="h-5 w-5 text-blue-600" /> : <CheckCircle2 className="h-5 w-5 text-green-600" />}{k === 'elaborator' ? 'Responsável pelo SGI (Elaborador de Documentos)' : 'Aprovador de Documentos'}</div>
          <p className="text-sm text-slate-500">Esta pessoa aparece no campo "{k === 'elaborator' ? 'Elaborado por' : 'Aprovado por'}" do cabeçalho e controle de versão de todos os documentos gerados.</p>
          <div className="grid grid-cols-[1fr_220px] gap-4"><Field label="Nome Completo" required><input className="input" value={c[k].name} onChange={e => setC({ ...c, [k]: { ...c[k], name: e.target.value } })} /></Field><Field label="Cargo / Função" required><input className="input" value={c[k].role} onChange={e => setC({ ...c, [k]: { ...c[k], role: e.target.value } })} /></Field></div>
          <Field label="E-mail"><input type="email" className="input" value={c[k].email} onChange={e => setC({ ...c, [k]: { ...c[k], email: e.target.value } })} placeholder="email@empresa.com.br" /></Field>
        </Card>
      ))}
      <div className="flex justify-end"><Button size="lg" onClick={saveProfile}>Salvar Perfil da Empresa</Button></div>

      <Card className="space-y-4 border-dashed p-6">
        <div className="flex items-center gap-2 text-lg font-semibold"><Mail className="h-5 w-5 text-blue-600" />Configurações de E-mail (SMTP)</div>
        <p className="text-sm text-slate-500">Configure seu servidor SMTP para envio de convites, notificações e relatórios por e-mail. Se não configurado, os convites funcionarão apenas via link.</p>
        <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-4"><Toggle on={c.smtp.enabled} onChange={v => smtp({ enabled: v })} /><div><div className="font-medium">Envio de e-mail ativo</div><div className="text-xs text-slate-500">Quando ativo, convites e notificações serão enviados por e-mail automaticamente</div></div></div>
        <Field label="Servidor SMTP (host)"><div className="relative"><Server className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" value={c.smtp.host} onChange={e => smtp({ host: e.target.value })} placeholder="smtp.seuprovedor.com" /></div></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Porta"><input className="input" value={c.smtp.port} onChange={e => smtp({ port: e.target.value.replace(/\D/g, '') })} /></Field>
          <Field label="Segurança"><select className="input" value={c.smtp.security} onChange={e => smtp({ security: e.target.value, port: e.target.value.includes('465') ? '465' : e.target.value.includes('587') ? '587' : '25' })}><option>SSL/TLS (porta 465)</option><option>STARTTLS (porta 587)</option><option>Nenhuma (porta 25)</option></select></Field>
          <Field label="Usuário (e-mail de login)"><input className="input" value={c.smtp.user} onChange={e => smtp({ user: e.target.value })} /></Field>
          <Field label={hasSmtpPassword ? 'Senha (configurada)' : 'Senha'}><div className="relative"><input type={showPw ? 'text' : 'password'} className="input pr-10" value={c.smtp.password} placeholder={hasSmtpPassword ? '•••••••• (deixe em branco para manter)' : ''} onChange={e => smtp({ password: e.target.value })} /><button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></Field>
        </div>
        <Field label="E-mail remetente (From)" hint={'Ex: "Minha Empresa via Logan Compliance" <noreply@suaempresa.com>'}><input className="input" value={c.smtp.from} onChange={e => smtp({ from: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => { setTestTo(''); setTestOpen(true); }}><Send className="h-4 w-4" />Testar conexão</Button><Button size="sm" loading={savingSmtp} onClick={saveSmtp}>Salvar Configurações de E-mail</Button></div>
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2 text-lg font-semibold"><Palette className="h-5 w-5 text-violet-600" />Aparência (White-Label)</div>
        <p className="text-sm text-slate-500">Personalize o nome e as cores da plataforma para seus colaboradores. Esses dados aparecem no sidebar, e-mails e título da página.</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nome da Plataforma" hint="Aparece no menu lateral e nos e-mails enviados aos colaboradores"><input className="input" value={c.whiteLabel.platformName} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, platformName: e.target.value } })} /></Field>
          <Field label="Cor Principal" hint="Cor do cabeçalho de e-mails de teste SMTP"><div className="flex gap-2"><input type="color" className="h-10 w-14 cursor-pointer rounded border border-slate-200" value={c.whiteLabel.color} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, color: e.target.value } })} /><input className="input font-mono" value={c.whiteLabel.color} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, color: e.target.value } })} /></div></Field>
          <Field label="Logo" hint="Cole um link público OU envie um arquivo (PNG ou SVG com fundo transparente). Logos horizontais funcionam melhor — altura mínima 64 px, até 3 MB.">
            <div className="flex gap-2"><input className="input" value={c.whiteLabel.logo.startsWith('data:') ? 'arquivo enviado' : c.whiteLabel.logo} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, logo: e.target.value } })} /><Button variant="outline" onClick={() => logoRef.current?.click()}><Upload className="h-4 w-4" />Enviar</Button></div>
            <input ref={logoRef} type="file" accept=".png,.svg" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) readFile(f, 'logo'); e.target.value = ''; }} />
            {c.whiteLabel.logo && <div className="mt-2 flex items-center gap-2"><img src={c.whiteLabel.logo} className="h-7 rounded border border-slate-100 bg-white px-1" /><span className="text-xs text-slate-400">pré-visualização</span></div>}
          </Field>
          <Field label="Favicon" hint="Ícone exibido na aba do navegador (PNG ou ICO, quadrado). Cole um link OU envie um arquivo.">
            <div className="flex gap-2"><input className="input" value={c.whiteLabel.favicon.startsWith('data:') ? 'arquivo enviado' : c.whiteLabel.favicon} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, favicon: e.target.value } })} /><Button variant="outline" onClick={() => favRef.current?.click()}><Upload className="h-4 w-4" />Enviar</Button></div>
            <input ref={favRef} type="file" accept=".png,.ico" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) readFile(f, 'favicon'); e.target.value = ''; }} />
            {c.whiteLabel.favicon && <div className="mt-2 flex items-center gap-2"><img src={c.whiteLabel.favicon} className="h-5 w-5" /><span className="text-xs text-slate-400">pré-visualização</span></div>}
          </Field>
        </div>
        <Field label="Domínio Personalizado" hint="O apontamento de domínio personalizado é provisionado pela equipe de infraestrutura Logan (CNAME + certificado TLS)."><input className="input font-mono" value={c.whiteLabel.domain} onChange={e => setC({ ...c, whiteLabel: { ...c.whiteLabel, domain: e.target.value.toLowerCase().trim() } })} placeholder="compliance.suaempresa.com.br" /></Field>
        {c.whiteLabel.domain && <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><Info className="h-4 w-4 shrink-0" />Após salvar, solicite ao suporte Logan a validação do registro CNAME e emissão do certificado TLS para este domínio.</div>}
        <div className="flex justify-end"><Button size="sm" onClick={() => { if (!c.whiteLabel.platformName.trim()) { toast('Informe o nome da plataforma', 'error'); return; } update(x => { x.company.whiteLabel = c.whiteLabel; }); log('White-label', 'Aparência atualizada'); toast('Aparência salva'); }}>Salvar Aparência</Button></div>
      </Card>

      <Card className="space-y-4 border-dashed p-6">
        <div className="flex items-center gap-2 text-lg font-semibold"><Bell className="h-5 w-5 text-orange-500" />Alertas Proativos</div>
        <p className="text-sm text-slate-500">Configure quando o sistema deve notificar automaticamente os administradores sobre situações que requerem atenção.</p>
        {c.alerts.map(a => (
          <div key={a.key} className="rounded-xl border border-slate-200 p-5">
            <div className="flex gap-4"><Toggle color="orange" on={a.on} onChange={v => setAlert(a.key, { on: v })} /><div><div className="font-medium">{a.title}</div><div className="text-xs text-slate-500">{a.desc}</div></div></div>
            <div className="ml-[60px] mt-3 flex items-end gap-3">
              <div><div className="mb-1 text-[11px] font-medium">{a.label}</div><input type="number" min={0} disabled={!a.on} className="input w-24" value={a.value} onChange={e => setAlert(a.key, { value: Math.max(0, Number(e.target.value)) })} /></div>
              <div><div className="mb-1 text-[11px] font-medium">Frequência</div><select disabled={!a.on} className="input w-32" value={a.freq} onChange={e => setAlert(a.key, { freq: e.target.value })}><option>Diário</option><option>Semanal</option><option>Mensal</option></select></div>
              <Button size="sm" onClick={() => saveAlert(a.key)}>Salvar</Button>
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold"><TrendingUp className="h-5 w-5" />Meu plano</div>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-slate-50 py-4 text-center"><div className="text-xs text-slate-500">Usuários</div><div className="text-lg font-bold">{d.users.filter(u => u.status === 'ativo').length} <span className="text-xs font-normal text-slate-400">/ 10</span></div></div>
          <div className="rounded-lg bg-slate-50 py-4 text-center"><div className="text-xs text-slate-500">Normas ativas</div><div className="text-lg font-bold">{d.activeNorms.length} <span className="text-xs font-normal text-slate-400">/ 1</span></div></div>
          <div className="rounded-lg bg-slate-50 py-4 text-center"><div className="text-xs text-slate-500">Créditos IA</div><div className="text-lg font-bold">∞</div></div>
        </div>
        <div className="mt-4 flex items-center justify-between"><div><div className="font-medium">Plano atual: {tenant?.plan ?? 'Starter'}</div><div className="text-xs text-slate-500">Precisa de mais recursos? Faça upgrade a qualquer momento.</div></div><Button variant="outline" size="sm" className="text-blue-700" onClick={() => setUpgrade(true)}>Ver upgrade</Button></div>
      </Card>
      <Card className="border-red-200 p-6">
        <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-red-600"><AlertTriangle className="h-5 w-5" />Zona de perigo</div>
        <div className="flex items-center justify-between"><div><div className="font-medium">Cancelar conta</div><div className="text-xs text-slate-500">O cancelamento é processado pela equipe Logan Compliance em até 48h.</div></div><Button variant="outline" size="sm" className="border-red-200 text-red-600" onClick={() => setCancelOpen(true)}>Solicitar cancelamento</Button></div>
      </Card>

      <Modal open={testOpen} onClose={() => setTestOpen(false)} title="Testar conexão SMTP" width="max-w-md" footer={<><Button variant="outline" onClick={() => setTestOpen(false)}>Cancelar</Button><Button loading={testing} disabled={!selectedClientId || !/^\S+@\S+\.\S+$/.test(testTo)} onClick={async () => { if (!selectedClientId) return; setTesting(true); try { await complianceService.testEmail(selectedClientId, testTo, c.smtp.enabled ? c.smtp : null); toast(`E-mail de teste enviado para ${testTo}`); setTestOpen(false); } catch (err: unknown) { const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao enviar e-mail de teste'; toast(msg, 'error'); } finally { setTesting(false); } }}><Send className="h-4 w-4" />Enviar teste</Button></>}>
        <Field label="E-mail de destino"><input type="email" className="input" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="seuemail@empresa.com" /></Field>
      </Modal>
      <Modal open={upgrade} onClose={() => setUpgrade(false)} title="Planos Logan Compliance" width="max-w-2xl" footer={<Button variant="outline" onClick={() => setUpgrade(false)}>Fechar</Button>}>
        <div className="grid grid-cols-3 gap-3">{[['Starter', 'R$ 890', '10 usuários · 1 norma'], ['Professional', 'R$ 1.890', '30 usuários · 3 normas'], ['Enterprise', 'Sob consulta', 'Usuários e normas ilimitados']].map(([n, p, s]) => <div key={n} className={cx('rounded-xl border p-4 text-center', n === (tenant?.plan ?? 'Starter') ? 'border-blue-400 bg-blue-50' : 'border-slate-200')}><div className="font-semibold">{n}</div><div className="my-2 text-xl font-bold text-blue-700">{p}<span className="text-xs font-normal text-slate-400">{p.startsWith('R$') ? '/mês' : ''}</span></div><div className="text-xs text-slate-500">{s}</div>{n === (tenant?.plan ?? 'Starter') ? <div className="mt-3 text-xs font-semibold text-blue-700">Plano atual</div> : <Button size="xs" className="mt-3" onClick={() => { toast('Solicitação de upgrade enviada ao seu parceiro Logan'); setUpgrade(false); }}>Solicitar</Button>}</div>)}</div>
      </Modal>
      <Confirm open={cancelOpen} onClose={() => setCancelOpen(false)} danger confirmLabel="Solicitar cancelamento" title="Solicitar cancelamento da conta?" message="A equipe Logan Compliance entrará em contato em até 48h para confirmar o cancelamento. Seus dados podem ser exportados antes do encerramento." onConfirm={() => { log('Conta', 'Cancelamento solicitado'); toast('Solicitação de cancelamento registrada', 'info'); }} />
    </div>
  );
}
