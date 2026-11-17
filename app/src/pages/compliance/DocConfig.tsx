import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, FileText, Image, Eye, Upload, SlidersHorizontal, Clock, Palette, LayoutList, CheckCircle2, Lock, GripVertical, Info, Plus, Trash2, ChevronDown } from 'lucide-react';
import { useStore, useData, uid } from '@/store/complianceStore';
import { Button, Card, cx, Field, Icon, Modal, Toggle } from '@/components/compliance/ui';
import type { DocType, EvidenceModel } from '@/types/compliance';

export const DEFAULT_DOC_SECTIONS = [
  { name: 'Painel de controle (código, versão, aprovação)', on: true, locked: true },
  { name: 'Histórico de revisões', on: true, locked: true },
  { name: 'Objetivo', on: true },
  { name: 'Abrangência', on: true },
  { name: 'Responsabilidades', on: true },
  { name: 'Diretrizes / Conteúdo Principal', on: true },
  { name: 'Documentos Relacionados', on: true },
  { name: 'Vigência e Revisão', on: true },
  { name: 'Assinaturas de Aprovação', on: true },
];

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b', '#0f172a'];
const fmtCode = (t: DocType, n = t.seq) => t.numbering === '3' ? `${t.prefix}-${String(n).padStart(3, '0')}` : t.numbering === '4' ? `${t.prefix}-${String(n).padStart(4, '0')}` : `${t.prefix}-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`;
export { fmtCode };

function normalizeDocTypes(list: DocType[] = []): DocType[] {
  return list.map(dt => ({
    ...dt,
    sections: Array.isArray(dt.sections) && dt.sections.length > 0 ? dt.sections : DEFAULT_DOC_SECTIONS.map(s => ({ ...s })),
    numbering: dt.numbering || '3',
    validityMonths: dt.validityMonths || 12,
    color: dt.color || '#6366f1',
  }));
}

