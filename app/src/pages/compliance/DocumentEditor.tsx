import { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ChevronLeft, Save, Send, CheckCircle2, RotateCcw, Trash2, Printer, Eye, Pencil, GitBranch, Stamp, Paperclip, ExternalLink, Upload } from 'lucide-react';
import { useStore, useData, activeNormDefs, fmtDate, userById, todayISO } from '@/store/complianceStore';
import { Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { complianceStorage } from '@/services/complianceStorage';
import { HeaderPreview } from './DocConfig';
import { docStatusColor } from './Documents';
import { normById } from '@/data/compliance/norms';
import type { Doc } from '@/types/compliance';

export default function DocumentEditor() {
  const { id } = useParams();
  const d = useData();
  const { update, log, toast, clientId } = useStore();
  const nav = useNavigate();
  const doc = d.documents.find(x => x.id === id);
  const [f, setF] = useState<Doc | null>(doc ? { ...doc } : null);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [sendOpen, setSendOpen] = useState(false);
  const [flowId, setFlowId] = useState('');
  const [del, setDel] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (doc) setF({ ...doc }); }, [doc?.id, doc?.status, doc?.version]); // eslint-disable-line
  if (!doc || !f) return <Navigate to="/documents?tab=meus" replace />;
  const t = d.docTypes.find(x => x.id === f.typeId)!;
  const readOnly = doc.status === 'Em Aprovação' || doc.status === 'Publicado';
  const dirty = JSON.stringify(f) !== JSON.stringify(doc);
  const mut = (patch: Partial<Doc>) => update(x => { Object.assign(x.documents.find(y => y.id === doc.id)!, patch); });
  const save = () => { if (!f.title.trim()) { toast('Informe o título', 'error'); return; } mut({ title: f.title.trim(), content: f.content, normIds: f.normIds, clause: f.clause }); log('Documentos', 'Documento salvo'); toast('Documento salvo'); };
  const flows = d.approvalFlows;

  return (
    <div className="mx-auto max-w-5xl px-5 py-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => nav('/documents?tab=meus')} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"><ChevronLeft className="h-3.5 w-3.5" />Documentos</button>
          <span className="font-mono text-sm font-bold" style={{ color: t.color }}>{doc.code}</span><Badge color={docStatusColor(doc.status)}>{doc.status}</Badge><span className="text-xs text-slate-400">v{doc.version}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs"><button onClick={() => setMode('edit')} className={cx('flex items-center gap-1 rounded-md px-3 py-1.5', mode === 'edit' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-500')}><Pencil className="h-3.5 w-3.5" />Editor</button><button onClick={() => setMode('preview')} className={cx('flex items-center gap-1 rounded-md px-3 py-1.5', mode === 'preview' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-500')}><Eye className="h-3.5 w-3.5" />Prévia</button></div>
          {!readOnly && <Button variant="outline" disabled={!dirty} onClick={save}><Save className="h-4 w-4" />Salvar</Button>}
          {doc.status === 'Rascunho' && <Button onClick={() => { if (dirty) save(); setFlowId(flows[0]?.id ?? ''); setSendOpen(true); }}><Send className="h-4 w-4" />Enviar para aprovação</Button>}
          {doc.status === 'Em Aprovação' && <><Button variant="outline" onClick={() => { mut({ status: 'Rascunho' }); log('Documentos', 'Documento devolvido para rascunho'); toast('Documento devolvido para rascunho', 'info'); }}><RotateCcw className="h-4 w-4" />Devolver</Button><Button variant="success" onClick={() => { mut({ status: 'Publicado', signed: true, createdAt: todayISO() }); log('Documentos', 'Documento aprovado e publicado'); toast('Documento aprovado e publicado'); }}><CheckCircle2 className="h-4 w-4" />Aprovar e publicar</Button></>}
          {doc.status === 'Publicado' && <Button variant="outline" onClick={() => { mut({ status: 'Rascunho', version: doc.version + 1, signed: false, reads: 0 }); log('Documentos', 'Nova revisão iniciada'); toast(`Revisão v${doc.version + 1} iniciada`); }}><Pencil className="h-4 w-4" />Nova revisão</Button>}
          <Button variant="outline" onClick={() => { setMode('preview'); setTimeout(() => window.print(), 100); }}><Printer className="h-4 w-4" /></Button>
          <Button variant="outline" className="text-red-600" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      {mode === 'edit' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
          <Card className="p-5">
            <input disabled={readOnly} className="mb-4 w-full border-0 border-b border-slate-200 pb-2 text-xl font-bold outline-none disabled:bg-transparent" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Título do documento" />
            <textarea disabled={readOnly} className="input min-h-[480px] font-mono text-[13px] leading-relaxed" value={f.content} onChange={e => setF({ ...f, content: e.target.value })} placeholder="Escreva o conteúdo do documento..." />
            {readOnly && <p className="mt-2 text-xs text-slate-400">{doc.status === 'Publicado' ? 'Documento publicado — inicie uma nova revisão para editar.' : 'Documento em aprovação — edição bloqueada.'}</p>}
          </Card>
          <div className="space-y-3">
            <Card className="space-y-3 p-4 text-sm">
              <div><div className="text-xs text-slate-400">Tipo</div><div>{t.icon} {t.name}</div></div>
              <Field label="Normas"><div className="flex flex-wrap gap-1.5">{activeNormDefs(d).map(n => <label key={n.id} className={cx('flex items-center gap-1 rounded border px-2 py-1 text-xs', f.normIds.includes(n.id) ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200')}><input disabled={readOnly} type="checkbox" className="hidden" checked={f.normIds.includes(n.id)} onChange={e => setF({ ...f, normIds: e.target.checked ? [...f.normIds, n.id] : f.normIds.filter(x => x !== n.id), clause: e.target.checked ? f.clause : null })} />{n.name}</label>)}</div></Field>
              <Field label="Requisito vinculado"><select disabled={readOnly || !f.normIds.length} className="input" value={f.clause ?? ''} onChange={e => setF({ ...f, clause: e.target.value || null })}><option value="">—</option>{f.normIds.flatMap(nid => normById(nid).clauses.map(c => <option key={nid + c.code} value={c.code}>{normById(nid).name} {c.code} — {c.title}</option>))}</select></Field>
              <div><div className="text-xs text-slate-400">Responsável</div><div>{userById(d, doc.ownerId)?.name ?? 'Administração'}</div></div>
              <div><div className="text-xs text-slate-400">Criado / publicado em</div><div>{fmtDate(doc.createdAt)}</div></div>
              <div><div className="text-xs text-slate-400">Validade</div><div>{t.validityMonths} meses</div></div>
              <div className="flex gap-4"><div><div className="text-xs text-slate-400">Leituras</div><div>{doc.reads}</div></div><div><div className="text-xs text-slate-400">Carimbo digital</div><div className="flex items-center gap-1">{doc.signed ? <><Stamp className="h-3.5 w-3.5 text-blue-600" />Sim</> : 'Não'}</div></div></div>
            </Card>

            <Card className="space-y-3 p-4 text-sm">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Paperclip className="h-4 w-4 text-blue-600" />
                Anexo Oficial (R2 Storage)
              </div>
              <p className="text-xs text-slate-500">
                Armazene PDF assinado ou evidências em <span className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">compliance/{clientId}/documents/</span>
              </p>
              {f.attachmentName ? (
                <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200 text-xs">
                  <div className="font-medium text-slate-800 truncate mb-1">{f.attachmentName}</div>
                  <div className="flex items-center gap-2">
                    {f.attachmentUrl && (
                      <a href={f.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                        Visualizar <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {!readOnly && (
                      <button type="button" onClick={() => mut({ attachmentName: null, attachmentUrl: null, attachmentKey: null, attachmentSize: null })} className="ml-auto text-red-600 hover:underline">
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">Nenhum arquivo anexado.</div>
              )}
              {!readOnly && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={async (e) => {
                      const fl = e.target.files?.[0];
                      if (!fl) return;
                      setUploading(true);
                      toast('Enviando anexo para o Cloudflare R2...', 'info');
                      try {
                        const res = await complianceStorage.uploadFile(clientId, fl, 'documents');
                        mut({
                          attachmentName: fl.name,
                          attachmentUrl: res.url || res.proxyUrl,
                          attachmentKey: res.key,
                          attachmentSize: res.size
                        });
                        toast('Arquivo salvo no R2 com sucesso!', 'success');
                      } catch {
                        toast('Erro ao enviar anexo para o R2', 'error');
                      } finally {
                        setUploading(false);
                        e.target.value = '';
                      }
                    }}
                  />
                  <Button size="sm" variant="outline" className="w-full" disabled={uploading} loading={uploading} onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Enviando...' : (f.attachmentName ? 'Substituir Anexo' : 'Anexar Arquivo')}
                  </Button>
                </>
              )}
            </Card>
          </div>
        </div>
      ) : (
        <Card className="mx-auto max-w-3xl p-8 print:border-0 print:shadow-none">
          <HeaderPreview t={t} logo={d.company.logoDocs} company={d.company.name} />
          <div className="mt-2 grid grid-cols-4 gap-2 border-b pb-2 text-[10px] text-slate-500"><span>Versão: {doc.version}</span><span>Emissão: {fmtDate(doc.createdAt)}</span><span>Elaborado: {d.company.elaborator.name || '—'}</span><span>Aprovado: {doc.status === 'Publicado' ? d.company.approver.name || '—' : 'Pendente'}</span></div>
          <h1 className="mb-4 mt-5 text-center text-lg font-bold">{f.title}</h1>
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{f.content || <i className="text-slate-400">Documento sem conteúdo.</i>}</div>
        </Card>
      )}

      <Modal open={sendOpen} onClose={() => setSendOpen(false)} title="Enviar para aprovação" width="max-w-md"
        footer={<><Button variant="outline" onClick={() => setSendOpen(false)}>Cancelar</Button><Button disabled={!flows.length} onClick={() => { mut({ status: 'Em Aprovação' }); log('Documentos', 'Documento enviado para aprovação'); toast('Documento enviado para aprovação'); setSendOpen(false); }}><Send className="h-4 w-4" />Enviar</Button></>}>
        {flows.length === 0 ? <p className="text-sm text-slate-600">Nenhum fluxo de aprovação configurado. <button onClick={() => nav('/approval-flows')} className="font-semibold text-blue-700 hover:underline">Configure um fluxo</button> antes de enviar.</p> : (
          <Field label="Fluxo de aprovação">
            <select className="input" value={flowId} onChange={e => setFlowId(e.target.value)}>{flows.map(fl => <option key={fl.id} value={fl.id}>{fl.name} ({fl.steps.length} etapas)</option>)}</select>
            <div className="mt-3 space-y-1">{flows.find(fl => fl.id === flowId)?.steps.map((s, i) => <div key={s.id} className="flex items-center gap-2 text-xs text-slate-600"><GitBranch className="h-3 w-3" />{i + 1}. {s.name} — {userById(d, s.approverId)?.name ?? 'sem aprovador'}</div>)}</div>
          </Field>
        )}
      </Modal>
      <Confirm open={del} onClose={() => setDel(false)} danger confirmLabel="Excluir" title="Excluir documento?" message={<>O documento <b>{doc.code} — {doc.title}</b> será excluído permanentemente.</>}
        onConfirm={() => { update(x => { x.documents = x.documents.filter(y => y.id !== doc.id); }); log('Documentos', 'Documento excluído'); toast('Documento excluído'); nav('/documents?tab=meus'); }} />
    </div>
  );
}
