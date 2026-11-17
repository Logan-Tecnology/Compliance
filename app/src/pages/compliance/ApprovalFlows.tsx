import { useState } from 'react';
import { GitBranch, Wand2, Plus, ChevronRight, ChevronLeft, X, FileText, Building2, ShieldCheck, Trash2, ArrowDown, User as UserIcon, Pencil } from 'lucide-react';
import { useStore, useData, activeUsers, userById, uid } from '@/store/complianceStore';
import { Button, Card, Confirm, cx, Field, Modal, PageHeader } from '@/components/compliance/ui';
import type { ApprovalFlow } from '@/types/compliance';

const NAMES = [
  { name: 'Aprovação de Procedimentos', desc: 'Para manuais e procedimentos internos', icon: FileText },
  { name: 'Aprovação Gerencial', desc: 'Para documentos que o gestor precisa assinar', icon: Building2 },
  { name: 'Aprovação com Auditor', desc: 'Para documentos que passam pelo auditor', icon: ShieldCheck },
  { name: '', desc: 'Você define o nome ao salvar', icon: GitBranch, other: true },
];

export default function ApprovalFlows() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [wizard, setWizard] = useState(false);
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [del, setDel] = useState<ApprovalFlow | null>(null);
  const flow = d.approvalFlows.find(f => f.id === sel);

  const markJourney = () => update(x => { const st = x.journey.find(s => s.id === 4); if (st) { st.checklist[0].done = x.approvalFlows.length > 0; st.checklist[1].done = x.approvalFlows.some(f => f.steps.length > 0 && f.steps.every(s => s.approverId)); } });

  const createFlow = (name: string, description: string, steps: ApprovalFlow['steps'] = []) => {
    const id = uid('af');
    update(x => { x.approvalFlows.push({ id, name, description, steps }); });
    markJourney(); log('Fluxo de Aprovação', 'Template criado'); toast(`Template "${name}" criado`); setSel(id);
  };

  return (
    <div className="p-6">
      <PageHeader title="Fluxos de Aprovação" sub="Configure os templates de fluxo usados na aprovação de documentos"
        actions={<><Button variant="outline" size="lg" className="text-blue-700" onClick={() => setWizard(true)}><Wand2 className="h-4 w-4" />Configurar com Assistente</Button><Button size="lg" onClick={() => { setForm({ name: '', description: '' }); setCreate(true); }}><Plus className="h-4 w-4" />Novo Template</Button></>} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,520px)_1fr]">
        <div className="space-y-3">
          {d.approvalFlows.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhum template criado.</Card>}
          {d.approvalFlows.map(f => (
            <button key={f.id} onClick={() => setSel(f.id)} className={cx('flex w-full items-start gap-3 rounded-xl border bg-white p-5 text-left shadow-sm', sel === f.id ? 'border-blue-300 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300')}>
              <GitBranch className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex-1"><div className="font-semibold">{f.name}</div><span className="mt-2 inline-block rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">{f.steps.length} etapas</span></div>
              <ChevronRight className="h-4 w-4 text-slate-300" />
            </button>
          ))}
        </div>
        {flow ? (
          <FlowDetail flow={flow} onDelete={() => setDel(flow)} onChange={markJourney} />
        ) : (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-slate-400"><GitBranch className="mb-3 h-8 w-8" />Selecione um template para ver os detalhes</div>
        )}
      </div>

      <Modal open={create} onClose={() => setCreate(false)} title="Novo Template de Fluxo"
        footer={<><Button variant="outline" onClick={() => setCreate(false)}>Cancelar</Button><Button disabled={!form.name.trim()} onClick={() => { createFlow(form.name.trim(), form.description); setCreate(false); }}>Criar Template</Button></>}>
        <div className="space-y-4">
          <Field label="Nome" required><input autoFocus className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Aprovação com Consultor" /></Field>
          <Field label="Descrição"><textarea className="input h-20" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Descreva quando este fluxo deve ser usado..." /></Field>
        </div>
      </Modal>
      <Wizard open={wizard} onClose={() => setWizard(false)} onFinish={(n, desc, steps) => { createFlow(n, desc, steps); setWizard(false); }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir template?" message={<>O template <b>{del?.name}</b> será excluído.</>}
        onConfirm={() => { if (!del) return; update(x => { x.approvalFlows = x.approvalFlows.filter(f => f.id !== del.id); }); markJourney(); setSel(null); log('Fluxo de Aprovação', 'Template excluído'); toast('Template excluído'); }} />
    </div>
  );
}

