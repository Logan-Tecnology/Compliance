import { useState } from 'react';
import { MessageSquareWarning, Plus, List, Settings, Info, AlertTriangle, Filter, Clock, CheckCircle2, XCircle, Copy, ChevronRight } from 'lucide-react';
import { useStore, useData, activeUsers, userById, uid, todayISO, fmtDate, addDays } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Toggle } from '@/components/compliance/ui';
import type { Complaint } from '@/types/compliance';

const sevColor = (s: Complaint['severity']) => (s === 'Crítica' ? 'red' : s === 'Alta' ? 'orange' : s === 'Média' ? 'amber' : 'gray') as 'red' | 'orange' | 'amber' | 'gray';
const stColor = (s: Complaint['status']) => (s === 'Aberta' ? 'blue' : s === 'Em tratamento' ? 'amber' : s === 'Encerrada' ? 'green' : 'gray') as 'blue' | 'amber' | 'green' | 'gray';

export default function Complaints() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [tab, setTab] = useState<'sub' | 'cfg'>('sub');
  const [info, setInfo] = useState(true);
  const [filter, setFilter] = useState<'Todas' | Complaint['status']>('Todas');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Complaint | null>(null);
  const [f, setF] = useState({ title: '', description: '', origin: 'Cliente' as Complaint['origin'], severity: 'Média' as Complaint['severity'], contact: '' });
  const [cfg, setCfg] = useState(d.complaintConfig);
  const list = d.complaints.filter(c => filter === 'Todas' || c.status === filter);
  const owner = userById(d, d.complaintConfig.ownerId);

  const create = () => {
    const seq = d.complaints.length + 1;
    const protocol = `RCL-${todayISO().replace(/-/g, '')}-${String(seq).padStart(4, '0')}`;
    update(x => { x.complaints.unshift({ id: uid('rc'), protocol, ...f, title: f.title.trim(), status: 'Aberta', createdAt: todayISO(), response: '' }); });
    log('Reclamações', 'Reclamação registrada', protocol); toast(`Reclamação registrada — protocolo ${protocol}`); setOpen(false); setF({ title: '', description: '', origin: 'Cliente', severity: 'Média', contact: '' });
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6">
      <div className="mb-5 flex items-start justify-between">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><MessageSquareWarning className="h-5 w-5" /></span><div><h1 className="text-xl font-bold">Gestão de Reclamações</h1><p className="text-sm text-slate-500">{d.complaints.length} reclamações registradas</p></div></div>
        <Button size="lg" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Registrar Reclamação</Button>
      </div>
      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {([['sub', 'Submissões', List], ['cfg', 'Configuração', Settings]] as const).map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={cx('-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[15px]', tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600')}><I className="h-4 w-4" />{l}</button>)}
      </div>
      {tab === 'sub' ? (
        <>
          {info && <div className="mb-4 flex gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-4 text-sm text-blue-800"><Info className="mt-0.5 h-4 w-4 shrink-0" /><div className="flex-1"><b>O que são reclamações?</b><p className="mt-1">Registros de insatisfação de clientes, fornecedores ou colaboradores — exigidos pelas normas ISO 9001 §10.2, ISO 14001 §10.2 e ISO 27001 §10.1. Cada reclamação recebe um protocolo único (<code className="text-xs">RCL-YYYYMMDD-NNNN</code>) e deve ser tratada dentro do SLA configurado. O Dono do Processo é responsável por garantir que cada reclamação receba uma resposta formal.</p></div><button onClick={() => setInfo(false)} className="text-xs text-blue-600">Fechar</button></div>}
          {!owner && <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div><b>Nenhum Dono do Processo designado</b><p>Acesse a aba <button onClick={() => setTab('cfg')} className="font-semibold underline">Configuração</button> para designar o responsável pelo tratamento das reclamações.</p></div></div>}
          <div className="mb-6 flex flex-wrap gap-2">
            {([['Todas', Filter], ['Aberta', AlertTriangle], ['Em tratamento', Clock], ['Encerrada', CheckCircle2], ['Cancelada', XCircle]] as const).map(([s, I]) => <button key={s} onClick={() => setFilter(s)} className={cx('flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium', filter === s ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-700')}><I className="h-4 w-4" />{s}</button>)}
          </div>
          {list.length === 0 ? (
            <div className="py-12 text-center"><MessageSquareWarning className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="text-slate-400">Nenhuma reclamação encontrada.</p>{d.complaints.length === 0 && <Button variant="outline" className="mt-4 text-slate-500" onClick={() => setOpen(true)}>Registrar primeira reclamação</Button>}</div>
          ) : (
            <div className="space-y-2">{list.map(c => { const sla = addDays(c.createdAt, d.complaintConfig.slaDays); const late = ['Aberta', 'Em tratamento'].includes(c.status) && sla < todayISO(); return (
              <Card key={c.id} onClick={() => setView(c)} className="flex cursor-pointer items-center gap-4 px-4 py-3 hover:border-blue-200">
                <span className="font-mono text-xs text-slate-500">{c.protocol}</span>
                <div className="flex-1"><div className="font-medium">{c.title}</div><div className="text-xs text-slate-400">{c.origin} · {fmtDate(c.createdAt)} · SLA {fmtDate(sla)}{late && <span className="text-red-600"> · fora do SLA</span>}</div></div>
                <Badge color={sevColor(c.severity)}>{c.severity}</Badge><Badge color={stColor(c.status)}>{c.status}</Badge><ChevronRight className="h-4 w-4 text-slate-300" />
              </Card>
            ); })}</div>
          )}
        </>
      ) : (
        <Card className="max-w-2xl space-y-5 p-6">
          <Field label="Dono do Processo" hint="Recebe as reclamações no painel pessoal e é responsável pela resposta formal."><select className="input" value={cfg.ownerId ?? ''} onChange={e => setCfg({ ...cfg, ownerId: e.target.value || null })}><option value="">— Nenhum designado —</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <Field label="SLA de resposta (dias corridos)"><input type="number" min={1} className="input w-28" value={cfg.slaDays} onChange={e => setCfg({ ...cfg, slaDays: Math.max(1, Number(e.target.value)) })} /></Field>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4"><div><div className="text-sm font-medium">Formulário público</div><div className="text-xs text-slate-500">Permite que clientes registrem reclamações por um link público.</div></div><Toggle on={cfg.publicForm} onChange={v => setCfg({ ...cfg, publicForm: v })} /></div>
          {cfg.publicForm && <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"><span className="flex-1 truncate font-mono">{location.origin}/reclamacao/{d.company.cnpj || 'empresa'}</span><button onClick={() => { navigator.clipboard?.writeText(`${location.origin}/reclamacao/${d.company.cnpj || 'empresa'}`); toast('Link copiado'); }} className="text-blue-600"><Copy className="h-3.5 w-3.5" /></button></div>}
          <Button onClick={() => { update(x => { x.complaintConfig = cfg; }); log('Reclamações', 'Configuração atualizada'); toast('Configuração salva'); }}>Salvar configuração</Button>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Registrar Reclamação" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button disabled={!f.title.trim()} onClick={create}>Registrar</Button></>}>
        <div className="space-y-4">
          <Field label="Assunto" required><input autoFocus className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Origem"><select className="input" value={f.origin} onChange={e => setF({ ...f, origin: e.target.value as Complaint['origin'] })}><option>Cliente</option><option>Fornecedor</option><option>Colaborador</option></select></Field><Field label="Severidade"><select className="input" value={f.severity} onChange={e => setF({ ...f, severity: e.target.value as Complaint['severity'] })}><option>Baixa</option><option>Média</option><option>Alta</option><option>Crítica</option></select></Field></div>
          <Field label="Contato do reclamante"><input className="input" value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} placeholder="Nome, e-mail ou telefone" /></Field>
          <Field label="Descrição"><textarea className="input h-24" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        </div>
      </Modal>
      <ComplaintView c={view} onClose={() => setView(null)} />
    </div>
  );
}

function ComplaintView({ c, onClose }: { c: Complaint | null; onClose: () => void }) {
  const { update, log, toast } = useStore();
  const [resp, setResp] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);
  if ((c?.id ?? null) !== lastId) { setLastId(c?.id ?? null); setResp(c?.response ?? ''); }
  if (!c) return null;
  const set = (status: Complaint['status']) => { if (status === 'Encerrada' && !resp.trim()) { toast('Registre a resposta formal antes de encerrar', 'error'); return; } update(x => { const y = x.complaints.find(z => z.id === c.id)!; y.status = status; y.response = resp; }); log('Reclamações', `Reclamação: ${status}`, c.protocol); toast(`Reclamação ${status.toLowerCase()}`); onClose(); };
  return (
    <Modal open onClose={onClose} title={`${c.protocol} — ${c.title}`} width="max-w-xl" footer={<>{c.status === 'Aberta' && <Button variant="outline" onClick={() => set('Em tratamento')}>Iniciar tratamento</Button>}{['Aberta', 'Em tratamento'].includes(c.status) && <><Button variant="outline" className="text-red-600" onClick={() => set('Cancelada')}>Cancelar</Button><Button variant="success" onClick={() => set('Encerrada')}>Encerrar com resposta</Button></>}{!['Aberta', 'Em tratamento'].includes(c.status) && <Button onClick={onClose}>Fechar</Button>}</>}>
      <div className="space-y-3 text-sm">
        <div className="flex gap-2"><Badge color={stColor(c.status)}>{c.status}</Badge><Badge color={sevColor(c.severity)}>{c.severity}</Badge><Badge color="white">{c.origin}</Badge></div>
        <p className="text-slate-600">{c.description || <i>Sem descrição</i>}</p>
        <p className="text-xs text-slate-400">Contato: {c.contact || '—'} · Registrada em {fmtDate(c.createdAt)}</p>
        <Field label="Resposta formal"><textarea disabled={!['Aberta', 'Em tratamento'].includes(c.status)} className="input h-24" value={resp} onChange={e => setResp(e.target.value)} placeholder="Descreva a análise, a ação tomada e a resposta enviada ao reclamante..." /></Field>
      </div>
    </Modal>
  );
}
