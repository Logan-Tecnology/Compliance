import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';

export function Login() {
  const navigate = useNavigate();
  const { user, loading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password, rememberMe);
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-800 via-blue-700 to-indigo-700 p-12 text-white lg:flex">
        <img src="/logo-branca.png" alt="Logan" className="h-12 w-auto self-start object-contain" />
        <div>
          <h1 className="text-4xl font-bold leading-tight">Logan Compliance</h1>
          <p className="mt-3 max-w-md text-lg text-blue-100">SGI para ISO 9001, 14001, 27001 e 27701 guiado por Inteligência Artificial.</p>
          <ul className="mt-8 space-y-3 text-blue-50">
            {['Jornada de certificação passo a passo', 'Documentos gerados com IA a partir do perfil da empresa', 'Delegações, auditorias, treinamentos e evidências integrados'].map((text) => (
              <li key={text} className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-green-300" />{text}</li>
            ))}
          </ul>
          <div className="mt-8 flex gap-2">
            {['ISO 9001', 'ISO 14001', 'ISO 27001', 'ISO 27701'].map((norm) => (
              <span key={norm} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{norm}</span>
            ))}
          </div>
        </div>
        <p className="text-xs text-blue-200">© {new Date().getFullYear()} Logan Technology. Todos os direitos reservados.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 right-20 h-80 w-80 rounded-full bg-white/5" />
      </div>

      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md">
          <img src="/logo.png" alt="Logan" className="mx-auto mb-6 h-12 lg:hidden" />
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
            <div className="mb-6 text-center">
              <img src="/favicon.png" className="mx-auto mb-3 h-12 w-12" alt="" />
              <h2 className="text-xl font-bold text-slate-900">Entrar no Logan Compliance</h2>
              <p className="mt-1 text-sm text-slate-500">Bem-vindo de volta! Faça login para continuar.</p>
            </div>

            {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</div>}

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">E-mail</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="seu@email.com.br"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">Senha</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={show ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-10 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="••••••••"
                  />
                  <button type="button" onClick={() => setShow((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-blue-700"
                />
                Manter conectado neste dispositivo
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Entrar
              </button>
            </form>

            <div className="mt-4 text-center text-xs">
              <Link to="/forgot-password" className="font-semibold text-blue-700 hover:underline">Esqueci minha senha</Link>
            </div>
          </div>
          <p className="mt-6 text-center text-[11px] text-slate-400">Logan Technology © {new Date().getFullYear()} • Conexão Criptografada SSL/TLS</p>
        </div>
      </div>
    </div>
  );
}