export default function DocConfig() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<'types' | 'evidence'>('types');
  const [sel, setSel] = useState<string | undefined>(() => d?.docTypes?.[0]?.id);
  const [draft, setDraft] = useState<DocType[]>(() => normalizeDocTypes(d?.docTypes));
  const [preview, setPreview] = useState(false);
  const [newModel, setNewModel] = useState<Partial<EvidenceModel> | null>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const tplRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (d?.docTypes && d.docTypes.length > 0) {
      setDraft(normalizeDocTypes(d.docTypes));
      if (!sel) setSel(d.docTypes[0].id);
    }
  }, [d?.docTypes, sel]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(normalizeDocTypes(d?.docTypes));
  const t = draft.find(x => x.id === sel) ?? draft[0];

  if (!t) {
    return (
      <div className="mx-auto max-w-[1120px] px-6 py-12 text-center text-slate-500">
        Carregando configurações de documentos do SGI...
      </div>
    );
  }

  const currentSections = Array.isArray(t.sections) && t.sections.length > 0 ? t.sections : DEFAULT_DOC_SECTIONS;

  const set = (patch: Partial<DocType>) => setDraft(ds => ds.map(x => (x.id === t.id ? {
    ...x,
    sections: currentSections,
    ...patch,
    validated: patch.validated ?? (x.validated && !Object.keys(patch).some(k => ['prefix', 'numbering', 'sections'].includes(k)) ? x.validated : false)
  } : x)));

  const allValid = draft.length > 0 && draft.every(x => x.validated);

  const save = () => {
    if (draft.some(x => !/^[A-Z]{1,6}$/.test(x.prefix))) { toast('Prefixos devem ter de 1 a 6 letras maiúsculas', 'error'); return; }
    const dup = draft.find((x, i) => draft.findIndex(y => y.prefix === x.prefix) !== i);
    if (dup) { toast(`O prefixo ${dup.prefix} está duplicado`, 'error'); return; }
    update(x => {
      x.docTypes = draft;
      const st = x.journey.find(s => s.id === 3);
      if (st) {
        st.checklist[1].done = true;
        st.checklist[2].done = draft.every(y => y.validated);
        st.checklist[0].done = !!x.company?.logoDocs;
        st.completed = st.checklist.every(c => c.done);
      }
    });
    log('Config. Documentos', 'Configuração salva'); toast('Configuração de documentos salva');
  };

  const onLogo = (f: File) => {
    if (f.size > 512 * 1024) { toast('A logo deve ter no máximo 512 KB', 'error'); return; }
    const r = new FileReader(); r.onload = () => { update(x => { if (x.company) x.company.logoDocs = String(r.result); }); toast('Logo atualizada'); }; r.readAsDataURL(f);
  };

  return (
    <div className="mx-auto max-w-[1120px] px-6 py-6">
      <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[15px]"><button onClick={() => nav('/settings')} className="text-slate-500 hover:underline">Perfil da Empresa</button><ChevronRight className="h-4 w-4 text-slate-400" /><b>Configuração de Documentos</b></div>
          <p className="text-xs text-slate-500">Define prefixo, numeração, validade, templates e modelos de evidência do SGI</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cx('rounded-full border px-2.5 py-1 text-[11px] font-semibold', allValid ? 'border-green-200 bg-green-50 text-green-700' : 'border-amber-200 bg-amber-50 text-amber-700')}>{allValid ? `✓ Todos os ${draft.length} tipos validados` : `${draft.filter(x => x.validated).length}/${draft.length} tipos validados`}</span>
          <Button variant="outline" size="lg" onClick={() => setPreview(true)}><Eye className="h-4 w-4" />Prévia</Button>
          <Button size="lg" disabled={!dirty} onClick={save} className={cx(!dirty && '!bg-violet-300')}>{dirty ? 'Salvar' : 'Salvo ✓'}</Button>
        </div>
      </div>
      <div className="mb-5 mt-4 flex gap-2 border-b border-slate-200">
        {([['types', 'Tipos de Documento', FileText], ['evidence', 'Modelos de Evidência', Image]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[15px]', tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600')}><I className="h-4 w-4" />{l}</button>
        ))}
      </div>

      {tab === 'types' ? (
        <>
          <Card className="mb-5 flex items-center gap-4 p-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50">{d?.company?.logoDocs ? <img src={d.company.logoDocs} className="max-h-10 max-w-12 object-contain" /> : <Image className="h-5 w-5 text-slate-300" />}</div>
            <div className="flex-1"><div className="font-semibold">Logo da empresa</div><div className="text-xs text-slate-500">Aparece no cabeçalho de todos os documentos. PNG, SVG ou JPG · máx. 512 KB</div></div>
            {d?.company?.logoDocs && <button onClick={() => update(x => { if (x.company) x.company.logoDocs = null; })} className="text-xs text-slate-400 hover:text-red-600">remover</button>}
            <Button variant="outline" size="sm" className="text-blue-700" onClick={() => logoRef.current?.click()}><Upload className="h-3.5 w-3.5" />{d?.company?.logoDocs ? 'Trocar logo' : 'Enviar logo'}</Button>
            <input ref={logoRef} type="file" accept=".png,.svg,.jpg,.jpeg" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) onLogo(f); e.target.value = ''; }} />
          </Card>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[210px_1fr_210px]">
            <Card className="h-fit overflow-hidden">
              <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold uppercase text-slate-500">Tipos de documento</div>
              {draft.map(x => (
                <button key={x.id} onClick={() => setSel(x.id)} className={cx('flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3 text-left', x.id === t.id ? 'border-r-2 border-r-violet-600 bg-violet-50/50' : 'hover:bg-slate-50')}>
                  <span className="text-base">{x.icon}</span>
                  <div className="min-w-0 flex-1"><div className={cx('truncate text-sm font-medium', x.id === t.id ? 'text-violet-700' : 'text-slate-800')}>{x.name}</div><div className="font-mono text-[10px] text-slate-400">{x.prefix}-###</div></div>
                  {x.validated ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <span className="h-4 w-4 rounded-full border-2 border-amber-300" />}
                </button>
              ))}
            </Card>
            <div className="space-y-4">
              <Card className="p-6">
                <div className="mb-4 flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4 text-violet-600" />Nomenclatura e Numeração</div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Prefixo do código" hint="Máximo 6 caracteres, maiúsculas"><input className="input font-mono" maxLength={6} value={t.prefix} onChange={e => set({ prefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} /></Field>
                  <Field label="Formato de numeração">
                    <select className="input" value={t.numbering} onChange={e => set({ numbering: e.target.value as DocType['numbering'] })}>
                      <option value="3">Sequencial 3 dígitos — {t.prefix}-001</option><option value="4">Sequencial 4 dígitos — {t.prefix}-0001</option><option value="ano">Ano + sequencial — {t.prefix}-{new Date().getFullYear()}-001</option>
                    </select>
                  </Field>
                </div>
                <div className="mt-4 flex items-center justify-between rounded-lg bg-indigo-50/60 px-4 py-3 text-sm"><span className="text-slate-600">Próximo documento será nomeado: <b className="ml-2 font-mono text-indigo-700">{fmtCode(t)}</b></span><span className="text-xs text-slate-400">Sequência atual: #{t.seq}</span></div>
              </Card>
              <Card className="p-6">
                <div className="mb-4 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 text-violet-600" />Validade e Revisão Padrão</div>
                <div className="flex items-start gap-6">
                  <Field label="Validade padrão"><select className="input w-52" value={t.validityMonths} onChange={e => set({ validityMonths: Number(e.target.value) })}>{[6, 12, 24, 36].map(m => <option key={m} value={m}>{m} meses{m === 12 ? ' (1 ano)' : m === 24 ? ' (2 anos)' : m === 36 ? ' (3 anos)' : ''}</option>)}</select></Field>
                  <p className="mt-7 text-xs text-slate-400">A data de "Próxima Revisão" no cabeçalho do documento será calculada automaticamente a partir da data de emissão.</p>
                </div>
              </Card>
              <Card className="p-6">
                <div className="mb-4 flex items-center gap-2 font-semibold"><Palette className="h-4 w-4 text-violet-600" />Cor de Destaque</div>
                <div className="flex items-center gap-2">
                  {COLORS.map(c => <button key={c} onClick={() => set({ color: c, validated: t.validated })} className={cx('h-8 w-8 rounded-lg', t.color === c && 'ring-2 ring-slate-900 ring-offset-2')} style={{ background: c }} />)}
                  <label className="ml-6 flex items-center gap-2 font-mono text-xs text-slate-600"><input type="color" value={t.color} onChange={e => set({ color: e.target.value, validated: t.validated })} className="h-5 w-5 cursor-pointer rounded border-0 p-0" />{t.color}</label>
                </div>
                <p className="mt-3 text-xs text-slate-400">Usada no cabeçalho, bordas e badges do PDF gerado para este tipo de documento.</p>
              </Card>
              <Card className="p-6">
                <div className="mb-1 flex items-center gap-2 font-semibold"><LayoutList className="h-4 w-4 text-violet-600" />Seções do documento</div>
                <p className="mb-3 text-xs text-slate-400">Seções com <Lock className="inline h-3 w-3" /> são obrigatórias — exigência normativa.</p>
                <div className="space-y-1.5">
                  {currentSections.map((s, i) => (
                    <div key={s.name} className={cx('flex items-center gap-3 rounded-lg border px-3 py-2 text-sm', s.locked ? 'border-slate-100 bg-slate-50 text-slate-400' : 'border-slate-200')}>
                      {s.locked ? <Lock className="h-3.5 w-3.5" /> : <GripVertical className="h-3.5 w-3.5 text-slate-300" />}
                      {!s.locked && <input type="checkbox" checked={s.on} onChange={e => set({ sections: currentSections.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)) })} className="h-4 w-4 accent-blue-600" />}
                      <span className="flex-1">{s.name}</span>
                      {!s.locked && i > 2 && <button onClick={() => { const arr = [...currentSections]; [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; set({ sections: arr }); }} className="text-slate-300 hover:text-slate-600" title="Mover para cima"><ChevronDown className="h-3.5 w-3.5 rotate-180" /></button>}
                    </div>
                  ))}
                </div>
              </Card>
              <Card className={cx('flex items-center gap-3 p-4', t.validated ? 'border-green-200 bg-green-50/50' : 'border-amber-200 bg-amber-50/50')}>
                {t.validated ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <Info className="h-5 w-5 text-amber-600" />}
                <div className="flex-1"><div className={cx('text-sm font-semibold', t.validated ? 'text-green-800' : 'text-amber-800')}>{t.validated ? 'Tipo validado' : 'Tipo pendente de validação'}</div><div className="text-xs text-slate-500">{t.validated ? `${t.name} está configurado e validado para uso no SGI.` : 'Revise as configurações acima e clique em validar.'}</div></div>
                {t.validated ? <span className="rounded-md border border-green-300 px-3 py-1.5 text-xs text-green-700">✓ Validado</span> : <Button size="sm" variant="success" onClick={() => set({ validated: true })}>Validar tipo</Button>}
              </Card>
              <Card className="p-6">
                <div className="mb-1 flex items-center gap-2 font-semibold"><Upload className="h-4 w-4 text-violet-600" />Template Personalizado (opcional)</div>
                <p className="mb-3 text-xs text-slate-500">Faça upload do seu modelo em <code className="rounded bg-slate-100 px-1">.docx</code>. A Logan Compliance usará a estrutura como base para geração via IA, mantendo sua identidade visual.</p>
                <button onClick={() => tplRef.current?.click()} className="flex w-full items-center gap-3 rounded-lg border-2 border-dashed border-slate-200 px-4 py-4 text-left hover:border-violet-300">
                  <Upload className="h-4 w-4 text-slate-400" /><div><div className="text-sm font-medium">Fazer upload do modelo para {t.name}</div><div className="text-[11px] text-slate-400">.docx · máx. 5 MB</div></div>
                </button>
                <input ref={tplRef} type="file" accept=".docx" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { if (f.size > 5 * 1024 * 1024) toast('O modelo deve ter no máximo 5 MB', 'error'); else toast(`Modelo "${f.name}" anexado a ${t.name}`); } e.target.value = ''; }} />
              </Card>
            </div>
            <div className="space-y-3">
              <Card className="overflow-hidden">
                <div className="border-b border-slate-100 px-3 py-2.5 text-[10px] font-bold uppercase text-slate-500">Prévia do cabeçalho</div>
                <div className="p-3"><HeaderPreview t={t} logo={d?.company?.logoDocs ?? null} company={d?.company?.name ?? 'Sua empresa'} small /></div>
              </Card>
              <Card className="p-3"><div className="text-[11px] text-slate-500">Próximo código:</div><div className="mt-1 font-mono text-xs text-indigo-700">{fmtCode(t)}</div></Card>
              <Card className="p-3"><div className="text-[11px] text-slate-500">Validade:</div><div className="mt-1 text-sm font-semibold">{t.validityMonths} meses</div></Card>
            </div>
          </div>
        </>
      ) : (
        <div className="mx-auto max-w-[1100px]">
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><Info className="h-4 w-4" />Os modelos são exibidos ao colaborador quando ele envia uma evidência na Bancada de Trabalho. Modelos padrão não podem ser excluídos, apenas desativados.</div>
          <div className="mb-3 flex items-center justify-between"><span className="text-sm font-bold uppercase text-slate-600">{(d?.evidenceModels ?? []).length} modelos · {(d?.evidenceModels ?? []).filter(m => m.active).length} ativos</span><Button onClick={() => setNewModel({ name: '', category: 'Registro Visual', norms: [] })}><Plus className="h-4 w-4" />Novo modelo</Button></div>
          <div className="space-y-2">
            {(d?.evidenceModels ?? []).map(m => (
              <Card key={m.id} className="flex items-center gap-4 px-5 py-4">
                <GripVertical className="h-4 w-4 text-slate-300" />
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-500"><Icon name={m.icon} className="h-4 w-4" /></span>
                <div className="flex-1"><div className="flex items-center gap-2 text-sm font-semibold">{m.name}{m.isDefault && <span className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-400">padrão</span>}</div><div className="text-[11px] text-slate-400">{[m.category, ...m.norms].join(' · ')}</div></div>
                {!m.isDefault && <button onClick={() => { update(x => { x.evidenceModels = (x.evidenceModels ?? []).filter(y => y.id !== m.id); }); toast('Modelo excluído'); }} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                <Toggle on={m.active} onChange={v => update(x => { const item = (x.evidenceModels ?? []).find(y => y.id === m.id); if (item) item.active = v; })} />
              </Card>
            ))}
          </div>
        </div>
      )}

      <Modal open={preview} onClose={() => setPreview(false)} title={`Prévia — ${t.name}`} width="max-w-3xl" footer={<Button onClick={() => setPreview(false)}>Fechar</Button>}>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-inner">
          <HeaderPreview t={t} logo={d?.company?.logoDocs ?? null} company={d?.company?.name ?? 'Sua empresa'} />
          <div className="mt-6 space-y-4">
            {currentSections.filter(s => s.on).map((s, i) => (
              <div key={s.name}><div className="mb-1 text-sm font-bold" style={{ color: t.color }}>{i + 1}. {s.name}</div><div className="h-2 w-full rounded bg-slate-100" /><div className="mt-1 h-2 w-3/4 rounded bg-slate-100" /></div>
            ))}
          </div>
        </div>
      </Modal>
      <Modal open={!!newModel} onClose={() => setNewModel(null)} title="Novo modelo de evidência"
        footer={<><Button variant="outline" onClick={() => setNewModel(null)}>Cancelar</Button><Button disabled={!newModel?.name?.trim()} onClick={() => { update(x => { if (!x.evidenceModels) x.evidenceModels = []; x.evidenceModels.push({ id: uid('em'), name: newModel!.name!.trim(), category: newModel!.category ?? 'Registro Visual', norms: newModel!.norms ?? [], icon: 'FileCheck', active: true, isDefault: false }); }); log('Config. Documentos', 'Modelo de evidência criado'); toast('Modelo criado'); setNewModel(null); }}>Criar modelo</Button></>}>
        {newModel && <div className="space-y-4">
          <Field label="Nome" required><input className="input" value={newModel.name} onChange={e => setNewModel({ ...newModel, name: e.target.value })} placeholder="Ex: Registro de Calibração" /></Field>
          <Field label="Categoria"><select className="input" value={newModel.category} onChange={e => setNewModel({ ...newModel, category: e.target.value })}>{['Registro Visual', 'Registro de Decisão', 'Verificação', 'Análise', 'Declaração'].map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Normas aplicáveis"><div className="flex flex-wrap gap-2">{['ISO 9001', 'ISO 14001', 'ISO 27001', 'ISO 27701'].map(n => <label key={n} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"><input type="checkbox" className="accent-blue-600" checked={newModel.norms?.includes(n)} onChange={e => setNewModel({ ...newModel, norms: e.target.checked ? [...(newModel.norms ?? []), n] : (newModel.norms ?? []).filter(x => x !== n) })} />{n}</label>)}</div></Field>
        </div>}
      </Modal>
    </div>
  );
}

