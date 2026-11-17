import React, { useEffect } from 'react';
import { X, Loader2, Sparkles, Search, Circle } from 'lucide-react';
import { ICONS } from '@/components/compliance/iconMap';

export const cx = (...a: (string | number | false | null | undefined)[]) => a.filter(x => typeof x === 'string' && x).join(' ');

export function Icon({ name, className }: { name: string; className?: string }) {
  const C = ICONS[name] ?? Circle;
  return <C className={className} />;
}

type BtnVariant = 'primary' | 'outline' | 'ghost' | 'danger' | 'success' | 'ai' | 'aiOutline' | 'dark' | 'amber';
const btnV: Record<BtnVariant, string> = {
  primary: 'bg-blue-700 text-white hover:bg-blue-800 disabled:bg-blue-300',
  outline: 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
  success: 'bg-green-600 text-white hover:bg-green-700 disabled:bg-green-300',
  ai: 'bg-purple-600 text-white hover:bg-purple-700 disabled:bg-purple-300',
  aiOutline: 'border border-purple-200 bg-white text-purple-700 hover:bg-purple-50',
  dark: 'bg-slate-900 text-white hover:bg-slate-800',
  amber: 'bg-amber-400 text-slate-900 hover:bg-amber-300 font-semibold',
};
export function Button({ variant = 'primary', size = 'md', className, children, loading, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'xs' | 'sm' | 'md' | 'lg'; loading?: boolean }) {
  const sz = { xs: 'px-2.5 py-1 text-xs', sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-[15px]' }[size];
  return (
    <button {...p} disabled={p.disabled || loading} className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed', btnV[variant], sz, className)}>
      {loading && <Loader2 className="h-4 w-4 animate-[spin_1s_linear_infinite]" />}{children}
    </button>
  );
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx('cmp-surface rounded-xl border border-slate-200 bg-white shadow-sm', className)}>{children}</div>;
}

const badgeV = {
  gray: 'bg-slate-100 text-slate-600 border-slate-200', blue: 'bg-blue-50 text-blue-700 border-blue-200', green: 'bg-green-50 text-green-700 border-green-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200', red: 'bg-red-50 text-red-600 border-red-200', purple: 'bg-purple-50 text-purple-700 border-purple-200',
  orange: 'bg-orange-50 text-orange-600 border-orange-200', white: 'bg-white text-slate-600 border-slate-200', indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};
