import { useEffect, useState } from 'react';
import { Server, CheckCircle2, Save, Send, ShieldCheck, Mail, Zap } from 'lucide-react';
import { useStore } from '@/store/complianceStore';
import { useActiveClient } from '@/store/ActiveClientContext';
import { Button, Card, cx, Toggle, Badge } from '@/components/compliance/ui';
import { complianceService, type ClientSmtpConfig } from '@/services/complianceService';

interface SmtpFormState {
  enabled: boolean;
  host: string;
  port: string;
  security: string;
  user: string;
  password: string;
  from: string;
  hasPassword: boolean;
}

const EMPTY_SMTP: SmtpFormState = {
  enabled: false,
  host: '',
  port: '587',
  security: 'STARTTLS (porta 587)',
  user: '',
  password: '',
  from: '',
  hasPassword: false,
};

function toFormState(cfg: ClientSmtpConfig): SmtpFormState {
  return {
    enabled: Boolean(cfg.enabled),
    host: cfg.host || '',
    port: String(cfg.port || '587'),
    security: cfg.security || 'STARTTLS (porta 587)',
    user: cfg.user || '',
    password: '',
    from: cfg.from || '',
    hasPassword: Boolean(cfg.hasPassword),
  };
}

export default function SmtpSettings() {
  const { update, log, toast } = useStore();
  const { selectedClientId } = useActiveClient();
  const [s, setS] = useState<SmtpFormState>(EMPTY_SMTP);
  const [initial, setInitial] = useState<SmtpFormState>(EMPTY_SMTP);
  const [saving, setSaving] = useState(false);
  const [to, setTo] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!selectedClientId) return;
    complianceService.getSmtpConfig(selectedClientId)
      .then((cfg) => {
        if (cancelled) return;
        const form = toFormState(cfg);
        setS(form);
        setInitial(form);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedClientId]);

  const ssl = s.security.includes('465');
  const saved = JSON.stringify(s) === JSON.stringify(initial);

  const handleSave = async () => {
    if (!selectedClientId) {
      toast('Selecione uma empresa antes de salvar o SMTP.', 'error');
      return;
    }
    if (s.enabled && (!s.host || !s.port || !s.user || !s.from)) {
      toast('Preencha host, porta, usuário e remetente para salvar.', 'error');
      return;
    }
    setSaving(true);
    try {
      const persisted = await complianceService.saveSmtpConfig(selectedClientId, {
        enabled: s.enabled,
        host: s.host,
        port: s.port,
        security: s.security,
        user: s.user,
        password: s.password || undefined,
        from: s.from,
      });
      const form = toFormState(persisted);
      setS(form);
      setInitial(form);
      // Sincroniza apenas metadados não sensíveis (sem senha) no estado do cliente
      update(x => {
        x.company.smtp = {
          enabled: persisted.enabled,
          host: persisted.host,
          port: persisted.port,
          security: persisted.security,
          user: persisted.user,
          password: '',
          from: persisted.from,
        };
      });
      log('SMTP', 'Configurações SMTP criptografadas salvas');
      toast('Configurações salvas com segurança!');
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
        || 'Falha ao salvar configurações SMTP.';
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[680px] px-4 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <Server className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Configuração de E-mails (SMTP)
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gerenciamento do canal de saída para envio de convites, alertas operacionais e notificações do SGI.
          </p>
        </div>
        <Badge color="green" className="flex items-center gap-1.5 px-3 py-1 font-semibold">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Resend SMTP Conectado
        </Badge>
      </div>

      <Card className="mb-5 overflow-hidden border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 p-5 dark:border-emerald-900/60 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Provedor Global: Resend SMTP Ativo
              </h2>
              <span className="rounded-md bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                Oficial Logan
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              O sistema está integrado à infraestrutura transacional do <strong>Resend</strong> com autenticação SPF, DKIM e DMARC ativas para o domínio corporativo.
            </p>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2">
                <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                <div className="truncate">
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">Remetente Oficial</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">no-reply@logan.com.br</span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2">
                <Zap className="h-4 w-4 text-emerald-500 shrink-0" />
                <div className="truncate">
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">Servidor & Porta</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">smtp.resend.com : 465 (SSL)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className={cx(
        'mb-4 flex items-center justify-between gap-3 rounded-xl border p-4 text-sm transition-all',
        s.enabled
          ? 'border-indigo-200 bg-indigo-50/70 text-slate-800 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-slate-200'
          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300'
      )}>
        <div className="flex items-center gap-3">
          {s.enabled ? (
            <Server className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          )}
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">
              {s.enabled ? 'Usando Servidor SMTP Próprio da Empresa' : 'Usando SMTP Global da Logan (Resend)'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {s.enabled
                ? 'Os e-mails transacionais sairão através do seu próprio provedor corporativo.'
                : 'Mantenha desligado para utilizar o Resend oficial com remetente no-reply@logan.com.br.'}
            </div>
          </div>
        </div>
        <Toggle on={s.enabled} onChange={v => setS({ ...s, enabled: v })} />
      </div>

      {s.enabled && (
        <Card className="mb-4 space-y-4 p-5 animate-in fade-in-50 duration-200">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Credenciais do SMTP Próprio</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A senha é armazenada criptografada no servidor (AES-256-GCM) e nunca é retornada ao navegador.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">Host SMTP</label>
              <input
                className="input w-full"
                placeholder="smtp.seudominio.com.br"
                value={s.host}
                onChange={e => setS({ ...s, host: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">Porta</label>
              <input
                className="input w-full"
                placeholder="465 ou 587"
                value={s.port}
                onChange={e => setS({ ...s, port: e.target.value.replace(/\D/g, '') })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">Usuário / Login</label>
              <input
                className="input w-full"
                placeholder="usuario@seudominio.com.br"
                value={s.user}
                onChange={e => setS({ ...s, user: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                Senha / App Password{s.hasPassword ? ' (configurada)' : ''}
              </label>
              <input
                type="password"
                className="input w-full"
                placeholder={s.hasPassword ? '•••••••• (deixe em branco para manter)' : 'Informe a senha SMTP'}
                value={s.password}
                onChange={e => setS({ ...s, password: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">Remetente (From)</label>
            <input
              className="input w-full"
              placeholder='Minha Empresa <contato@minhaempresa.com.br>'
              value={s.from}
              onChange={e => setS({ ...s, from: e.target.value })}
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <Toggle
              on={ssl}
              onChange={v => setS({
                ...s,
                security: v ? 'SSL/TLS (porta 465)' : 'STARTTLS (porta 587)',
                port: v ? '465' : '587'
              })}
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Conexão segura SSL/TLS direta (Porta 465)
            </span>
          </div>

          <div className="flex justify-end border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button disabled={saved || saving} loading={saving} onClick={handleSave}>
              <Save className="h-4 w-4" />Salvar Configurações
            </Button>
          </div>
        </Card>
      )}

      {!s.enabled && !saved && (
        <div className="mb-4 flex justify-end">
          <Button disabled={saving} loading={saving} onClick={handleSave}>
            <Save className="h-4 w-4" />Salvar Preferência (Usar SMTP Global)
          </Button>
        </div>
      )}

      <Card className="p-5">
        <div className="mb-3 flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
            <Send className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">Testar Envio Transacional em Tempo Real</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Envia um e-mail de teste real via <strong>{s.enabled ? 'SMTP Próprio' : 'Resend (no-reply@logan.com.br)'}</strong> para validar a entrega.
            </div>
          </div>
        </div>

        <div className="mb-1 text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
          E-mail de destino para o teste
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            className="input flex-1"
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="seu-email@dominio.com.br"
          />
          <Button
            loading={sending}
            disabled={!selectedClientId || !/^\S+@\S+\.\S+$/.test(to)}
            onClick={async () => {
              if (!selectedClientId) return;
              setSending(true);
              try {
                await complianceService.testEmail(selectedClientId, to, s.enabled ? s : null);
                toast(`E-mail de teste enviado com sucesso para ${to}!`, 'success');
                log('SMTP', `E-mail de teste enviado para ${to}`);
              } catch (err: unknown) {
                const message = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data?.error
                  || (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data?.message
                  || (err as Error)?.message
                  || 'Falha ao enviar e-mail de teste.';
                toast(message, 'error');
              } finally {
                setSending(false);
              }
            }}
          >
            <Send className="h-4 w-4" />Enviar E-mail de Teste
          </Button>
        </div>
      </Card>
    </div>
  );
}
