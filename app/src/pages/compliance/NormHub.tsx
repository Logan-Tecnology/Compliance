import { useState } from 'react';
import { useNavigate, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { Shield, ChevronRight, CheckCircle2, Minus, Clock, Pencil, FileText, Info, Save } from 'lucide-react';
import { useStore, useData, normConformity, userById, activeUsers } from '@/store/complianceStore';
import { normById, NORM_HUB_MODULES, PRIVACY_MODULES, groupOfClause } from '@/data/compliance/norms';
import { Badge, Button, cx, Icon, Modal, Progress, Ring, Field } from '@/components/compliance/ui';
import { AssignModal } from '@/components/compliance/Assign';

export default function NormHub() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const d = useData();
  const { isReady, isLoading } = useStore();
  const norm = normById(Number(id));
  if (!norm) return <Navigate to="/norms" replace />;
  if (!isReady || isLoading) {
    return <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">Carregando…</div>;
  }
  if (!d.activeNorms.includes(norm.id)) return <Navigate to="/norms" replace />;
  if (sp.get('section') === 'privacidade' && norm.code === '27701') return <Privacy />;
  return <Hub normId={norm.id} />;
}

function Hub({ normId }: { normId: number }) {
  const d = useData();
  const nav = useNavigate();
  const norm = normById(normId);
  const conf = normConformity(d, normId);
  const items = d.delegations.filter(x => x.normId === normId);

  const moduleStats = (key: string) => {
    let subset = items;
    if (key === 'estrutura') subset = items.filter(i => ['4', '5'].includes(groupOfClause(i.code)));
    else if (key === 'requisitos') subset = items;
    else if (key === 'riscos') subset = items.filter(i => i.code.startsWith('6.1') || i.code.startsWith('8.2') || i.code.startsWith('8.3') || i.code.startsWith('5.4'));
    else if (key === 'auditoria') subset = items.filter(i => i.code.startsWith('9.2'));
    else if (key === 'ressalvas') subset = items.filter(i => i.status === 'aguardando' && !!i.note);
    else if (key === 'certificado') subset = items.filter(i => i.code.startsWith('9.3') || i.code.startsWith('10'));
    else if (key === 'matriz') subset = items.filter(i => i.code.startsWith('9.1'));
    const deleg = key === 'delegacoes' ? items.filter(i => i.ownerId).length : subset.filter(i => i.ownerId).length;
    const done = key === 'delegacoes' ? items.filter(i => ['entregue', 'aprovado'].includes(i.status)).length : subset.filter(i => ['entregue', 'aprovado'].includes(i.status)).length;
    const base = key === 'delegacoes' ? items.length : subset.length;
    const pct = base ? Math.round(((done + (key === 'delegacoes' ? deleg * 0.2 : 0)) / base) * 100) : 0;
    const status = key === 'delegacoes' ? (deleg > 0 ? 'andamento' : 'nao') : deleg > 0 ? 'delegado' : 'nao';
    return { deleg, done, pct, status };
  };

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-6 py-2.5 text-xs">
        <Shield className="h-3.5 w-3.5 text-blue-700" /><span className="font-semibold text-blue-700">{norm.name}</span><ChevronRight className="h-3 w-3 text-slate-400" /><span className="text-slate-500">Painel da Norma</span>
      </div>
      <div className={cx('flex items-center justify-between bg-gradient-to-r px-6 py-6 text-white', norm.color.hero)}>
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold opacity-90"><Shield className="h-3.5 w-3.5" />{norm.name} · Versão {norm.version}</div>
          <h1 className="mt-1 text-xl font-bold">{norm.name} — {norm.title}</h1>
          <p className="text-xs opacity-80">Hub operacional · Clique em um módulo para acessar suas delegações</p>
        </div>
        <div className="text-right"><div className="text-3xl font-bold">{conf}%</div><div className="text-xs opacity-80">conformidade</div></div>
      </div>
      <div className="p-6">
        <div className="mb-4 text-xs font-bold uppercase tracking-wide text-slate-500">Módulos desta norma · clique para ver as delegações do módulo</div>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {NORM_HUB_MODULES.map(m => {
            const s = moduleStats(m.key);
            return (
              <button key={m.key} onClick={() => nav(m.to + (m.to === '/delegations' ? `?norm=${normId}` : ''))} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-200 hover:shadow">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Icon name={m.icon} className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="font-semibold text-slate-900">{m.title}</span>
                    {s.status === 'delegado' && <Badge color="blue"><CheckCircle2 className="h-3 w-3" />Delegado</Badge>}
                    {s.status === 'andamento' && <Badge color="amber"><Clock className="h-3 w-3" />Em andamento</Badge>}
                    {s.status === 'nao' && <Badge color="gray"><Minus className="h-3 w-3" />Não delegado</Badge>}
                  </div>
                  <div className="truncate text-xs text-slate-500">{m.desc}</div>
                  <div className="mt-3 flex items-center gap-3"><Progress value={s.pct} color={s.status === 'andamento' ? 'bg-orange-400' : 'bg-blue-600'} /><span className="w-8 text-xs font-semibold text-slate-600">{s.pct}%</span></div>
                </div>
                <div className="flex gap-3">
                  <div className="text-center"><Ring value={s.deleg ? 100 : 6} size={44} stroke={4} color="#4f46e5" track="#f1f5f9"><span className="text-xs font-bold">{s.deleg}</span></Ring><div className="text-[9px] text-slate-400">Delegados</div></div>
                  <div className="text-center"><Ring value={s.done ? 100 : 6} size={44} stroke={4} color="#16a34a" track="#f1f5f9"><span className="text-xs font-bold">{s.done}</span></Ring><div className="text-[9px] text-slate-400">Concluídos</div></div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-5 py-4 text-sm">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-blue-600"><Shield className="h-4 w-4" /></span>
          <div><div className="font-semibold text-blue-800">Itens comuns disponíveis em Organização</div><div className="text-blue-700">Fornecedores, Partes Interessadas, Planos de Ação e Log de Atividades estão na seção <b>Organização</b> do menu lateral — válidos para todas as normas ativas.</div></div>
        </div>
      </div>
    </div>
  );
}

function Privacy() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [assign, setAssign] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [tab, setTab] = useState<'config' | 'req'>('config');
  const dsarConfig = d.dsarConfig ?? { ownerId: null, days: 15 };
  const privacyItems = Array.isArray(d.privacy) ? d.privacy : [];
  const privacyOf = (key: string) => privacyItems.find(p => p.key === key) ?? { key, ownerId: null, progress: 0, content: '' };
  const [owner, setOwner] = useState(dsarConfig.ownerId ?? '');
  const [days, setDays] = useState(dsarConfig.days);
  const delegated = privacyItems.filter(p => p.ownerId).length;
  const programPct = Math.round(100 / PRIVACY_MODULES.length);
  const cur = PRIVACY_MODULES.find(m => m.key === assign);
  const editing = PRIVACY_MODULES.find(m => m.key === edit);

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-6 py-3 text-sm">
        <Shield className="h-3.5 w-3.5 text-slate-400" /><span className="text-slate-400">ISO 27701</span><ChevronRight className="h-3 w-3 text-slate-300" />
        <span className="flex h-6 w-6 items-center justify-center rounded bg-violet-50 text-violet-600"><Shield className="h-3.5 w-3.5" /></span><span className="font-semibold">Privacidade & LGPD</span>
      </div>
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><Shield className="h-5 w-5" /></span>
          <div className="flex-1"><h1 className="text-xl font-bold">Privacidade & LGPD</h1><p className="text-sm text-slate-600">Delegue os responsáveis e edite o conteúdo de cada módulo do programa de privacidade.</p></div>
          <div className="text-right"><div className="text-2xl font-bold text-violet-700">{delegated}<span className="text-base text-violet-300">/{PRIVACY_MODULES.length}</span></div><div className="text-xs text-slate-500">delegados</div></div>
        </div>
        <div className="mb-4 flex gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-700"><Info className="mt-0.5 h-4 w-4 shrink-0" /><span>Módulo exclusivo para tenants com <b>ISO 27701</b> ativa. Clique em "Delegar" para atribuir responsáveis a cada entregável do programa de privacidade.</span></div>
        <div className="space-y-4">
          {PRIVACY_MODULES.map(m => {
            const p = privacyOf(m.key);
            const u = userById(d, p.ownerId);
            const st = p.progress >= 100 ? 'Concluído' : p.progress > 0 ? 'Em andamento' : 'Não iniciado';
            return (
              <div key={m.key} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-start gap-3 px-5 py-4">
                  <Icon name={m.icon} className="mt-1 h-4 w-4 text-slate-500" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{m.title}</span><Badge color="white">{st}</Badge>{u ? <Badge color="blue"><CheckCircle2 className="h-3 w-3" />Delegado</Badge> : <Badge color="white"><Minus className="h-3 w-3" />Não delegado</Badge>}</div>
                    <div className="text-xs text-slate-500">{m.ref}</div>
                    <div className="mt-1 text-xs italic text-slate-500">{u ? `Responsável: ${u.name} (${u.email})` : 'Nenhum responsável atribuído.'}</div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Button variant="outline" size="sm" className="w-36" onClick={() => setAssign(m.key)}><Pencil className="h-3.5 w-3.5" />Delegar</Button>
                    <button onClick={() => { setEdit(m.key); setContent(p.content); }} className="flex items-center gap-2 px-2 text-xs text-slate-600 hover:text-blue-700"><FileText className="h-3.5 w-3.5" />Editar conteúdo</button>
                  </div>
                </div>
                <div className="flex items-center gap-3 border-t border-slate-100 px-5 py-3">
                  <Ring value={p.progress} size={30} stroke={3} color="#7c3aed"><span className="text-[9px] font-bold text-slate-500">{p.progress}</span></Ring>
                  <div className="flex-1"><div className="text-xs font-semibold text-slate-600">{st} ({p.progress}%)</div><div className="text-[10px] text-slate-400">conclusão deste módulo</div></div>
                  <div className="text-right"><div className="text-sm font-bold text-blue-700">{programPct}%</div><div className="text-[10px] text-slate-400">do programa LGPD</div></div>
                </div>
              </div>
            );
          })}

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-violet-50 text-violet-600"><Shield className="h-4 w-4" /></span>
              <div className="flex-1"><div className="text-sm font-semibold">DSARs — Configuração do processo</div><div className="text-[11px] text-slate-400">ISO 27701 · §A.7.3 · LGPD Cap. III</div></div>
              <div className="flex gap-1 text-xs">
                <button onClick={() => setTab('config')} className={cx('rounded-md px-3 py-1.5', tab === 'config' ? 'border border-violet-300 bg-violet-50 text-violet-700' : 'text-slate-500')}>Configuração</button>
                <button onClick={() => setTab('req')} className={cx('rounded-md px-3 py-1.5', tab === 'req' ? 'border border-violet-300 bg-violet-50 text-violet-700' : 'text-slate-500')}>Solicitações</button>
              </div>
            </div>
            {tab === 'config' ? (
              <div className="space-y-4 px-5 py-4">
                <div className="flex gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs text-violet-700"><Info className="h-3.5 w-3.5 shrink-0" /><span>O <b>Dono do Processo</b> designado abaixo recebe as solicitações no seu painel pessoal. Ele pode registrar novas DSARs e acompanhar o prazo legal de <b>15 dias corridos</b> (LGPD Art. 19 §1º).</span></div>
                <Field label="Responsável pelo tratamento de DSARs" hint={'Este usuário verá um card "DSARs" no Meu Painel e poderá registrar e gerenciar as solicitações.'}>
                  <select className="input max-w-md" value={owner} onChange={e => setOwner(e.target.value)}><option value="">— Nenhum designado —</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                </Field>
                <Field label="Prazo de resposta (dias corridos)" hint="Prazo calculado automaticamente a partir da data de recebimento de cada DSAR.">
                  <div className="flex items-center gap-3"><input type="number" min={1} className="input w-20" value={days} onChange={e => setDays(Number(e.target.value))} /><span className="text-xs text-slate-500">dias (mínimo legal: 15 dias — LGPD Art. 19 §1º)</span></div>
                </Field>
                <Button variant="ai" size="sm" onClick={() => { if (days < 1) { toast('Informe um prazo válido', 'error'); return; } update(x => { x.dsarConfig = { ownerId: owner || null, days }; }); log('Privacidade', 'Configuração de DSAR salva'); toast('Configuração salva'); }}><Save className="h-3.5 w-3.5" />Salvar Configuração</Button>
              </div>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-slate-400">Nenhuma solicitação de titular registrada.<br /><span className="text-xs">As solicitações são registradas pelo Dono do Processo no Portal do Colaborador.</span></div>
            )}
          </div>
        </div>
      </div>
      <AssignModal open={!!cur} onClose={() => setAssign(null)} title={`Delegar — ${cur?.title ?? ''}`} current={d.privacy.find(p => p.key === assign)?.ownerId ?? null}
        onSave={u => { update(x => { const p = x.privacy.find(y => y.key === assign); if (p) p.ownerId = u; else if (assign) x.privacy.push({ key: assign, ownerId: u, progress: 0, content: '' }); }); log('Privacidade', u ? 'Módulo delegado' : 'Delegação removida'); toast('Delegação atualizada'); }} />
      <Modal open={!!editing} onClose={() => setEdit(null)} title={`Editar conteúdo — ${editing?.title ?? ''}`} width="max-w-2xl"
        footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button><Button onClick={() => { update(x => { const p = x.privacy.find(y => y.key === edit); if (p) { p.content = content; p.progress = content.trim().length > 400 ? 100 : content.trim() ? 50 : 0; } else if (edit) { x.privacy.push({ key: edit, ownerId: null, content, progress: content.trim().length > 400 ? 100 : content.trim() ? 50 : 0 }); } }); log('Privacidade', 'Conteúdo atualizado'); toast('Conteúdo salvo'); setEdit(null); }}>Salvar</Button></>}>
        <p className="mb-2 text-xs text-slate-500">{editing?.ref}</p>
        <textarea className="input h-64 font-mono text-xs" value={content} onChange={e => setContent(e.target.value)} placeholder="Descreva as atividades, registros e controles deste módulo..." />
        <p className="mt-1 text-[11px] text-slate-400">O progresso do módulo é calculado pelo preenchimento do conteúdo.</p>
      </Modal>
    </div>
  );
}