export type BadgeColor = keyof typeof badgeV;
export function Badge({ color = 'gray', className, children }: { color?: BadgeColor; className?: string; children: React.ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold', badgeV[color], className)}>{children}</span>;
}

export function Modal({ open, onClose, title, children, width = 'max-w-lg', footer, header }: { open: boolean; onClose: () => void; title?: React.ReactNode; children: React.ReactNode; width?: string; footer?: React.ReactNode; header?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4" onMouseDown={onClose}>
      <div className={cx('cmp-surface animate-in max-h-[92vh] w-full overflow-hidden rounded-xl bg-white shadow-2xl flex flex-col', width)} onMouseDown={e => e.stopPropagation()}>
        {header ?? (
          <div className="flex items-start justify-between px-6 pt-5">
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          </div>
        )}
        <div className="scroll-thin overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-6 pb-5">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint, required, action }: { label: string; children: React.ReactNode; hint?: React.ReactNode; required?: boolean; action?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between"><label className="label">{label}{required && ' *'}</label>{action}</div>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function AiSuggest({ onClick, label = 'Sugerir com IA', loading }: { onClick: () => void; label?: string; loading?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={loading} className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900 disabled:cursor-wait disabled:opacity-70">
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{loading ? 'Gerando...' : label}
    </button>
  );
}

export function Toggle({ on, onChange, color = 'blue', size = 'md' }: { on: boolean; onChange: (v: boolean) => void; color?: 'blue' | 'green' | 'orange'; size?: 'sm' | 'md' }) {
  const bg = on ? { blue: 'bg-blue-600', green: 'bg-green-500', orange: 'bg-orange-500' }[color] : 'bg-slate-300';
  const dims = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const knob = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const tr = on ? (size === 'sm' ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0.5';
  return (
    <button type="button" onClick={() => onChange(!on)} className={cx('relative inline-flex shrink-0 items-center rounded-full transition', dims, bg)}>
      <span className={cx('inline-block transform rounded-full bg-white shadow transition', knob, tr)} />
    </button>
  );
}

export function Ring({ value, size = 44, stroke = 4, color = '#4f46e5', track = '#e5e7eb', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2; const circ = 2 * Math.PI * r; const off = circ * (1 - Math.min(100, Math.max(0, value)) / 100);
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={circ} strokeDashoffset={off} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Progress({ value, color = 'bg-blue-600', className, track = 'bg-slate-100', h = 'h-1.5' }: { value: number; color?: string; className?: string; track?: string; h?: string }) {
  return <div className={cx('w-full overflow-hidden rounded-full', track, h, className)}><div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

export function Empty({ icon, title, sub, action }: { icon: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <Icon name={icon} className="mb-3 h-10 w-10 text-slate-300" />
      <p className="text-[15px] font-medium text-slate-500">{title}</p>
      {sub && <p className="mt-1 text-sm text-slate-400">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, variant = 'underline' }: { tabs: { key: T; label: React.ReactNode; icon?: string }[]; value: T; onChange: (k: T) => void; variant?: 'underline' | 'pill' | 'segment' }) {
  if (variant === 'segment') {
    return (
      <div className="inline-flex rounded-lg bg-slate-100 p-1">
        {tabs.map(t => (
          <button key={t.key} onClick={() => onChange(t.key)} className={cx('inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition', value === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
            {t.icon && <Icon name={t.icon} className="h-4 w-4" />}{t.label}
          </button>
        ))}
      </div>
    );
  }
  if (variant === 'pill') {
    return (
      <div className="flex flex-wrap gap-2">
        {tabs.map(t => (
          <button key={t.key} onClick={() => onChange(t.key)} className={cx('inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold transition', value === t.key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
            {t.icon && <Icon name={t.icon} className="h-4 w-4" />}{t.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="flex gap-1 border-b border-slate-200">
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)} className={cx('-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition', value === t.key ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700')}>
          {t.icon && <Icon name={t.icon} className="h-4 w-4" />}{t.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, color, size = 'md' }: { name: string; color?: string; size?: 'sm' | 'md' | 'lg' }) {
  const palette = ['bg-blue-600', 'bg-cyan-600', 'bg-violet-600', 'bg-amber-600', 'bg-red-600', 'bg-emerald-700', 'bg-pink-700', 'bg-slate-600', 'bg-indigo-600'];
  const idx = name.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) % palette.length;
  const dims = size === 'sm' ? 'h-6 w-6 text-[10px]' : size === 'lg' ? 'h-10 w-10 text-sm' : 'h-8 w-8 text-xs';
  return <div className={cx('flex shrink-0 items-center justify-center rounded-md font-bold uppercase text-white', dims, color ?? palette[idx])}>{name.charAt(0)}</div>;
}

export function Stat({ value, label, color = 'text-slate-900', className }: { value: React.ReactNode; label: string; color?: string; className?: string }) {
  return <Card className={cx('flex flex-col items-center justify-center py-5', className)}><div className={cx('text-2xl font-bold', color)}>{value}</div><div className={cx('mt-1 text-xs', color === 'text-slate-900' ? 'text-slate-500' : color)}>{label}</div></Card>;
}

export function PageHeader({ title, sub, actions, crumbs }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode; crumbs?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        {crumbs && <div className="mb-1 text-[11px] text-slate-400">{crumbs}</div>}
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function InfoBox({ color = 'blue', icon = 'Info', children, className, onClose }: { color?: 'blue' | 'amber' | 'purple' | 'green' | 'red'; icon?: string; children: React.ReactNode; className?: string; onClose?: () => void }) {
  const c = { blue: 'border-blue-200 bg-blue-50 text-blue-800', amber: 'border-amber-200 bg-amber-50 text-amber-800', purple: 'border-purple-200 bg-purple-50 text-purple-800', green: 'border-green-200 bg-green-50 text-green-800', red: 'border-red-200 bg-red-50 text-red-700' }[color];
  return (
    <div className={cx('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', c, className)}>
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {onClose && <button onClick={onClose} className="text-xs font-medium opacity-70 hover:opacity-100">Fechar</button>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="input pl-9" />
    </div>
  );
}

export function Confirm({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirmar', danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-md"
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button></>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  );
}
