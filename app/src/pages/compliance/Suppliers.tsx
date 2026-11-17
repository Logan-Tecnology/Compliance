import { useRef, useState } from 'react';
import { Truck, Upload, Plus, User as UserIcon, Pencil, Search, Trash2, Mail, Phone } from 'lucide-react';
import { useStore, useData, userById, uid } from '@/store/complianceStore';
import { Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { AssignModal } from '@/components/compliance/Assign';
import type { Supplier } from '@/types/compliance';

const empty = (): Supplier => ({ id: '', name: '', legalName: '', cnpj: '', email: '', phone: '', contact: '', criticality: 'Média', products: '', status: 'Em avaliação' });
const maskCnpj = (v: string) => { const n = v.replace(/\D/g, '').slice(0, 14); return n.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'); };

export default function Suppliers() {
  const d = useData();
  const { update, log, toast } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(''); const [crit, setCrit] = useState('Todas');
  const [f, setF] = useState<Supplier | null>(null);
  const [owner, setOwner] = useState(false);
  const [del, setDel] = useState<Supplier | null>(null);
  const list = d.suppliers.filter(s => (crit === 'Todas' || s.criticality === crit) && (!q || `${s.name} ${s.legalName} ${s.cnpj} ${s.email} ${s.contact}`.toLowerCase().includes(q.toLowerCase())));
  const ownerU = userById(d, d.supplierOwnerId);

  const save = () => {
    if (!f?.name.trim()) return;
    if (f.cnpj && f.cnpj.replace(/\D/g, '').length !== 14) { toast('CNPJ deve ter 14 dígitos', 'error'); return; }
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) { toast('E-mail inválido', 'error'); return; }
    update(x => { if (f.id) x.suppliers = x.suppliers.map(s => (s.id === f.id ? { ...f, name: f.name.trim() } : s)); else x.suppliers.unshift({ ...f, id: uid('sup'), name: f.name.trim() }); });
    log('Fornecedores', f.id ? 'Fornecedor atualizado' : 'Fornecedor cadastrado'); toast(f.id ? 'Fornecedor atualizado' : 'Fornecedor cadastrado'); setF(null);
  };
  const importCsv = async (file: File) => {
    const rows = (await file.text()).split(/\r?\n/).map(l => l.split(/[;,]/).map(c => c.replace(/"/g, '').trim())).filter(r => r[0]);
    const header = rows[0]?.[0]?.toLowerCase().includes('nome') ? rows.shift() : null; void header;
    const fresh = rows.map(r => ({ ...empty(), id: uid('sup'), name: r[0], cnpj: r[1] ? maskCnpj(r[1]) : '', email: r[2] ?? '', phone: r[3] ?? '', contact: r[4] ?? '' }));
    if (!fresh.length) { toast('Nenhum fornecedor encontrado (formato: nome;cnpj;email;telefone;contato)', 'info'); return; }
    update(x => { x.suppliers.unshift(...fresh); }); log('Fornecedores', `Importação via planilha (${fresh.length})`); toast(`${fresh.length} fornecedor(es) importado(s)`);
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6">
      <div className="mb-5 flex items-start justify-between">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Truck className="h-5 w-5" /></span><div><h1 className="text-xl font-bold">Gestão de Fornecedores</h1><p className="text-sm text-slate-500">{d.suppliers.length} fornecedores cadastrados</p></div></div>
        <div className="flex gap-2"><Button variant="outline" size="lg" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Importar via Planilha</Button><Button size="lg" onClick={() => setF(empty())}><Plus className="h-4 w-4" />Novo Fornecedor</Button></div>
        <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden" onChange={e => { const fl = e.target.files?.[0]; if (fl) importCsv(fl); e.target.value = ''; }} />
      </div>
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm"><UserIcon className="h-4 w-4 text-blue-600" /><span className="flex-1"><b>Responsável pelo cadastro:</b> {ownerU ? <span className="font-semibold text-blue-700">{ownerU.name}</span> : <i className="text-slate-400">Não atribuído</i>}</span><Button variant="outline" size="sm" onClick={() => setOwner(true)}><Pencil className="h-3.5 w-3.5" />Alterar</Button></div>
      <div className="mb-6 flex gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar por nome, CNPJ, e-mail ou contato..." value={q} onChange={e => setQ(e.target.value)} /></div><select className="input w-40" value={crit} onChange={e => setCrit(e.target.value)}><option>Todas</option><option>Alta</option><option>Média</option><option>Baixa</option></select></div>
      {d.suppliers.length === 0 ? (
        <div className="py-14 text-center"><Truck className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="text-slate-400">Nenhum fornecedor cadastrado.</p><Button variant="outline" className="mt-4 text-slate-500" onClick={() => setF(empty())}>Cadastrar primeiro fornecedor</Button></div>
      ) : (
        <div className="space-y-2">
          {list.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhum fornecedor encontrado.</Card>}
          {list.map(s => (
            <Card key={s.id} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-50 text-slate-500"><Truck className="h-4 w-4" /></span>
              <div className="flex-1"><div className="flex items-center gap-2 font-semibold">{s.name}<Badge color={s.criticality === 'Alta' ? 'red' : s.criticality === 'Média' ? 'amber' : 'gray'}>Criticidade {s.criticality}</Badge></div><div className="flex flex-wrap gap-3 text-xs text-slate-500">{s.legalName && <span>{s.legalName}</span>}{s.cnpj && <span>{s.cnpj}</span>}{s.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{s.email}</span>}{s.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{s.phone}</span>}</div>{s.products && <div className="mt-0.5 text-xs text-slate-400">{s.products}</div>}</div>
              <select className={cx('rounded-md border px-2 py-1 text-xs font-semibold', s.status === 'Homologado' ? 'border-green-200 bg-green-50 text-green-700' : s.status === 'Bloqueado' ? 'border-red-200 bg-red-50 text-red-600' : 'border-amber-200 bg-amber-50 text-amber-700')} value={s.status} onChange={e => { update(x => { x.suppliers.find(y => y.id === s.id)!.status = e.target.value as Supplier['status']; }); log('Fornecedores', `Fornecedor ${e.target.value.toLowerCase()}`); }}><option>Em avaliação</option><option>Homologado</option><option>Bloqueado</option></select>
              <button onClick={() => setF({ ...s })} className="text-slate-400 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
              <button onClick={() => setDel(s)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Editar Fornecedor' : 'Novo Fornecedor'} footer={<><Button variant="outline" onClick={() => setF(null)}>Cancelar</Button><Button disabled={!f?.name.trim()} onClick={save}>{f?.id ? 'Salvar' : 'Cadastrar'}</Button></>}>
        {f && <div className="space-y-4">
          <Field label="Nome fantasia" required><input autoFocus className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Ex: Fornecedor XYZ" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Razão social"><input className="input" value={f.legalName} onChange={e => setF({ ...f, legalName: e.target.value })} /></Field><Field label="CNPJ"><input className="input" value={f.cnpj} onChange={e => setF({ ...f, cnpj: maskCnpj(e.target.value) })} placeholder="00.000.000/0000-00" /></Field>
            <Field label="E-mail"><input className="input" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field><Field label="Telefone"><input className="input" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="Contato principal"><input className="input" value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} /></Field><Field label="Criticidade"><select className="input" value={f.criticality} onChange={e => setF({ ...f, criticality: e.target.value as Supplier['criticality'] })}><option>Baixa</option><option>Média</option><option>Alta</option></select></Field></div>
          <Field label="Produtos / Serviços fornecidos"><textarea className="input h-20" value={f.products} onChange={e => setF({ ...f, products: e.target.value })} placeholder="Descreva o que este fornecedor fornece..." /></Field>
        </div>}
      </Modal>
      <AssignModal open={owner} onClose={() => setOwner(false)} title="Responsável pelo cadastro de fornecedores" current={d.supplierOwnerId} onSave={u => { update(x => { x.supplierOwnerId = u; }); log('Fornecedores', 'Responsável alterado'); toast('Responsável atualizado'); }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir fornecedor?" message={<>O fornecedor <b>{del?.name}</b> será removido.</>} onConfirm={() => { update(x => { x.suppliers = x.suppliers.filter(s => s.id !== del!.id); }); log('Fornecedores', 'Fornecedor excluído'); toast('Fornecedor excluído'); }} />
    </div>
  );
}
