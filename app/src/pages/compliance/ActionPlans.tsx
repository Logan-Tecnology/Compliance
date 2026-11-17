import { useState } from 'react';
import { ClipboardList, Plus, Pencil, Trash2, Sparkles, CalendarDays, User as UserIcon, Loader2 } from 'lucide-react';
import { useStore, useData, uid, todayISO, fmtDate, isOverdue } from '@/store/complianceStore';
import { Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { aiService } from '@/services/aiService';
import type { ActionPlan } from '@/types/compliance';

const empty = (): ActionPlan => ({ id: '', title: '', description: '', nature: 'Corretiva', ncType: 'NC Menor', due: null, responsible: '', status: 'Aberto', createdAt: todayISO() });

export default function ActionPlans() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [f, setF] = useState<ActionPlan | null>(null);
  const [del, setDel] = useState<ActionPlan | null>(null);
  const [filter, setFilter] = useState<'Todos' | ActionPlan['status']>('Todos');
  const [aiLoading, setAiLoading] = useState(false);
  const list = d.actionPlans.filter(p => filter === 'Todos' || p.status === filter);
  const save = () => {
    if (!f?.title.trim()) return;
    update(x => { if (f.id) x.actionPlans = x.actionPlans.map(p => (p.id === f.id ? { ...f, title: f.title.trim() } : p)); else x.actionPlans.unshift({ ...f, id: uid('ap'), title: f.title.trim() }); });
    log('Planos de Ação', f.id ? 'Plano atualizado' : 'Plano criado'); toast(f.id ? 'Plano atualizado' : 'Plano de ação criado'); setF(null);
  };
  const aiSuggest = async () => {
    if (!f?.title.trim()) { toast('Descreva a não-conformidade no título primeiro', 'info'); return; }
    setAiLoading(true);
    toast('Consultando IA (GPT-4o) para análise de causa raiz e ações...', 'info');
    try {
      const res = await aiService.generate({
        prompt: `Título / Não Conformidade: "${f.title.trim()}"\nTipo: ${f.ncType}\nNatureza: ${f.nature}\nEmpresa: ${d.company.name || 'Organização'}`,
        systemPrompt: `Você é um auditor e especialista em ISO 9001 e Gestão da Qualidade.
Para a não-conformidade indicada, formule em português corporativo e objetivo:
1. Causa Raiz Provável (análise técnica resumida dos 5 Porquês)
2. Ação Imediata de Contenção (o que fazer agora)
3. Ação Corretiva Definitiva (plano para evitar reincidência)
4. Critério de Verificação da Eficácia (como e quando validar).
Retorne apenas o texto formatado das 4 etapas sem introduções desnecessárias.`,
        temperature: 0.5,
        maxTokens: 1000,
      });
      if (res?.success && res.result && res.result.trim()) {
        setF({ ...f, description: res.result.trim() });
        toast('Plano de ação sugerido com sucesso pela IA central!', 'success');
      } else {
        throw new Error('Sem resposta');
      }
    } catch {
      setF({ ...f, description: `Causa raiz provável: ausência de padronização e de monitoramento do processo relacionado a "${f.title.trim()}".\n\nAção imediata (contenção): corrigir a ocorrência identificada e comunicar os envolvidos.\n\nAção corretiva: revisar o procedimento, treinar os responsáveis e implantar um registro de controle.\n\nVerificação de eficácia: avaliar após 30 dias se a não conformidade voltou a ocorrer.` });
      toast('Sugestão padrão aplicada.', 'info');
    } finally {
      setAiLoading(false);
    }
  };
  return (
    <div className="p-6">
      <div className="mb-5 flex items-start justify-between">
        <div><h1 className="text-xl font-bold">Planos de Ação Corretiva</h1><p className="text-sm text-slate-500">Não-conformidades, oportunidades de melhoria e ações corretivas</p></div>
        <Button size="lg" onClick={() => setF(empty())}><Plus className="h-4 w-4" />Novo Plano</Button>
      </div>
      {d.actionPlans.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center"><ClipboardList className="mb-3 h-12 w-12 text-slate-300" /><div className="text-lg font-medium text-slate-700">Nenhum plano de ação registrado</div><p className="mb-5 text-sm text-slate-500">Registre não-conformidades e oportunidades de melhoria para acompanhar a evolução do SGI.</p><Button onClick={() => setF(empty())}><Plus className="h-4 w-4" />Criar Primeiro Plano</Button></div>
      ) : (
        <>
          <div className="mb-4 flex gap-2">{(['Todos', 'Aberto', 'Em andamento', 'Concluído'] as const).map(s => <button key={s} onClick={() => setFilter(s)} className={cx('rounded-lg border px-3 py-1.5 text-sm', filter === s ? 'border-blue-700 bg-blue-700 font-medium text-white' : 'border-slate-200 bg-white text-slate-600')}>{s} <span className="opacity-70">{s === 'Todos' ? d.actionPlans.length : d.actionPlans.filter(p => p.status === s).length}</span></button>)}</div>
          <div className="space-y-2">
            {list.map(p => { const late = p.status !== 'Concluído' && isOverdue(p.due); return (
              <Card key={p.id} className="flex items-center gap-4 px-5 py-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{p.title}</span><Badge color={p.nature === 'Corretiva' ? 'red' : p.nature === 'Preventiva' ? 'blue' : 'green'}>{p.nature}</Badge><Badge color="white">{p.ncType}</Badge></div>
                  {p.description && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{p.description}</p>}
                  <div className="mt-1 flex gap-4 text-xs text-slate-400"><span className="flex items-center gap-1"><UserIcon className="h-3 w-3" />{p.responsible || 'Sem responsável'}</span><span className={cx('flex items-center gap-1', late && 'font-medium text-red-600')}><CalendarDays className="h-3 w-3" />{p.due ? fmtDate(p.due) : 'Sem prazo'}{late && ' · vencido'}</span></div>
                </div>
                <select className={cx('rounded-md border px-2 py-1 text-xs font-semibold', p.status === 'Concluído' ? 'border-green-200 bg-green-50 text-green-700' : p.status === 'Em andamento' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-blue-200 bg-blue-50 text-blue-700')} value={p.status} onChange={e => { update(x => { x.actionPlans.find(y => y.id === p.id)!.status = e.target.value as ActionPlan['status']; }); log('Planos de Ação', `Plano ${e.target.value.toLowerCase()}`); }}><option>Aberto</option><option>Em andamento</option><option>Concluído</option></select>
                <button onClick={() => setF({ ...p })} className="text-slate-400 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => setDel(p)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </Card>
            ); })}
          </div>
        </>
      )}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Editar Plano de Ação' : 'Novo Plano de Ação'} footer={<><Button variant="outline" onClick={() => setF(null)}>Cancelar</Button><Button disabled={!f?.title.trim()} onClick={save}>{f?.id ? 'Salvar' : 'Criar Plano'}</Button></>}>
        {f && <div className="space-y-4">
          <Field label="Título" required><input autoFocus className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Descreva a não-conformidade ou oportunidade..." /></Field>
          <Field label="Descrição da ação a ser tomada" action={<button type="button" disabled={aiLoading} onClick={aiSuggest} className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-purple-600 hover:text-purple-800 disabled:opacity-50">{aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{aiLoading ? 'Consultando IA...' : 'Sugerir com IA'}</button>}><textarea className="input h-24" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder="Detalhe o que deve ser feito para resolver..." /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Natureza"><select className="input" value={f.nature} onChange={e => setF({ ...f, nature: e.target.value as ActionPlan['nature'] })}><option>Corretiva</option><option>Preventiva</option><option>Melhoria</option></select></Field>
            <Field label="Tipo de NC"><select className="input" value={f.ncType} onChange={e => setF({ ...f, ncType: e.target.value as ActionPlan['ncType'] })}><option>NC Menor</option><option>NC Maior</option><option>Observação</option><option>Oportunidade de Melhoria</option></select></Field>
            <Field label="Prazo"><input type="date" className="input" value={f.due ?? ''} onChange={e => setF({ ...f, due: e.target.value || null })} /></Field>
          </div>
          <Field label="Responsável pela ação"><input className="input" list="ap-users" value={f.responsible} onChange={e => setF({ ...f, responsible: e.target.value })} placeholder="Nome do responsável..." /><datalist id="ap-users">{d.users.filter(u => u.status === 'ativo').map(u => <option key={u.id} value={u.name} />)}</datalist></Field>
        </div>}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir plano de ação?" message={<><b>{del?.title}</b> será removido.</>} onConfirm={() => { update(x => { x.actionPlans = x.actionPlans.filter(p => p.id !== del!.id); }); log('Planos de Ação', 'Plano excluído'); toast('Plano excluído'); }} />
    </div>
  );
}