export function HeaderPreview({ t, logo, company, small }: { t: DocType; logo: string | null; company: string; small?: boolean }) {
  return (
    <div className={cx('rounded border bg-white', small ? 'p-2 text-[7px]' : 'p-3 text-xs')} style={{ borderColor: t.color }}>
      <div className="flex items-stretch border-b-2 pb-1.5" style={{ borderColor: t.color }}>
        <div className={cx('flex items-center justify-center border-r pr-2', small ? 'w-10' : 'w-28')}>{logo ? <img src={logo} className={small ? 'max-h-4' : 'max-h-8'} /> : <span className="text-slate-300">logo</span>}</div>
        <div className="flex-1 text-center"><div className="uppercase text-slate-400">{small ? 'Sua empresa' : company}</div><div className="font-bold text-slate-800">{t.name}</div></div>
        <div className={cx('border-l pl-2 text-center', small ? 'w-10' : 'w-28')}><div className="text-slate-400">CÓDIGO</div><div className="font-mono font-bold" style={{ color: t.color }}>{fmtCode(t)}</div></div>
      </div>
      {small && <div className="mt-2 space-y-1"><div className="h-1 w-full rounded bg-slate-100" /><div className="h-1 w-4/5 rounded bg-slate-100" /><div className="h-1 w-3/5 rounded bg-slate-100" /><div className="mt-3 h-1 w-full rounded bg-slate-100" /><div className="h-1 w-4/5 rounded bg-slate-100" /></div>}
      <div className={cx('flex justify-between border-t pt-1 text-slate-400', small ? 'mt-3' : 'mt-2')}><span>{fmtCode(t)} · v1</span><span>Logan Compliance</span></div>
    </div>
  );
}
