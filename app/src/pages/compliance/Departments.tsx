import { useState } from 'react';
import { Plus, Zap, Building2, Pencil, Trash2, User as UserIcon, Mail } from 'lucide-react';
import { useStore, useData, userById, activeUsers, uid } from '@/store/complianceStore';
import { AiSuggest, Button, Card, Confirm, cx, Field, Modal, PageHeader } from '@/components/compliance/ui';
import type { Department } from '@/types/compliance';
import { generateFieldText } from '@/lib/complianceAi';

const QUICK = ['Presidência', 'Diretoria Executiva', 'Recursos Humanos (RH)', 'Financeiro / Contabilidade', 'Comercial / Vendas', 'Marketing', 'Operações / Produção', 'Logística / Supply Chain', 'Tecnologia da Informação (TI)', 'Qualidade / SGI', 'Jurídico / Compliance', 'Engenharia / P&D', 'Compras / Suprimentos', 'Atendimento ao Cliente', 'Saúde, Segurança e Meio Ambiente (SSMA)'];

const aiDesc = (name: string) => `O departamento de ${name} é responsável por planejar, executar e controlar as atividades da sua área, assegurando a conformidade com as normas aplicáveis e políticas internas, a gestão dos riscos do processo, o atendimento aos requisitos das partes interessadas e a melhoria contínua dos resultados.`;