function FlowDetail({ flow, onDelete, onChange }: { flow: ApprovalFlow; onDelete: () => void; onChange: () => void }) {
  const d = useData();
  const { update, log, toast } = useStore();
  const [stepName, setStepName] = useState('');
  const [approver, setApprover] = useState('');
  const [editing, setEditing] = useState(false);
  const [meta, setMeta] = useState({ name: flow.name, description: flow.description });
  const add = () => {
    if (!stepName.trim()) return;
    update(x => { x.approvalFlows.find(f => f.id === flow.id)!.steps.push({ id: uid('st'), name: stepName.trim(), approverId: approver || null }); });
    onChange(); log('Fluxo de Aprovação', 'Etapa adicionada'); setStepName(''); setApprover('');
  };
  return (
    <Card className="p-6">
      <div className="flex items-start justify-between">
        {editing ? (
          <div className="flex-1 space-y-2 pr-4"><input className="input" value={meta.name} onChange={e => setMeta({ ...meta, name: e.target.value })} /><textarea className="input h-16" value={meta.description} onChange={e => setMeta({ ...meta, description: e.target.value })} />
            <div className="flex gap-2"><Button size="sm" disabled={!meta.name.trim()} onClick={() => { update(x => { const f = x.approvalFlows.find(y => y.id === flow.id)!; f.name = meta.name.trim(); f.description = meta.description; }); setEditing(false); toast('Template atualizado'); }}>Salvar</Button><Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button></div></div>
        ) : (
          <div><div className="flex items-center gap-2 text-lg font-semibold"><GitBranch className="h-5 w-5 text-blue-600" />{flow.name}</div><p className="text-sm text-slate-500">{flow.description || 'Sem descrição'}</p></div>
        )}
        <div className="flex gap-2">{!editing && <button onClick={() => { setMeta({ name: flow.name, description: flow.description }); setEditing(true); }} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>}<button onClick={onDelete} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div>
      </div>
      <div className="mt-6">
        <div className="mb-3 text-xs font-bold uppercase text-slate-500">Etapas do fluxo</div>
        <div className="flex flex-col items-center">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-center text-sm text-slate-600">📝 Documento enviado para aprovação</div>
          {flow.steps.map((s, i) => {
            const u = userById(d, s.approverId);
            return (
              <div key={s.id} className="flex w-full max-w-md flex-col items-center">
                <ArrowDown className="my-1 h-4 w-4 text-slate-300" />
                <div className="flex w-full items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{i + 1}</span>
                  <div className="flex-1"><div className="text-sm font-semibold">{s.name}</div>
                    <select className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs" value={s.approverId ?? ''} onChange={e => { update(x => { x.approvalFlows.find(f => f.id === flow.id)!.steps.find(y => y.id === s.id)!.approverId = e.target.value || null; }); onChange(); }}>
                      <option value="">— Defina o aprovador —</option>{activeUsers(d).map(uu => <option key={uu.id} value={uu.id}>{uu.name}</option>)}
                    </select>
                    {!u && <div className="mt-1 text-[11px] text-amber-600">Etapa sem aprovador definido</div>}
                  </div>
                  <button onClick={() => { update(x => { const f = x.approvalFlows.find(y => y.id === flow.id)!; f.steps = f.steps.filter(y => y.id !== s.id); }); onChange(); }} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button>
                </div>
              </div>
            );
          })}
          <ArrowDown className="my-1 h-4 w-4 text-slate-300" />
          <div className="w-full max-w-md rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-center text-sm text-green-700">✅ Documento publicado</div>
        </div>
        <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-4">
          <div className="mb-2 text-sm font-medium">Adicionar etapa</div>
          <div className="flex flex-wrap gap-2">
            <input className="input flex-1" value={stepName} onChange={e => setStepName(e.target.value)} placeholder="Ex: Revisão técnica" onKeyDown={e => e.key === 'Enter' && add()} />
            <select className="input w-48" value={approver} onChange={e => setApprover(e.target.value)}><option value="">Aprovador...</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <Button onClick={add} disabled={!stepName.trim()}><Plus className="h-4 w-4" />Adicionar</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Wizard({ open, onClose, onFinish }: { open: boolean; onClose: () => void; onFinish: (name: string, desc: string, steps: ApprovalFlow['steps']) => void }) {
  const d = useData();
  const [step, setStep] = useState(1);
  const [choice, setChoice] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [levels, setLevels] = useState(2);
  const [approvers, setApprovers] = useState<string[]>(['', '', '']);
  const [docTypes, setDocTypes] = useState<string[]>([]);
  const reset = () => { setStep(1); setChoice(null); setCustom(''); setLevels(2); setApprovers(['', '', '']); setDocTypes([]); };
  const close = () => { reset(); onClose(); };
  const name = choice === null ? '' : NAMES[choice].other ? custom.trim() : NAMES[choice].name;
  const titles = ['Como você quer chamar este fluxo?', 'Quantos níveis de aprovação?', 'Quem aprova em cada nível?', 'Quais tipos de documento usam este fluxo?', 'Revise e confirme'];
  const canNext = step === 1 ? !!name : step === 3 ? approvers.slice(0, levels).every(Boolean) : true;
  if (!open) return null;
  return (
    <Modal open={open} onClose={close} width="max-w-lg" header={
      <div className="relative bg-indigo-700 px-6 py-5 text-white">
        <button onClick={close} className="absolute right-4 top-4 opacity-80"><X className="h-4 w-4" /></button>
        <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15"><GitBranch className="h-5 w-5" /></span><div><div className="text-[11px] font-bold uppercase opacity-80">Fluxo de aprovação — passo {step} de 5</div><div className="font-semibold">{titles[step - 1]}</div></div></div>
        <div className="mt-4 flex gap-2">{[1, 2, 3, 4, 5].map(i => <span key={i} className={cx('h-1 flex-1 rounded', i <= step ? 'bg-white' : 'bg-white/30')} />)}</div>
      </div>}
      footer={<div className="flex w-full justify-between">
        <button onClick={() => (step === 1 ? close() : setStep(step - 1))} className="flex items-center gap-1 text-sm text-slate-600"><ChevronLeft className="h-4 w-4" />{step === 1 ? 'Cancelar' : 'Voltar'}</button>
        {step < 5 ? <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Próximo<ChevronRight className="h-4 w-4" /></Button>
          : <Button onClick={() => { onFinish(name, `Fluxo com ${levels} nível(is) de aprovação${docTypes.length ? ` para: ${docTypes.join(', ')}` : ''}.`, approvers.slice(0, levels).map((a, i) => ({ id: uid('st'), name: levels === 1 ? 'Aprovação' : i === levels - 1 ? 'Aprovação final' : `Revisão nível ${i + 1}`, approverId: a }))); reset(); }}>Criar fluxo</Button>}
      </div>}>
      {step === 1 && <>
        <p className="mb-3 text-sm text-slate-600">Escolha um nome para identificar este fluxo ou defina o seu próprio:</p>
        <div className="space-y-2.5">
          {NAMES.map((n, i) => (
            <button key={i} onClick={() => setChoice(i)} className={cx('flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left', choice === i ? 'border-indigo-400 bg-indigo-50/50 ring-1 ring-indigo-200' : 'border-slate-200 hover:bg-slate-50')}>
              <n.icon className="mt-0.5 h-4 w-4 text-slate-400" /><div><div className="font-medium">{n.other ? 'Outro nome...' : n.name}</div><div className="text-xs text-slate-500">{n.desc}</div></div>
            </button>
          ))}
          {choice === 3 && <input autoFocus className="input" value={custom} onChange={e => setCustom(e.target.value)} placeholder="Nome do fluxo" />}
        </div>
      </>}
      {step === 2 && <div className="grid grid-cols-3 gap-3">{[1, 2, 3].map(n => <button key={n} onClick={() => setLevels(n)} className={cx('rounded-xl border p-5 text-center', levels === n ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200')}><div className="text-3xl font-bold text-indigo-700">{n}</div><div className="text-xs text-slate-500">{n === 1 ? 'nível' : 'níveis'}</div></button>)}</div>}
      {step === 3 && <div className="space-y-3">{Array.from({ length: levels }).map((_, i) => (
        <Field key={i} label={levels === 1 ? 'Aprovador' : i === levels - 1 ? `Nível ${i + 1} — Aprovação final` : `Nível ${i + 1} — Revisão`}>
          <select className="input" value={approvers[i]} onChange={e => setApprovers(approvers.map((a, j) => (j === i ? e.target.value : a)))}><option value="">Selecione...</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select>
        </Field>
      ))}</div>}
      {step === 4 && <div className="grid grid-cols-2 gap-2">{d.docTypes.map(t => <label key={t.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" className="accent-indigo-600" checked={docTypes.includes(t.name)} onChange={e => setDocTypes(e.target.checked ? [...docTypes, t.name] : docTypes.filter(x => x !== t.name))} />{t.icon} {t.name}</label>)}</div>}
      {step === 5 && <div className="space-y-3 text-sm">
        <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">Nome</div><div className="font-semibold">{name}</div></div>
        <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">Etapas</div>{approvers.slice(0, levels).map((a, i) => <div key={i} className="flex items-center gap-2"><UserIcon className="h-3.5 w-3.5 text-slate-400" />Nível {i + 1}: {userById(d, a)?.name}</div>)}</div>
        <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">Tipos de documento</div>{docTypes.length ? docTypes.join(', ') : 'Nenhum (pode ser vinculado depois)'}</div>
      </div>}
    </Modal>
  );
}
