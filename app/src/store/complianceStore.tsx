import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSeed, loganTenant } from '@/data/compliance/seed';
import type { AppState, TenantData, User, Tenant } from '@/types/compliance';
import { NORMS, PRIVACY_MODULES } from '@/data/compliance/norms';
import { useActiveClient } from '@/store/ActiveClientContext';
import { useAuth } from '@/store/AuthContext';
import { complianceService } from '@/services/complianceService';

const LEGACY_STORAGE_PREFIX = 'logan-compliance-client-';

function purgeLegacyLocalStorage() {
  try {
    const toDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LEGACY_STORAGE_PREFIX)) toDelete.push(key);
    }
    toDelete.forEach((key) => localStorage.removeItem(key));
  } catch {}
}

interface Toast { id: number; msg: string; kind: 'success' | 'error' | 'info'; }

interface Ctx {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  tenantId: string | null;
  clientId: string;
  tenant: Tenant | null;
  data: TenantData | null;
  me: { name: string; email: string; role: string; userId: string | null; isPartner: boolean };
  update: (fn: (d: TenantData) => void) => void;
  applyServerState: (nextData: TenantData, nextVersion?: number, nextHashes?: Record<string, string>) => void;
  log: (module: string, action: string, ref?: string) => void;
  toast: (msg: string, kind?: Toast['kind']) => void;
  toasts: Toast[];
  reset: () => void;
  reload: () => Promise<void>;
  isLoading: boolean;
  isReady: boolean;
}

const StoreCtx = createContext<Ctx>(null as unknown as Ctx);