export default function Departments() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [modal, setModal] = useState<Partial<Department> | null>(null);
  const [del, setDel] = useState<Department | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const withResp = d.departments.filter(x => x.responsibleId).length;

  const quickToggle = (name: string) => {
    const exists = d.departments.find(x => x.name === name);
    if (exists) { toast('Departamento já cadastrado. Use o ícone de lixeira para removê-lo.', 'info'); return; }
    update(x => { x.departments.push({ id: uid('dep'), name, description: aiDesc(name), responsibleId: null }); });
    log('Departamento', 'Departamento criado'); toast(`${name} cadastrado`);
  };

  const generateDesc = async () => {
    const name = modal?.name?.trim();
    if (!name) { toast('Informe o nome do departamento primeiro', 'info'); return; }
    setAiLoading(true);
    try {
      const text = await generateFieldText(
        `Departamento: "${name}"\nEmpresa: ${d.company.name || 'Organização'}${d.company.segment ? `\nSegmento: ${d.company.segment}` : ''}${d.company.scope ? `\nEscopo do SGI: ${d.company.scope.slice(0, 600)}` : ''}`,
        'Escreva, em um único parágrafo de 3 a 5 frases (máx. 600 caracteres), a descrição das responsabilidades e do escopo do departamento informado no contexto da empresa.',
        400,
      );
      setModal(m => (m ? { ...m, description: text } : m));
      toast('Descrição gerada pela IA');
    } catch {
      setModal(m => (m ? { ...m, description: aiDesc(name) } : m));
      toast('IA indisponível no momento — aplicada descrição padrão', 'info');
    } finally {
      setAiLoading(false);
    }
  };

  const save = () => {
    if (!modal?.name?.trim()) return;
    if (d.departments.some(x => x.name.toLowerCase() === modal.name!.trim().toLowerCase() && x.id !== modal.id)) { toast('Já existe um departamento com este nome', 'error'); return; }
    update(x => {
      if (modal.id) { const dep = x.departments.find(y => y.id === modal.id)!; dep.name = modal.name!.trim(); dep.description = modal.description ?? ''; dep.responsibleId = modal.responsibleId ?? null; }
      else x.departments.push({ id: uid('dep'), name: modal.name!.trim(), description: modal.description ?? '', responsibleId: modal.responsibleId ?? null });
      if (modal.responsibleId) { const u = x.users.find(y => y.id === modal.responsibleId); const depId = modal.id ?? x.departments[x.departments.length - 1].id; if (u && !u.deptIds.includes(depId)) u.deptIds.push(depId); }
    });
    log('Departamento', modal.id ? 'Departamento atualizado' : 'Departamento criado'); toast(modal.id ? 'Departamento atualizado' : 'Departamento criado'); setModal(null);
  };

  return (
    <div className="p-6">
      <PageHeader title="Departamentos" sub="Estrutura organizacional do seu SGI — usada em evidências, planos de ação e notificações"
        actions={<Button size="lg" onClick={() => setModal({ name: '', description: '', responsibleId: null })}><Plus className="h-4 w-4" />Novo Departamento</Button>} />
      <Card className="mb-6 p-5">
        <div className="mb-4 flex items-center gap-2 text-sm"><Zap className="h-4 w-4 text-amber-500" /><b>Cadastrar rapidamente</b><span className="text-xs text-slate-400">— marque os departamentos que sua empresa possui</span></div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {QUICK.map(q => {
            const on = d.departments.some(x => x.name === q);
            return (
              <label key={q} className={cx('flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-2.5 text-sm transition', on ? 'border-blue-300 bg-blue-50/60 text-blue-800' : 'border-slate-200 hover:bg-slate-50')}>
                <input type="checkbox" checked={on} disabled={on} onChange={() => quickToggle(q)} className="h-4 w-4 accent-blue-600" />{q}
              </label>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-400">Não encontrou o seu? Use o botão <b>"Novo Departamento"</b> para criar um personalizado.</p>
      </Card>
      <div className="mb-6 grid max-w-3xl grid-cols-2 gap-4">
        <Card className="border-blue-100 bg-blue-50/60 py-5 text-center"><div className="text-2xl font-bold text-blue-700">{d.departments.length}</div><div className="text-xs text-blue-700">Departamentos</div></Card>
        <Card className="py-5 text-center"><div className="text-2xl font-bold">{withResp}</div><div className="text-xs text-slate-500">Com responsável</div></Card>
      </div>
      <div className="grid max-w-5xl grid-cols-1 gap-4">
        {d.departments.length === 0 && <Card className="p-10 text-center text-sm text-slate-400">Nenhum departamento cadastrado ainda.</Card>}
        {d.departments.map(dep => {
          const u = userById(d, dep.responsibleId);
          return (
            <Card key={dep.id} className="flex gap-4 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Building2 className="h-5 w-5" /></span>
              <div className="flex-1">
                <div className="font-semibold">{dep.name}</div>
                <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{dep.description || <i className="text-slate-400">Sem descrição</i>}</p>
                {u ? <div className="mt-2 space-y-0.5 text-xs text-slate-500"><div className="flex items-center gap-1.5"><UserIcon className="h-3 w-3" />{u.name}</div><div className="flex items-center gap-1.5"><Mail className="h-3 w-3" />{u.email}</div></div>
                  : <div className="mt-2 text-xs text-amber-600">Sem responsável — <button onClick={() => setModal({ ...dep })} className="font-semibold underline">definir</button></div>}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setModal({ ...dep })} className="h-fit rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => setDel(dep)} className="h-fit rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Editar Departamento' : 'Novo Departamento'}
        footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancelar</Button><Button disabled={!modal?.name?.trim()} onClick={save}>{modal?.id ? 'Salvar' : 'Criar Departamento'}</Button></>}>
        {modal && (
          <div className="space-y-4">
            <Field label="Nome" required><input autoFocus className="input" value={modal.name ?? ''} onChange={e => setModal({ ...modal, name: e.target.value })} placeholder="Ex: Qualidade / SGI" /></Field>
            <Field label="Descrição" action={<AiSuggest onClick={generateDesc} loading={aiLoading} label="Gerar com IA" />}>
              <textarea className="input h-28" value={modal.description ?? ''} onChange={e => setModal({ ...modal, description: e.target.value })} placeholder="Responsabilidades e escopo do departamento..." />
            </Field>
            <Field label="Responsável" hint="O responsável recebe as delegações e notificações do departamento.">
              <select className="input" value={modal.responsibleId ?? ''} onChange={e => setModal({ ...modal, responsibleId: e.target.value || null })}>
                <option value="">— Nenhum —</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
              </select>
            </Field>
          </div>
        )}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir departamento?"
        message={<>O departamento <b>{del?.name}</b> será removido e desvinculado dos usuários. Esta ação não pode ser desfeita.</>}
        onConfirm={() => { if (!del) return; update(x => { x.departments = x.departments.filter(y => y.id !== del.id); x.users.forEach(u => (u.deptIds = u.deptIds.filter(id => id !== del.id))); }); log('Departamento', 'Departamento excluído'); toast('Departamento excluído'); }} />
    </div>
  );
}
