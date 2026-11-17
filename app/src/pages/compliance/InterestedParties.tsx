import { useState } from 'react';
import { Users as UsersIcon, Sparkles, Plus, User as UserIcon, Pencil, Search, Building2, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { useStore, useData, userById, uid, fmtDate, todayISO, addDays, activeNormDefs } from '@/store/complianceStore';
import { AiSuggest, Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { AssignModal } from '@/components/compliance/Assign';
import type { InterestedParty } from '@/types/compliance';
import { generateFieldText, generateJson } from '@/lib/complianceAi';

const FREQ: Record<string, number> = { Mensal: 30, Trimestral: 90, Semestral: 180, Anual: 365 };
const empty = (): InterestedParty => ({ id: '', name: '', type: 'Externa', description: '', needs: '', expectations: '', requirements: '', frequency: '', nextReview: null });
const SUGGEST: Omit<InterestedParty, 'id' | 'nextReview'>[] = [
  { name: 'Clientes', type: 'Externa', description: 'Organizações que contratam os serviços da empresa.', needs: 'Serviços entregues no prazo, com qualidade e segurança da informação.', expectations: 'Atendimento ágil, transparência e melhoria contínua.', requirements: 'Contratos, SLAs, ISO 9001 §8.2, LGPD', frequency: 'Semestral' },
  { name: 'Colaboradores', type: 'Interna', description: 'Funcionários e prestadores alocados nas operações.', needs: 'Ambiente seguro, treinamento e clareza de responsabilidades.', expectations: 'Reconhecimento, desenvolvimento profissional e comunicação aberta.', requirements: 'CLT, ISO 9001 §7.2/§7.3, políticas internas', frequency: 'Anual' },
  { name: 'Alta Direção / Sócios', type: 'Interna', description: 'Responsáveis pela estratégia e resultados da organização.', needs: 'Resultados financeiros, conformidade e gestão de riscos.', expectations: 'Crescimento sustentável e certificação ISO.', requirements: 'ISO 9001 §5.1, objetivos estratégicos', frequency: 'Trimestral' },
  { name: 'Fornecedores', type: 'Externa', description: 'Empresas que fornecem produtos e serviços críticos.', needs: 'Pagamentos em dia e requisitos claros.', expectations: 'Parceria de longo prazo.', requirements: 'ISO 9001 §8.4, contratos e DPAs', frequency: 'Anual' },
  { name: 'Órgãos Reguladores (ANPD)', type: 'Externa', description: 'Autoridades que fiscalizam o tratamento de dados pessoais.', needs: 'Cumprimento da LGPD e comunicação de incidentes.', expectations: 'Transparência e responsabilização.', requirements: 'LGPD, ISO 27701', frequency: 'Anual' },
];

export default function InterestedParties() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [q, setQ] = useState(''); const [type, setType] = useState<'Todas' | 'Interna' | 'Externa'>('Todas');
  const [f, setF] = useState<InterestedParty | null>(null);
  const [owner, setOwner] = useState(false);
  const [del, setDel] = useState<InterestedParty | null>(null);
  const [ai, setAi] = useState(false); const [aiLoading, setAiLoading] = useState(false);
  const [fieldLoading, setFieldLoading] = useState<string | null>(null);
  const list = d.interestedParties.filter(p => (type === 'Todas' || p.type === type) && (!q || `${p.name} ${p.description} ${p.needs}`.toLowerCase().includes(q.toLowerCase())));
  const ownerU = userById(d, d.ipOwner.userId);
  const normsLabel = activeNormDefs(d).map(n => `${n.name} §${n.code === '27701' ? '5.2.2' : '4.2'}`).join(' / ');

  const save = () => {
    if (!f?.name.trim()) return;
    const next = f.frequency ? (f.nextReview ?? addDays(todayISO(), FREQ[f.frequency])) : null;
    update(x => { const item = { ...f, name: f.name.trim(), nextReview: next }; if (f.id) x.interestedParties = x.interestedParties.map(p => (p.id === f.id ? item : p)); else x.interestedParties.push({ ...item, id: uid('ip') }); });
    log('Partes Interessadas', f.id ? 'Parte atualizada' : 'Parte cadastrada'); toast(f.id ? 'Parte interessada atualizada' : 'Parte interessada cadastrada'); setF(null);
  };
  const FIELD_AI: Record<'description' | 'needs' | 'expectations' | 'requirements', { label: string; instruction: string; tokens: number }> = {
    description: { label: 'Descrição', instruction: 'Descreva em uma única frase (máx. 200 caracteres) quem é esta parte interessada para a organização.', tokens: 200 },
    needs: { label: 'Necessidades', instruction: 'Liste em 2 a 4 frases curtas (máx. 400 caracteres, texto corrido) as necessidades desta parte interessada em relação à organização (ISO 9001 §4.2).', tokens: 350 },
    expectations: { label: 'Expectativas', instruction: 'Liste em 2 a 4 frases curtas (máx. 400 caracteres, texto corrido) as expectativas desta parte interessada em relação à organização (ISO 9001 §4.2).', tokens: 350 },
    requirements: { label: 'Requisitos relevantes', instruction: 'Liste em uma única linha, separados por vírgula (máx. 200 caracteres), os requisitos relevantes: cláusulas das normas ativas, leis e obrigações contratuais aplicáveis a esta parte interessada.', tokens: 200 },
  };
  const fieldAi = async (k: 'description' | 'needs' | 'expectations' | 'requirements') => {
    if (!f?.name.trim()) { toast('Informe o nome primeiro', 'info'); return; }
    const cur = f;
    const match = SUGGEST.find(s => s.name.toLowerCase().includes(cur.name.toLowerCase().split(' ')[0]));
    const gen = { description: `${cur.name}: parte ${cur.type.toLowerCase()} relevante para o sistema de gestão de ${d.company.name || 'a organização'}.`, needs: `Que a organização atenda aos requisitos acordados e comunique mudanças relevantes para ${cur.name.toLowerCase()}.`, expectations: 'Relacionamento transparente, cumprimento de prazos e melhoria contínua.', requirements: activeNormDefs(d).map(n => `${n.name} §4.2`).join(', ') || 'Requisitos legais aplicáveis' };
    const cfg = FIELD_AI[k];
    setFieldLoading(k);
    try {
      const ctx = [
        `Parte interessada: "${cur.name.trim()}" (${cur.type})`,
        `Empresa: ${d.company.name || 'Organização'}`,
        d.company.segment && `Segmento: ${d.company.segment}`,
        activeNormDefs(d).length > 0 && `Normas ativas: ${activeNormDefs(d).map(n => n.name).join(', ')}`,
        cur.description && k !== 'description' && `Descrição: ${cur.description}`,
        cur.needs && k !== 'needs' && `Necessidades: ${cur.needs}`,
        cur.expectations && k !== 'expectations' && `Expectativas: ${cur.expectations}`,
        `Campo a preencher: ${cfg.label}`,
      ].filter(Boolean).join('\n');
      const text = await generateFieldText(ctx, cfg.instruction, cfg.tokens);
      setF(x => (x ? { ...x, [k]: text } : x));
      toast(`${cfg.label} gerada pela IA`);
    } catch {
      setF(x => (x ? { ...x, [k]: match ? match[k] : gen[k] } : x));
      toast('IA indisponível no momento — aplicada sugestão padrão', 'info');
    } finally {
      setFieldLoading(null);
    }
  };

  const suggestPartiesWithAi = async () => {
    setAiLoading(true);
    const existing = new Set(d.interestedParties.map(p => p.name.toLowerCase().trim()));
    let add: Omit<InterestedParty, 'id' | 'nextReview'>[] = [];
    let fromAi = false;
    try {
      const raw = await generateJson<Omit<InterestedParty, 'id' | 'nextReview'>[]>(
        [
          `Empresa: ${d.company.name || 'Organização'}`,
          `Segmento: ${d.company.segment || 'Geral'}`,
          `Porte: ${d.company.size || 'Não informado'}`,
          `Escopo do SGI: ${(d.company.scope || 'Sistema de Gestão Integrado').slice(0, 600)}`,
          `Normas ativas: ${activeNormDefs(d).map(n => n.name).join(', ') || 'ISO 9001'}`,
          `Partes já cadastradas (NÃO repetir): ${Array.from(existing).join(', ') || 'nenhuma'}`,
        ].join('\n'),
        'Sugira 5 partes interessadas (stakeholders internos e externos) relevantes para esta empresa segundo a cláusula 4.2 da ISO. Retorne um array JSON onde cada item possui exatamente as chaves: "name" (string curta), "type" ("Interna" ou "Externa"), "description" (1 frase), "needs" (1 frase), "expectations" (1 frase), "requirements" (cláusulas ISO/leis aplicáveis) e "frequency" ("Mensal", "Trimestral", "Semestral" ou "Anual"). Não inclua partes já cadastradas.',
        1200,
      );
      if (Array.isArray(raw)) {
        const seen = new Set(existing);
        add = raw
          .filter(it => typeof it?.name === 'string' && it.name.trim() && !seen.has(it.name.trim().toLowerCase()))
          .map(it => {
            const name = it.name.trim();
            seen.add(name.toLowerCase());
            return {
              name,
              type: it.type === 'Interna' ? 'Interna' : 'Externa',
              description: typeof it.description === 'string' ? it.description.trim() : '',
              needs: typeof it.needs === 'string' ? it.needs.trim() : '',
              expectations: typeof it.expectations === 'string' ? it.expectations.trim() : '',
              requirements: typeof it.requirements === 'string' ? it.requirements.trim() : '',
              frequency: FREQ[it.frequency] ? it.frequency : 'Anual',
            };
          });
      }
      if (!add.length) throw new Error('Sem sugestões válidas');
      fromAi = true;
    } catch {
      add = SUGGEST.filter(s => !existing.has(s.name.toLowerCase()));
    } finally {
      if (add.length) {
        update(x => {
          add.forEach(s => x.interestedParties.push({ ...s, id: uid('ip'), nextReview: addDays(todayISO(), FREQ[s.frequency] || 365) }));
        });
        log('Partes Interessadas', `Partes sugeridas por IA (${add.length})`);
      }
      toast(
        add.length
          ? fromAi
            ? `${add.length} partes interessadas geradas pela IA`
            : `IA indisponível — ${add.length} sugestões padrão adicionadas`
          : 'Todas as sugestões já estão cadastradas',
        add.length ? (fromAi ? 'success' : 'info') : 'info',
      );
      setAiLoading(false);
      setAi(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6">
      <div className="mb-5 flex items-start justify-between">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><UsersIcon className="h-5 w-5" /></span><div><h1 className="text-xl font-bold">Partes Interessadas</h1><p className="text-sm text-slate-500">{d.interestedParties.filter(p => p.type === 'Interna').length} internas · {d.interestedParties.filter(p => p.type === 'Externa').length} externas{normsLabel && ` · ${normsLabel}`}</p></div></div>
        <div className="flex gap-2"><Button variant="ai" size="lg" onClick={() => setAi(true)}><Sparkles className="h-4 w-4" />Sugerir partes com IA</Button><Button size="lg" onClick={() => setF(empty())}><Plus className="h-4 w-4" />Nova Parte</Button></div>
      </div>
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm"><UserIcon className="mt-0.5 h-4 w-4 text-blue-600" /><div className="flex-1"><div><b>Responsável pelo cadastro:</b> {ownerU ? <span className="font-semibold text-blue-700">{ownerU.name}</span> : <i className="text-slate-400">Não atribuído</i>}</div>{ownerU && <div className="mt-1 text-xs text-slate-500">Atribuído em: <b className="text-slate-700">{fmtDate(d.ipOwner.assignedAt)}</b>&nbsp;&nbsp;&nbsp; Prazo: <b className="text-slate-700">{fmtDate(d.ipOwner.due)}</b></div>}</div><Button variant="outline" size="sm" onClick={() => setOwner(true)}><Pencil className="h-3.5 w-3.5" />Alterar</Button></div>
      <div className="mb-6 flex gap-2">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar por nome, descrição ou necessidades..." value={q} onChange={e => setQ(e.target.value)} /></div>
        {(['Todas', 'Interna', 'Externa'] as const).map(t => <button key={t} onClick={() => setType(t)} className={cx('flex items-center gap-2 rounded-lg border px-4 text-sm font-medium', type === t ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-700')}>{t === 'Interna' && <UserIcon className="h-4 w-4" />}{t === 'Externa' && <Building2 className="h-4 w-4" />}{t === 'Todas' ? 'Todas' : `${t}s`}</button>)}
      </div>
      {d.interestedParties.length === 0 ? (
        <div className="py-14 text-center"><UsersIcon className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="text-slate-400">Nenhuma parte interessada cadastrada.</p><Button variant="outline" className="mt-4 text-slate-500" onClick={() => setF(empty())}>Cadastrar primeira</Button></div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map(p => (
            <Card key={p.id} className="p-5">
              <div className="flex items-start justify-between"><div className="flex items-center gap-2"><span className="font-semibold">{p.name}</span><Badge color={p.type === 'Interna' ? 'blue' : 'purple'}>{p.type}</Badge></div><div className="flex gap-2"><button onClick={() => setF({ ...p })} className="text-slate-400 hover:text-blue-600"><Pencil className="h-4 w-4" /></button><button onClick={() => setDel(p)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div></div>
              <p className="mt-1 text-xs text-slate-500">{p.description}</p>
              <div className="mt-3 space-y-1.5 text-xs"><div><b className="text-slate-700">Necessidades:</b> <span className="text-slate-600">{p.needs || '—'}</span></div><div><b className="text-slate-700">Expectativas:</b> <span className="text-slate-600">{p.expectations || '—'}</span></div><div><b className="text-slate-700">Requisitos:</b> <span className="text-slate-600">{p.requirements || '—'}</span></div></div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500"><span>{p.frequency ? `Revisão ${p.frequency.toLowerCase()} · próxima ${fmtDate(p.nextReview)}` : 'Sem frequência de revisão'}</span>{p.frequency && <button onClick={() => { update(x => { x.interestedParties.find(y => y.id === p.id)!.nextReview = addDays(todayISO(), FREQ[p.frequency]); }); log('Partes Interessadas', 'Parte revisada'); toast('Revisão registrada'); }} className="flex items-center gap-1 font-medium text-blue-600"><RefreshCw className="h-3 w-3" />Revisar</button>}</div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Editar Parte Interessada' : 'Nova Parte Interessada'} footer={<><Button variant="outline" onClick={() => setF(null)}>Cancelar</Button><Button disabled={!f?.name.trim()} onClick={save}>{f?.id ? 'Salvar' : 'Cadastrar'}</Button></>}>
        {f && <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3"><Field label="Nome" required><input autoFocus className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Ex: Clientes, Funcionários..." /></Field><Field label="Tipo" required><select className="input" value={f.type} onChange={e => setF({ ...f, type: e.target.value as InterestedParty['type'] })}><option>Externa</option><option>Interna</option></select></Field></div>
          <Field label="Descrição" action={<AiSuggest onClick={() => fieldAi('description')} loading={fieldLoading === 'description'} />}><input className="input" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder="Quem são?" /></Field>
          <Field label="Necessidades" action={<AiSuggest onClick={() => fieldAi('needs')} loading={fieldLoading === 'needs'} />}><textarea className="input h-16" value={f.needs} onChange={e => setF({ ...f, needs: e.target.value })} placeholder="O que precisam da organização?" /></Field>
          <Field label="Expectativas" action={<AiSuggest onClick={() => fieldAi('expectations')} loading={fieldLoading === 'expectations'} />}><textarea className="input h-16" value={f.expectations} onChange={e => setF({ ...f, expectations: e.target.value })} placeholder="O que esperam?" /></Field>
          <Field label="Requisitos relevantes" action={<AiSuggest onClick={() => fieldAi('requirements')} loading={fieldLoading === 'requirements'} />}><input className="input" value={f.requirements} onChange={e => setF({ ...f, requirements: e.target.value })} placeholder="Normas, cláusulas ou obrigações aplicáveis" /></Field>
          <Field label="Frequência de revisão" hint='Ao clicar em "Revisar", a próxima data será calculada automaticamente.'><select className="input" value={f.frequency} onChange={e => setF({ ...f, frequency: e.target.value, nextReview: null })}><option value="">Selecione a frequência...</option>{Object.keys(FREQ).map(k => <option key={k}>{k}</option>)}</select></Field>
        </div>}
      </Modal>
      <Modal open={ai} onClose={() => { setAi(false); setAiLoading(false); }} title={<span className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-purple-600" />Sugerir partes com IA</span>} footer={<><Button variant="outline" onClick={() => setAi(false)}>Cancelar</Button><Button variant="ai" loading={aiLoading} onClick={suggestPartiesWithAi}><Sparkles className="h-4 w-4" />Gerar e adicionar</Button></>}>
        <p className="text-sm text-slate-600">A IA sugere os stakeholders típicos do segmento <b>{d.company.segment || 'da sua empresa'}</b>, com necessidades, expectativas e requisitos pré-preenchidos. Você poderá editar cada parte depois.</p>
        {aiLoading && <div className="mt-4 flex items-center gap-2 text-sm text-purple-700"><Loader2 className="h-4 w-4 animate-[spin_1s_linear_infinite]" />Analisando perfil da empresa...</div>}
      </Modal>
      <AssignModal open={owner} onClose={() => setOwner(false)} withDue dueValue={d.ipOwner.due} title="Responsável pelo cadastro de partes interessadas" current={d.ipOwner.userId} onSave={(u, due) => { update(x => { x.ipOwner = { userId: u, assignedAt: u ? todayISO() : null, due }; }); log('Partes Interessadas', 'Responsável alterado'); toast('Responsável atualizado'); }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir parte interessada?" message={<><b>{del?.name}</b> será removida.</>} onConfirm={() => { update(x => { x.interestedParties = x.interestedParties.filter(p => p.id !== del!.id); }); toast('Parte interessada excluída'); }} />
    </div>
  );
}