export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 9)}`;

const ARRAY_KEYS = [
  'activeNorms', 'departments', 'users', 'delegations', 'sgiItems', 'privacy', 'docTypes',
  'evidenceModels', 'approvalFlows', 'audits', 'documents', 'trainings', 'tasks', 'complaints',
  'improvements', 'suppliers', 'interestedParties', 'actionPlans', 'log', 'notifications',
  'journey', 'kpis', 'emailTemplates',
];

function normalizeClientData(input: TenantData | null | undefined, name?: string, cnpj?: string): TenantData {
  const defaults = loganTenant(name, cnpj);
  if (!input) return defaults;
  const merged: any = { ...defaults, ...input };
  merged.company = {
    ...defaults.company,
    ...(input.company || {}),
    whiteLabel: { ...defaults.company.whiteLabel, ...(input.company?.whiteLabel || {}) },
    smtp: { ...defaults.company.smtp, ...(input.company?.smtp || {}) },
    elaborator: { ...defaults.company.elaborator, ...(input.company?.elaborator || {}) },
    approver: { ...defaults.company.approver, ...(input.company?.approver || {}) },
    alerts: Array.isArray(input.company?.alerts) && input.company.alerts.length ? input.company.alerts : defaults.company.alerts,
  };
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(merged[key])) merged[key] = (defaults as any)[key];
  }
  const privacyByKey = new Map((Array.isArray(merged.privacy) ? merged.privacy : []).map((item: any) => [item.key, item]));
  merged.privacy = PRIVACY_MODULES.map((module) => {
    const existing: any = privacyByKey.get(module.key);
    return {
      key: module.key,
      ownerId: existing?.ownerId ?? null,
      progress: Number(existing?.progress) || 0,
      content: existing?.content || '',
    };
  });
  merged.docTypes = (merged.docTypes?.length ? merged.docTypes : defaults.docTypes).map((dt: any) => ({
    ...dt,
    sections: Array.isArray(dt.sections) && dt.sections.length ? dt.sections : defaults.docTypes[0].sections,
  }));
  return merged as TenantData;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { selectedClient, isLoading: clientsLoading } = useActiveClient();
  const { user } = useAuth();
  const clientId = selectedClient?.id ?? 'default';

  const [state, setState] = useState<AppState>(() => {
    const s = createSeed();
    const defaultData = loganTenant(selectedClient?.nome);
    s.data[clientId] = defaultData;
    s.session = {
      kind: 'user' as const,
      accountId: null,
      tenantId: clientId,
      userId: user?.id ? String(user.id) : null,
      impersonating: false,
    };
    return s;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [readyClientId, setReadyClientId] = useState<string | null>(null);
  const isReady = selectedClient?.id ? readyClientId === selectedClient.id : !clientsLoading;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const versionByClientRef = useRef<Record<string, number>>({});
  const sectionHashesByClientRef = useRef<Record<string, Record<string, string>>>({});
  const pendingPatchRef = useRef<{ tid: string; keys: Set<string>; latestData: TenantData } | null>(null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());

  const toast = useCallback((msg: string, kind: Toast['kind'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);

  const flushPendingPatch = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    const pending = pendingPatchRef.current;
    if (!pending || pending.keys.size === 0) return;
    pendingPatchRef.current = null;

    const { tid, keys, latestData } = pending;
    const patch: Record<string, unknown> = {};
    const baseHashes: Record<string, string> = {};
    const knownHashes = sectionHashesByClientRef.current[tid] || {};
    for (const key of keys) {
      patch[key] = (latestData as unknown as Record<string, unknown>)[key];
      if (knownHashes[key]) baseHashes[key] = knownHashes[key];
    }

    // Serializa patches em fila para evitar corrida entre múltiplos cliques rápidos do mesmo usuário
    saveChainRef.current = saveChainRef.current.then(async () => {
      try {
        const res = await complianceService.patchState(tid, patch, baseHashes);
        if (typeof res?.version === 'number') versionByClientRef.current[tid] = res.version;
        if (res?.sectionHashes) sectionHashesByClientRef.current[tid] = res.sectionHashes;
      } catch (e: unknown) {
        const resp = (e as { response?: { status?: number; data?: { code?: string; error?: string } } })?.response;
        if (resp?.status === 409 && resp?.data?.code === 'STATE_CONFLICT') {
          toast('Outro usuário alterou a mesma seção. Recarregando versão mais recente...', 'error');
          try {
            const latest = await complianceService.getState(tid);
            if (typeof latest?.version === 'number') versionByClientRef.current[tid] = latest.version;
            if (latest?.sectionHashes) sectionHashesByClientRef.current[tid] = latest.sectionHashes;
            if (latest?.data) {
              const normalized = normalizeClientData(latest.data, selectedClient?.nome, selectedClient?.cnpj || undefined);
              setState(curr => ({ ...curr, data: { ...curr.data, [tid]: normalized } }));
            }
          } catch {}
        } else if (resp?.status === 403) {
          toast(resp?.data?.error || 'Seu perfil não tem permissão para salvar esta alteração.', 'error');
        } else {
          console.warn('[ComplianceStore] Erro ao sincronizar patch com backend:', e);
        }
      }
    });
  }, [selectedClient?.nome, selectedClient?.cnpj, toast]);

  // Remove caches legados sensíveis do localStorage e garante flush ao sair da página
  useEffect(() => {
    purgeLegacyLocalStorage();
    const handleBeforeUnload = () => {
      if (pendingPatchRef.current && pendingPatchRef.current.keys.size > 0) {
        flushPendingPatch();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      handleBeforeUnload();
    };
  }, [flushPendingPatch]);

  // Carregar dados da API ao trocar de cliente
  useEffect(() => {
    let cancelled = false;
    // Garante flush de alterações pendentes antes de trocar de cliente
    flushPendingPatch();

    async function loadClientData() {
      if (!selectedClient?.id) {
        if (!clientsLoading) setReadyClientId(null);
        return;
      }
      setIsLoading(true);
      setReadyClientId(null);

      try {
        const res = await complianceService.getState(selectedClient.id);
        if (cancelled) return;
        if (typeof res?.version === 'number') versionByClientRef.current[selectedClient.id] = res.version;
        if (res?.sectionHashes) sectionHashesByClientRef.current[selectedClient.id] = res.sectionHashes;

        let clientData: TenantData;
        if (res?.data && Object.keys(res.data).length > 0) {
          clientData = normalizeClientData(res.data, selectedClient.nome, selectedClient.cnpj || undefined);
        } else {
          clientData = normalizeClientData(null, selectedClient.nome, selectedClient.cnpj || undefined);
          complianceService.saveState(selectedClient.id, clientData, versionByClientRef.current[selectedClient.id]).then((saved) => {
            if (typeof saved?.version === 'number') versionByClientRef.current[selectedClient.id] = saved.version;
            if (saved?.sectionHashes) sectionHashesByClientRef.current[selectedClient.id] = saved.sectionHashes;
          }).catch(() => {});
        }

        setState(s => ({
          ...s,
          data: { ...s.data, [selectedClient.id]: clientData },
          session: {
            ...s.session,
            tenantId: selectedClient.id,
            userId: user?.id ? String(user.id) : (clientData.users[0]?.id || null),
          },
        }));
      } catch (err) {
        console.warn('[ComplianceStore] Erro ao carregar estado da API:', err);
        const fallback = normalizeClientData(null, selectedClient.nome, selectedClient.cnpj || undefined);
        setState(s => ({
          ...s,
          data: { ...s.data, [selectedClient.id]: fallback },
          session: { ...s.session, tenantId: selectedClient.id, userId: user?.id ? String(user.id) : null },
        }));
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setReadyClientId(selectedClient.id);
        }
      }
    }

    loadClientData();

    return () => {
      cancelled = true;
    };
  }, [selectedClient?.id, selectedClient?.nome, selectedClient?.cnpj, user?.id, clientsLoading, flushPendingPatch]);

  const tenantId = selectedClient?.id || state.session.tenantId || clientId;
  const data = state.data[tenantId] ?? loganTenant(selectedClient?.nome, selectedClient?.cnpj || undefined);
  const tenant: Tenant | null = useMemo(() => ({
    id: tenantId,
    name: selectedClient?.nome || 'Logan Compliance',
    status: 'Ativo',
    plan: 'Enterprise',
    price: 0,
    lastAccess: new Date().toISOString(),
  }), [tenantId, selectedClient?.nome]);

  const me = useMemo(() => {
    const roleName = user?.role === 'ADMIN' ? 'Administrador' : (user?.role === 'GESTOR' ? 'Gestor' : (user?.role === 'AUDITOR' ? 'Auditor' : 'Usuário'));
    return {
      name: user?.full_name || 'Usuário',
      email: user?.email || '',
      role: roleName,
      userId: user?.id ? String(user.id) : null,
      isPartner: false,
    };
  }, [user]);

  const applyServerState = useCallback((nextData: TenantData, nextVersion?: number, nextHashes?: Record<string, string>) => {
    const tid = selectedClient?.id || state.session.tenantId || clientId;
    if (!tid) return;
    if (typeof nextVersion === 'number') versionByClientRef.current[tid] = nextVersion;
    if (nextHashes) sectionHashesByClientRef.current[tid] = nextHashes;
    const normalized = normalizeClientData(nextData, selectedClient?.nome, selectedClient?.cnpj || undefined);
    setState(s => ({ ...s, data: { ...s.data, [tid]: normalized } }));
  }, [selectedClient?.id, selectedClient?.nome, selectedClient?.cnpj, state.session.tenantId, clientId]);

  const update = useCallback((fn: (d: TenantData) => void) => {
    setState(s => {
      const tid = selectedClient?.id || s.session.tenantId || clientId;
      if (!tid) return s;
      const current = s.data[tid] || loganTenant(selectedClient?.nome, selectedClient?.cnpj || undefined);
      const copy: TenantData = structuredClone(current);
      fn(copy);

      // Identifica somente as seções top-level alteradas para enviar PATCH enxuto (evita conflitos 409 entre 100+ usuários)
      const changedKeys: string[] = [];
      const allKeys = new Set([...Object.keys(current), ...Object.keys(copy)]);
      for (const k of allKeys) {
        if (JSON.stringify((current as unknown as Record<string, unknown>)[k]) !== JSON.stringify((copy as unknown as Record<string, unknown>)[k])) {
          changedKeys.push(k);
        }
      }

      if (changedKeys.length > 0) {
        if (pendingPatchRef.current && pendingPatchRef.current.tid === tid) {
          changedKeys.forEach((k) => pendingPatchRef.current!.keys.add(k));
          pendingPatchRef.current.latestData = copy;
        } else {
          pendingPatchRef.current = { tid, keys: new Set(changedKeys), latestData: copy };
        }

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(() => {
          flushPendingPatch();
        }, 600);
      }

      return { ...s, data: { ...s.data, [tid]: copy } };
    });
  }, [selectedClient?.id, selectedClient?.nome, selectedClient?.cnpj, clientId, flushPendingPatch]);

  const log = useCallback((module: string, action: string, ref = '') => {
    update(d => {
      d.log.unshift({
        id: uid('l'),
        at: new Date().toISOString(),
        userName: me.name,
        userEmail: me.email,
        module,
        action,
        ref: ref || `#${Math.floor(Math.random() * 900 + 100)}`
      });
    });
  }, [update, me]);

  const reload = useCallback(async () => {
    if (!selectedClient?.id) {
      if (!clientsLoading) setReadyClientId(null);
      return;
    }
    setIsLoading(true);
    setReadyClientId(null);
    try {
      const res = await complianceService.getState(selectedClient.id);
      if (typeof res?.version === 'number') versionByClientRef.current[selectedClient.id] = res.version;
      if (res?.sectionHashes) sectionHashesByClientRef.current[selectedClient.id] = res.sectionHashes;
      if (!res?.data) return;
      const clientData = normalizeClientData(res.data, selectedClient.nome, selectedClient.cnpj || undefined);
      setState(s => ({
        ...s,
        data: { ...s.data, [selectedClient.id]: clientData },
        session: {
          ...s.session,
          tenantId: selectedClient.id,
          userId: user?.id ? String(user.id) : (clientData.users[0]?.id || null),
        },
      }));
    } catch (err) {
      console.warn('[ComplianceStore] Erro ao recarregar dados do cliente:', err);
    } finally {
      setIsLoading(false);
      setReadyClientId(selectedClient.id);
    }
  }, [selectedClient?.id, selectedClient?.nome, selectedClient?.cnpj, user?.id, clientsLoading]);

  const reset = useCallback(async () => {
    if (!selectedClient?.id) return;
    setIsLoading(true);
    try {
      const res = await complianceService.resetState(selectedClient.id);
      if (typeof res?.version === 'number') versionByClientRef.current[selectedClient.id] = res.version;
      if (res?.sectionHashes) sectionHashesByClientRef.current[selectedClient.id] = res.sectionHashes;
      const fresh = res?.data || loganTenant(selectedClient.nome);
      setState(s => ({
        ...s,
        data: { ...s.data, [selectedClient.id]: fresh },
      }));
      toast('Dados restaurados com base no banco de dados.', 'info');
    } catch {
      toast('Erro ao resetar dados.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [selectedClient?.id, selectedClient?.nome, toast]);

  return (
    <StoreCtx.Provider value={{
      state, setState, tenantId, clientId: tenantId || clientId, tenant, data, me, update, applyServerState, log, toast, toasts, reset, reload, isLoading, isReady
    }}>
      {children}
    </StoreCtx.Provider>
  );
}

export const useStore = () => useContext(StoreCtx);
export const useData = () => {
  const s = useContext(StoreCtx);
  return s.data!;
};

// ---------- selectors / helpers ----------
export const activeUsers = (d: TenantData) => d.users.filter(u => u.status === 'ativo');
export const userById = (d: TenantData, id: string | null | undefined): User | undefined => (id ? d.users.find(u => u.id === id) : undefined);
export const activeNormDefs = (d: TenantData) => NORMS.filter(n => d.activeNorms.includes(n.id));

export function journeyStats(d: TenantData) {
  const steps = d.journey;
  const total = steps.reduce((a, s) => a + s.checklist.length, 0);
  const done = steps.reduce((a, s) => a + s.checklist.filter(c => c.done).length, 0);
  const completed = steps.filter(s => s.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const current = steps.find(s => !s.completed)?.id ?? 6;
  const stepStatus = (i: number) => {
    const s = steps[i];
    if (s.completed) return 'Concluído';
    const prevDone = i === 0 || steps[i - 1].completed || s.checklist.some(c => c.done);
    if (s.checklist.some(c => c.done) || prevDone) return 'Em andamento';
    return 'Pendente';
  };
  const statuses = steps.map((_, i) => stepStatus(i));
  return {
    total, done, pct, completed, current,
    certPct: Math.round((completed / steps.length) * 100),
    statuses,
    concluidos: statuses.filter(s => s === 'Concluído').length,
    andamento: statuses.filter(s => s === 'Em andamento').length,
    pendentes: statuses.filter(s => s === 'Pendente').length,
    bloqueados: d.departments.length === 0 ? 1 : d.activeNorms.length === 0 ? 1 : (d.approvalFlows.every(f => f.steps.length === 0) ? 1 : 0),
  };
}

export function delegationStats(d: TenantData) {
  const items = d.delegations.filter(x => d.activeNorms.includes(x.normId));
  const total = items.length;
  const semDono = items.filter(x => !x.ownerId).length;
  const andamento = items.filter(x => x.ownerId && ['delegado', 'andamento', 'aguardando'].includes(x.status)).length;
  const concluidos = items.filter(x => ['entregue', 'aprovado'].includes(x.status)).length;
  return { items, total, semDono, andamento, concluidos };
}

export function sgiStats(d: TenantData) {
  const items = d.sgiItems;
  return {
    total: items.length,
    ok: items.filter(i => ['entregue', 'aprovado'].includes(i.status)).length,
    andamento: items.filter(i => ['delegado', 'andamento'].includes(i.status)).length,
    atrasados: items.filter(i => i.ownerId && !['entregue', 'aprovado'].includes(i.status) && i.status === 'aguardando').length,
    semDono: items.filter(i => !i.ownerId).length,
  };
}

export function normConformity(d: TenantData, normId: number) {
  const items = d.delegations.filter(x => x.normId === normId);
  if (!items.length) return 0;
  const ok = items.filter(x => ['entregue', 'aprovado'].includes(x.status)).length;
  const deleg = items.filter(x => x.ownerId).length;
  return Math.round(((ok + deleg * 0.5) / items.length) * 100);
}

export function overallConformity(d: TenantData) {
  const norms = d.activeNorms;
  if (!norms.length) return 0;
  return Math.round(norms.reduce((a, n) => a + normConformity(d, n), 0) / norms.length);
}

export function isOverdue(due: string | null | undefined) {
  if (!due) return false;
  return new Date(due + 'T23:59:59') < new Date();
}
export function daysLate(due: string | null | undefined) {
  if (!due) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(due + 'T00:00:00').getTime()) / 86400000));
}

export const fmtDate = (s: string | null | undefined) => {
  if (!s) return '—';
  const d = new Date(s.length === 10 ? s + 'T12:00:00' : s);
  return d.toLocaleDateString('pt-BR');
};
export const fmtDateTime = (s: string) => {
  const d = new Date(s);
  return `${d.toLocaleDateString('pt-BR')}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
export const fmtLong = (s: string | null | undefined) => {
  if (!s) return '—';
  const d = new Date(s.length === 10 ? s + 'T12:00:00' : s);
  const diff = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (diff >= 0 && diff <= 6) return diff === 0 ? 'Hoje' : `Há ${diff} dias`;
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '.');
};
export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const todayISO = () => new Date().toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
