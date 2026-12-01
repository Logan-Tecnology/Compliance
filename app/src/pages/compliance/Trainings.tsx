import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GraduationCap, Plus, Search, ChevronRight, ChevronDown, BookOpen, Users as UsersIcon, CheckCircle2, BarChart3, Clock, Pencil, Trash2, Wand2, Save, Link2, Upload, Info } from 'lucide-react';
import { useStore, useData, activeUsers, uid, todayISO } from '@/store/complianceStore';
import { AiSuggest, Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { NORMS } from '@/data/compliance/norms';
import type { Question, Training } from '@/types/compliance';
import { generateFieldText, generateJson } from '@/lib/complianceAi';

export const trainingStats = (t: Training) => {
  const done = t.assignments.filter(a => a.completedAt);
  const avg = done.length ? Math.round(done.reduce((s, a) => s + (a.score ?? 0), 0) / done.length) : 0;
  return { q: t.questions.length, assigned: t.assignments.length, done: done.length, avg };
};
const diffColor = (x: Question['difficulty']) => (x === 'Fácil' ? 'text-green-600' : x === 'Média' ? 'text-orange-500' : 'text-red-600');

const emptyTraining = (): Training => ({ id: '', title: '', normId: null, description: '', objectives: '', material: '', status: 'Rascunho', minScore: 70, maxAttempts: 3, timeLimit: null, perAttempt: null, randomize: true, showAnswers: true, validityMonths: null, notifyDays: 15, approvalMsg: '', failMsg: '', questions: [], assignments: [] });

export default function Trainings() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const sel = sp.get('id');
  const t = d.trainings.find(x => x.id === sel);
  const [edit, setEdit] = useState<Training | null>(null);
  const [assign, setAssign] = useState(false);
  const [qEdit, setQEdit] = useState<Question | null>(null);
  const [del, setDel] = useState(false);
  const [aiQ, setAiQ] = useState(false);
  const [expandedQ, setExpandedQ] = useState<string | null>(null);

  const groups = useMemo(() => {
    const keys = [...NORMS.filter(n => d.trainings.some(x => x.normId === n.id)).sort((a, b) => a.name.localeCompare(b.name)).map(n => ({ key: String(n.id), label: n.name })), { key: 'none', label: 'SEM NORMA' }];
    return keys.map(k => ({ ...k, items: d.trainings.filter(x => (k.key === 'none' ? !x.normId : String(x.normId) === k.key) && (!q || x.title.toLowerCase().includes(q.toLowerCase()))) })).filter(g => g.items.length || g.key === 'none');
  }, [d.trainings, q]);
  useEffect(() => { if (t) setOpen(s => new Set(s).add(t.normId ? String(t.normId) : 'none')); }, [t?.id]); // eslint-disable-line
  useEffect(() => { if (q) setOpen(new Set(groups.map(g => g.key))); }, [q]); // eslint-disable-line

  const mutT = (fn: (x: Training) => void) => update(dd => { fn(dd.trainings.find(y => y.id === t!.id)!); });
  const st = t ? trainingStats(t) : null;

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><GraduationCap className="h-5 w-5" /></span><div><h1 className="text-lg font-semibold">Treinamentos</h1><p className="text-xs text-slate-500">ISO 7.2 Competência · ISO 7.3 Conscientização</p></div></div>
        <Button size="lg" onClick={() => setEdit(emptyTraining())}><Plus className="h-4 w-4" />Novo Treinamento</Button>
      </div>
      <div className="flex flex-1">
        <aside className="w-80 shrink-0 border-r border-slate-200 bg-slate-50/60 p-3">
          <div className="relative mb-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar treinamento..." value={q} onChange={e => setQ(e.target.value)} /></div>
          {groups.map(g => (
            <div key={g.key}>
              <button onClick={() => setOpen(s => { const n = new Set(s); n.has(g.key) ? n.delete(g.key) : n.add(g.key); return n; })} className="flex w-full items-center gap-2 px-2 py-2 text-xs font-semibold uppercase text-slate-600">
                {open.has(g.key) ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}<span className="flex-1 text-left">{g.label}</span><span className="rounded-full bg-slate-200 px-1.5 text-[10px]">{g.items.length}</span>
              </button>
              {open.has(g.key) && g.items.map(x => { const s = trainingStats(x); return (
                <button key={x.id} onClick={() => setSp({ id: x.id })} className={cx('mb-1 w-full rounded-lg px-3 py-3 text-left', sel === x.id ? 'border border-blue-200 bg-white shadow-sm' : 'hover:bg-white')}>
                  <div className="flex items-start justify-between gap-2"><span className="text-[15px] text-slate-800">{x.title}</span><Badge color={x.status === 'Publicado' ? 'green' : 'gray'}>{x.status}</Badge></div>
                  <div className="mt-1 flex gap-3 text-xs text-slate-500"><span className="flex items-center gap-1"><BookOpen className="h-3 w-3" />{s.q} questões</span><span className="flex items-center gap-1"><UsersIcon className="h-3 w-3" />{s.assigned} atribuídos</span></div>
                </button>
              ); })}
            </div>
          ))}
        </aside>
        <main className="flex-1 p-6">
          {!t || !st ? (
            <div className="flex h-full flex-col items-center justify-center py-32 text-slate-400"><GraduationCap className="mb-3 h-10 w-10" /><div className="text-lg font-medium text-slate-600">Selecione um treinamento</div><div className="text-sm">Ou crie um novo para começar</div></div>
          ) : (
            <div>
              <div className="flex items-start justify-between">
                <div><Badge color={t.status === 'Publicado' ? 'green' : 'gray'}>{t.status}</Badge><h2 className="mt-1 text-xl font-semibold">{t.title}</h2><p className="mt-1 max-w-4xl text-sm text-slate-500">{t.description || <i>Sem descrição</i>}</p></div>
                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                    <button onClick={() => { mutT(x => { x.status = 'Rascunho'; }); }} className={cx('flex items-center gap-1 rounded-md px-3 py-1.5', t.status === 'Rascunho' ? 'bg-slate-100 font-semibold text-slate-700' : 'text-slate-400')}><Clock className="h-3.5 w-3.5" />Rascunho</button>
                    <button onClick={() => { if (!t.questions.length) { toast('Adicione ao menos uma questão antes de publicar', 'error'); return; } mutT(x => { x.status = 'Publicado'; }); log('Treinamento', 'Treinamento publicado'); }} className={cx('flex items-center gap-1 rounded-md px-3 py-1.5', t.status === 'Publicado' ? 'bg-green-50 font-semibold text-green-700' : 'text-slate-400')}><CheckCircle2 className="h-3.5 w-3.5" />Publicado</button>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEdit(structuredClone(t))}><Pencil className="h-3.5 w-3.5" />Editar</Button>
                  <Button variant="outline" size="sm" className="text-red-600" onClick={() => setDel(true)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
              <div className="my-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[[st.q, 'Questões', BookOpen, 'text-blue-600'], [st.assigned, 'Atribuídos', UsersIcon, 'text-violet-600'], [st.done, 'Concluídos', CheckCircle2, 'text-green-600'], [`${st.avg}%`, 'Média de Acertos', BarChart3, 'text-amber-500']].map(([v, l, I, c]) => { const Ic = I as typeof BookOpen; return (
                  <Card key={l as string} className="py-5 text-center"><Ic className={cx('mx-auto h-4 w-4', c as string)} /><div className="mt-1 text-xl font-bold">{v as string}</div><div className="text-xs text-slate-500">{l as string}</div></Card>
                ); })}
              </div>
              <Card className="mb-5 p-5">
                <div className="mb-3 font-semibold">Configurações</div>
                <div className="grid grid-cols-1 gap-x-10 gap-y-2 text-sm md:grid-cols-2">
                  <div className="flex justify-between"><span className="text-slate-500">Nota mínima</span><span>{t.minScore}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Tentativas máx.</span><span>{t.maxAttempts}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Questões aleatórias</span><span>{t.randomize ? 'Sim' : 'Não'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Mostrar gabarito</span><span>{t.showAnswers ? 'Sim' : 'Não'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Questões por tentativa</span><span>{t.perAttempt ?? 'Todas'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Validade</span><span>{t.validityMonths ? `${t.validityMonths} meses` : 'Não expira'}</span></div>
                </div>
              </Card>
              <div className="mb-6 flex gap-2">
                <Button variant="outline" onClick={() => { if (t.status !== 'Publicado') { toast('Publique o treinamento antes de atribuir', 'error'); return; } setAssign(true); }}><UsersIcon className="h-4 w-4" />Atribuir Usuários / Departamentos</Button>
                <Button variant="outline" onClick={() => nav(`/trainings/${t.id}/report`)}><BarChart3 className="h-4 w-4" />Ver Relatório</Button>
              </div>
              <div className="mb-3 flex items-center justify-between"><div className="font-semibold">Questões <span className="font-normal text-slate-400">({t.questions.length})</span></div>
                <div className="flex gap-2"><Button variant="aiOutline" size="sm" onClick={() => setAiQ(true)}><Wand2 className="h-3.5 w-3.5" />Gerar com IA</Button><Button variant="outline" size="sm" onClick={() => setQEdit({ id: '', text: '', difficulty: 'Média', options: ['', '', '', ''], correct: 0 })}><Plus className="h-3.5 w-3.5" />Adicionar Questão</Button></div></div>
              {t.questions.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nenhuma questão. Adicione manualmente ou gere com IA.</Card>}
              <div className="space-y-2">
                {t.questions.map((qq, i) => (
                  <Card key={qq.id} className="overflow-hidden">
                    <div className="flex items-center gap-4 px-5 py-3">
                      <span className="w-5 text-xs text-slate-400">{i + 1}</span><span className="flex-1 text-sm">{qq.text}</span><span className={cx('text-xs', diffColor(qq.difficulty))}>{qq.difficulty}</span>
                      <button onClick={() => setQEdit(structuredClone(qq))} className="text-slate-400 hover:text-blue-600"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={() => { mutT(x => { x.questions = x.questions.filter(y => y.id !== qq.id); }); toast('Questão removida'); }} className="text-red-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      <button onClick={() => setExpandedQ(expandedQ === qq.id ? null : qq.id)} className="text-slate-400"><ChevronRight className={cx('h-4 w-4 transition', expandedQ === qq.id && 'rotate-90')} /></button>
                    </div>
                    {expandedQ === qq.id && <div className="border-t border-slate-100 bg-slate-50/50 px-12 py-3 text-sm">{qq.options.map((o, oi) => <div key={oi} className={cx('py-0.5', oi === qq.correct ? 'font-semibold text-green-700' : 'text-slate-600')}>{String.fromCharCode(65 + oi)}) {o} {oi === qq.correct && '✓'}</div>)}{qq.explanation && <div className="mt-2 rounded-md border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-slate-600"><b className="text-blue-700">Explicação:</b> {qq.explanation}</div>}</div>}
                  </Card>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      <TrainingForm value={edit} onClose={() => setEdit(null)} onSaved={id => setSp({ id })} />
      {t && <AssignTraining open={assign} onClose={() => setAssign(false)} t={t} />}
      <QuestionModal value={qEdit} onClose={() => setQEdit(null)} onSave={qq => { mutT(x => { if (qq.id) x.questions = x.questions.map(y => (y.id === qq.id ? qq : y)); else x.questions.push({ ...qq, id: uid('q') }); }); toast(qq.id ? 'Questão atualizada' : 'Questão adicionada'); }} />
      {t && <AiQuestions open={aiQ} onClose={() => setAiQ(false)} t={t} onAdd={qs => { mutT(x => { x.questions.push(...qs); }); log('Treinamento', 'Questões geradas com IA'); toast(`${qs.length} questões adicionadas`); }} />}
      <Confirm open={del} onClose={() => setDel(false)} danger confirmLabel="Excluir" title="Excluir treinamento?" message={<>O treinamento <b>{t?.title}</b>, suas questões e o histórico de {t?.assignments.length} atribuição(ões) serão excluídos.</>}
        onConfirm={() => { update(x => { x.trainings = x.trainings.filter(y => y.id !== t!.id); }); log('Treinamento', 'Treinamento excluído'); toast('Treinamento excluído'); setSp({}); }} />
    </div>
  );
}

function TrainingForm({ value, onClose, onSaved }: { value: Training | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { update, log, toast } = useStore();
  const [f, setF] = useState<Training | null>(value);
  const [matMode, setMatMode] = useState<'url' | 'upload'>('url');
  const [aiField, setAiField] = useState<string | null>(null);
  const d = useData();
  useEffect(() => { setF(value); }, [value]);
  if (!f) return null;
  const ai = async (field: 'objectives' | 'approvalMsg' | 'failMsg') => {
    if (!f.title.trim()) { toast('Informe o título primeiro', 'info'); return; }
    const fallback = field === 'objectives' ? `Ao concluir este treinamento, o colaborador será capaz de:\n\n- Compreender os conceitos fundamentais de "${f.title}".\n- Aplicar as boas práticas no dia a dia de trabalho.\n- Identificar riscos e situações que exigem comunicação ao responsável.\n- Contribuir para a conformidade da organização com as normas ISO aplicáveis.`
      : field === 'approvalMsg' ? `Parabéns por sua aprovação no treinamento "${f.title}"! Seu aprendizado é fundamental para a conformidade e a segurança da nossa empresa.`
        : 'Entendemos que o aprendizado pode ser desafiador, mas cada esforço é um passo em direção ao sucesso. Revise o material e tente novamente!';
    const cfg = {
      objectives: { label: 'Objetivos de aprendizagem', instruction: 'Escreva os objetivos de aprendizagem do treinamento: comece com "Ao concluir este treinamento, o colaborador será capaz de:" e liste de 3 a 5 objetivos, um por linha, iniciados por "- " e com verbos de ação (Taxonomia de Bloom). Máx. 600 caracteres.', tokens: 450 },
      approvalMsg: { label: 'Mensagem de aprovação', instruction: 'Escreva uma mensagem curta (1 a 2 frases, máx. 220 caracteres) parabenizando o colaborador pela aprovação neste treinamento, reforçando a importância para a conformidade da empresa.', tokens: 150 },
      failMsg: { label: 'Mensagem de reprovação', instruction: 'Escreva uma mensagem curta, empática e motivadora (1 a 2 frases, máx. 220 caracteres) para o colaborador que não atingiu a nota mínima neste treinamento, orientando a revisar o material e tentar novamente.', tokens: 150 },
    }[field];
    setAiField(field);
    try {
      const norm = NORMS.find(n => n.id === f.normId);
      const ctx = [
        `Treinamento: "${f.title.trim()}"`,
        norm && `Norma: ${norm.name}`,
        f.description && `Descrição: ${f.description.slice(0, 800)}`,
        d.company.name && `Empresa: ${d.company.name}`,
        d.company.segment && `Segmento: ${d.company.segment}`,
        `Campo a preencher: ${cfg.label}`,
      ].filter(Boolean).join('\n');
      const text = await generateFieldText(ctx, cfg.instruction, cfg.tokens);
      setF(x => (x ? { ...x, [field]: text } : x));
      toast(`${cfg.label} gerada pela IA`);
    } catch {
      setF(x => (x ? { ...x, [field]: fallback } : x));
      toast('IA indisponível no momento — aplicado texto padrão', 'info');
    } finally {
      setAiField(null);
    }
  };
  const save = () => {
    if (!f.title.trim()) { toast('Informe o título', 'error'); return; }
    if (f.minScore < 0 || f.minScore > 100) { toast('Nota mínima deve estar entre 0 e 100', 'error'); return; }
    const id = f.id || uid('t');
    update(x => { if (f.id) x.trainings = x.trainings.map(y => (y.id === f.id ? { ...f, title: f.title.trim() } : y)); else x.trainings.push({ ...f, id, title: f.title.trim() }); });
    log('Treinamento', f.id ? 'Treinamento atualizado' : 'Treinamento criado'); toast(f.id ? 'Treinamento atualizado' : 'Treinamento criado'); onSaved(id); onClose();
  };
  const num = (v: string) => (v === '' ? null : Math.max(0, Number(v)));
  return (
    <Modal open onClose={onClose} title={f.id ? 'Editar Treinamento' : 'Novo Treinamento'} width="max-w-lg" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={save}><Save className="h-4 w-4" />Salvar</Button></>}>
      <div className="space-y-3 text-sm">
        <Field label="Título" required><input className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Norma (agrupa o treinamento na lista)"><select className="input" value={f.normId ?? ''} onChange={e => setF({ ...f, normId: e.target.value ? Number(e.target.value) : null })}><option value="">Sem norma</option>{NORMS.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>
        <Field label="Descrição"><textarea className="input h-16" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Objetivos de Aprendizagem" action={<AiSuggest onClick={() => ai('objectives')} loading={aiField === 'objectives'} label="Gerar com IA" />}><textarea className="input h-20" value={f.objectives} onChange={e => setF({ ...f, objectives: e.target.value })} /></Field>
        <Field label="Material do Treinamento" action={<div className="mb-1.5 flex gap-1 text-[10px]"><button onClick={() => setMatMode('url')} className={cx('flex items-center gap-1 rounded px-2 py-0.5', matMode === 'url' ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-500')}><Link2 className="h-3 w-3" />URL</button><button onClick={() => setMatMode('upload')} className={cx('flex items-center gap-1 rounded px-2 py-0.5', matMode === 'upload' ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-500')}><Upload className="h-3 w-3" />Upload</button></div>}>
          {matMode === 'url' ? <input className="input" value={f.material} onChange={e => setF({ ...f, material: e.target.value })} placeholder="https://..." /> : <input type="file" className="input" onChange={e => { const fl = e.target.files?.[0]; if (fl) setF({ ...f, material: fl.name }); }} />}
        </Field>
        <div className="pt-2 text-xs font-bold uppercase text-slate-500">Configurações da avaliação</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nota mínima para aprovação (%)"><input type="number" min={0} max={100} className="input" value={f.minScore} onChange={e => setF({ ...f, minScore: Number(e.target.value) })} /></Field>
          <Field label="Máximo de tentativas"><input type="number" min={1} className="input" value={f.maxAttempts} onChange={e => setF({ ...f, maxAttempts: Math.max(1, Number(e.target.value)) })} /></Field>
          <Field label="Limite de tempo (min) — opcional"><input type="number" className="input" placeholder="Sem limite" value={f.timeLimit ?? ''} onChange={e => setF({ ...f, timeLimit: num(e.target.value) })} /></Field>
          <Field label="Questões por tentativa — opcional"><input type="number" className="input" placeholder="Todas" value={f.perAttempt ?? ''} onChange={e => setF({ ...f, perAttempt: num(e.target.value) })} /></Field>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex items-center gap-1 text-xs font-semibold">Treinamento periódico <Info className="h-3 w-3 text-slate-400" /></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Validade (meses)"><input type="number" className="input" placeholder="Não expira" value={f.validityMonths ?? ''} onChange={e => setF({ ...f, validityMonths: num(e.target.value) })} /></Field><Field label="Notificar com antecedência (dias)"><input type="number" className="input" value={f.notifyDays} onChange={e => setF({ ...f, notifyDays: Number(e.target.value) })} /></Field></div>
        </div>
        <div className="flex gap-6"><label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-600" checked={f.randomize} onChange={e => setF({ ...f, randomize: e.target.checked })} />Randomizar ordem das questões</label><label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-600" checked={f.showAnswers} onChange={e => setF({ ...f, showAnswers: e.target.checked })} />Mostrar gabarito ao concluir</label></div>
        <div className="pt-2 text-xs font-bold uppercase text-slate-500">Mensagens personalizadas</div>
        <Field label="Mensagem de aprovação" action={<AiSuggest onClick={() => ai('approvalMsg')} loading={aiField === 'approvalMsg'} label="Gerar com IA" />}><input className="input" value={f.approvalMsg} onChange={e => setF({ ...f, approvalMsg: e.target.value })} /></Field>
        <Field label="Mensagem de reprovação" action={<AiSuggest onClick={() => ai('failMsg')} loading={aiField === 'failMsg'} label="Gerar com IA" />}><input className="input" value={f.failMsg} onChange={e => setF({ ...f, failMsg: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AssignTraining({ open, onClose, t }: { open: boolean; onClose: () => void; t: Training }) {
  const d = useData();
  const { update, log, toast } = useStore();
  const [users, setUsers] = useState<string[]>([]); const [depts, setDepts] = useState<string[]>([]); const [due, setDue] = useState('');
  const already = new Set(t.assignments.map(a => a.userId));
  const close = () => { setUsers([]); setDepts([]); setDue(''); onClose(); };
  const targets = [...new Set([...users, ...d.users.filter(u => u.status === 'ativo' && u.deptIds.some(id => depts.includes(id))).map(u => u.id)])].filter(id => !already.has(id));
  return (
    <Modal open={open} onClose={close} title="Atribuir Treinamento" width="max-w-md" footer={<><Button variant="outline" onClick={close}>Cancelar</Button><Button disabled={!targets.length} onClick={() => { update(x => { const tt = x.trainings.find(y => y.id === t.id)!; targets.forEach(userId => tt.assignments.push({ userId, assignedAt: todayISO(), due: due || null, completedAt: null, score: null, attempts: 0 })); }); log('Treinamento', `Treinamento atribuído (${targets.length})`); toast(`${targets.length} colaborador(es) atribuído(s)`); close(); }}>Atribuir{targets.length ? ` (${targets.length})` : ''}</Button></>}>
      <div className="space-y-4">
        <div><div className="mb-1 text-xs font-semibold">Usuários</div>
          <div className="scroll-thin max-h-44 space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
            {activeUsers(d).map(u => { const has = already.has(u.id); return (
              <label key={u.id} className={cx('flex items-center gap-2 rounded px-2 py-1.5 text-sm', has && 'text-slate-400')}><input type="checkbox" className="accent-blue-600" disabled={has} checked={has || users.includes(u.id)} onChange={e => setUsers(e.target.checked ? [...users, u.id] : users.filter(x => x !== u.id))} />{u.name}<span className="text-xs text-slate-400">{u.email}</span>{has && <span className="ml-auto rounded bg-green-50 px-1.5 text-[10px] text-green-700">Já atribuído</span>}</label>
            ); })}
          </div>
        </div>
        <div><div className="mb-1 text-xs font-semibold">Departamentos</div><div className="space-y-1 rounded-lg border border-slate-200 p-2">{d.departments.length ? d.departments.map(dep => <label key={dep.id} className="flex items-center gap-2 px-2 py-1 text-sm"><input type="checkbox" className="accent-blue-600" checked={depts.includes(dep.id)} onChange={e => setDepts(e.target.checked ? [...depts, dep.id] : depts.filter(x => x !== dep.id))} />{dep.name}</label>) : <p className="px-2 text-xs text-slate-400">Nenhum departamento.</p>}</div></div>
        <Field label="Prazo (opcional)"><input type="date" className="input" value={due} onChange={e => setDue(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function QuestionModal({ value, onClose, onSave }: { value: Question | null; onClose: () => void; onSave: (q: Question) => void }) {
  const [f, setF] = useState<Question | null>(value);
  useEffect(() => { setF(value); }, [value]);
  if (!f) return null;
  const valid = f.text.trim() && f.options.filter(o => o.trim()).length >= 2 && f.options[f.correct]?.trim();
  return (
    <Modal open onClose={onClose} title={f.id ? 'Editar Questão' : 'Nova Questão'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={!valid} onClick={() => { onSave({ ...f, text: f.text.trim(), options: f.options.map(o => o.trim()).filter(Boolean), explanation: f.explanation?.trim() || undefined }); onClose(); }}>Salvar</Button></>}>
      <div className="space-y-4">
        <Field label="Enunciado" required><textarea className="input h-20" value={f.text} onChange={e => setF({ ...f, text: e.target.value })} /></Field>
        <Field label="Dificuldade"><select className="input" value={f.difficulty} onChange={e => setF({ ...f, difficulty: e.target.value as Question['difficulty'] })}><option>Fácil</option><option>Média</option><option>Difícil</option></select></Field>
        <div><div className="label">Alternativas (marque a correta)</div><div className="space-y-2">{[0, 1, 2, 3].map(i => <div key={i} className="flex items-center gap-2"><input type="radio" name="correct" className="accent-green-600" checked={f.correct === i} onChange={() => setF({ ...f, correct: i })} /><span className="w-4 text-xs text-slate-400">{String.fromCharCode(65 + i)}</span><input className="input" value={f.options[i] ?? ''} onChange={e => { const o = [...f.options]; o[i] = e.target.value; setF({ ...f, options: o }); }} placeholder={i < 2 ? 'Obrigatória' : 'Opcional'} /></div>)}</div></div>
        <Field label="Explicação — opcional"><textarea className="input h-16" value={f.explanation ?? ''} onChange={e => setF({ ...f, explanation: e.target.value })} placeholder="Exibida no gabarito ao concluir" /></Field>
      </div>
    </Modal>
  );
}

function AiQuestions({ open, onClose, t, onAdd }: { open: boolean; onClose: () => void; t: Training; onAdd: (q: Question[]) => void }) {
  const { toast } = useStore();
  const [n, setN] = useState(5); const [loading, setLoading] = useState(false); const [preview, setPreview] = useState<Question[] | null>(null);
  const close = () => { setPreview(null); setLoading(false); onClose(); };
  const gen = async () => {
    setLoading(true);
    try {
      const raw = await generateJson<{ text: string; options: string[]; correct: number; difficulty?: Question['difficulty'] }[]>(
        [
          `Treinamento: "${t.title}"`,
          `Descrição: ${t.description || 'Treinamento corporativo do SGI'}`,
          `Objetivos: ${t.objectives || 'Capacitar colaboradores nos requisitos da norma'}`,
          `Quantidade de questões: ${n}`,
        ].join('\n'),
        `Crie exatamente ${n} questões de múltipla escolha para avaliar este treinamento (ISO §7.2/§7.3). Retorne um array JSON com objetos contendo: "text" (enunciado da pergunta), "options" (array com exatamente 4 alternativas plausíveis), "correct" (índice de 0 a 3 da alternativa correta, variando a posição correta entre as questões) e "difficulty" ("Fácil", "Média" ou "Difícil").`,
        1500,
      );
      const valid = Array.isArray(raw)
        ? raw
            .map((item): Question | null => {
              const text = typeof item?.text === 'string' ? item.text.trim() : '';
              const options = Array.isArray(item?.options)
                ? item.options.slice(0, 4).map(o => String(o ?? '').trim()).filter(Boolean)
                : [];
              if (!text || options.length < 2) return null;
              const correct = Number.isInteger(item.correct) && item.correct >= 0 && item.correct < options.length ? item.correct : 0;
              const difficulty: Question['difficulty'] =
                item.difficulty === 'Fácil' || item.difficulty === 'Média' || item.difficulty === 'Difícil'
                  ? item.difficulty
                  : 'Média';
              return { id: uid('q'), text, options, correct, difficulty };
            })
            .filter((q): q is Question => q !== null)
            .slice(0, n)
        : [];
      if (!valid.length) throw new Error('Sem questões válidas');
      setPreview(valid);
      toast(`${valid.length} questões geradas pela IA`);
    } catch {
      const topic = t.title;
      const bank: [string, string[]][] = [
        [`Qual é o principal objetivo do treinamento "${topic}"?`, ['Garantir que o colaborador aplique as práticas corretas no dia a dia', 'Cumprir apenas uma formalidade', 'Substituir os procedimentos da empresa', 'Avaliar o desempenho financeiro']],
        [`Ao identificar um desvio relacionado a "${topic}", o que o colaborador deve fazer?`, ['Comunicar imediatamente o responsável e registrar o ocorrido', 'Ignorar se não houver impacto aparente', 'Resolver sem registrar', 'Aguardar a próxima auditoria']],
        [`Onde ficam disponíveis os documentos vigentes sobre "${topic}"?`, ['No Sistema de Gestão Documental (SGD) da plataforma', 'Em pastas pessoais', 'Apenas com o gestor', 'Não existem documentos']],
        ['Por que os registros de treinamento são importantes para a ISO?', ['Evidenciam competência e conscientização (§7.2 e §7.3)', 'Não têm relação com a ISO', 'Servem apenas para o RH', 'São exigidos somente por clientes']],
        [`Com que frequência as práticas de "${topic}" devem ser revisadas?`, ['Periodicamente e sempre que houver mudanças relevantes', 'Nunca', 'Apenas quando houver multa', 'A cada dez anos']],
        ['Qual atitude demonstra comprometimento com o sistema de gestão?', ['Seguir os procedimentos e sugerir melhorias', 'Criar atalhos não documentados', 'Compartilhar senhas para agilizar', 'Desconsiderar os indicadores']],
        ['O que caracteriza uma não conformidade?', ['O não atendimento a um requisito definido', 'Uma sugestão de melhoria', 'Um elogio do cliente', 'A conclusão de uma tarefa']],
      ];
      setPreview(bank.slice(0, n).map(([text, options], i) => ({ id: uid('q'), text, options, correct: 0, difficulty: (['Fácil', 'Média', 'Difícil'] as const)[i % 3] })));
      toast('IA indisponível no momento — aplicadas questões padrão', 'info');
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open={open} onClose={close} title={<span className="flex items-center gap-2"><Wand2 className="h-5 w-5 text-purple-600" />Gerar questões com IA</span>} width="max-w-xl"
      footer={preview ? <><Button variant="outline" onClick={() => setPreview(null)}>Refazer</Button><Button variant="ai" onClick={() => { onAdd(preview); close(); }}>Adicionar {preview.length} questões</Button></> : <><Button variant="outline" onClick={close}>Cancelar</Button><Button variant="ai" loading={loading} onClick={gen}><Wand2 className="h-4 w-4" />Gerar</Button></>}>
      {!preview ? (
        <div className="space-y-3 text-sm"><p className="text-slate-600">A IA cria questões de múltipla escolha a partir do título, da descrição e dos objetivos do treinamento <b>{t.title}</b>.</p><Field label="Quantidade de questões"><select className="input w-32" value={n} onChange={e => setN(Number(e.target.value))}>{[3, 5, 7].map(x => <option key={x}>{x}</option>)}</select></Field></div>
      ) : (
        <div className="space-y-2">{preview.map((qq, i) => <div key={qq.id} className="rounded-lg border border-purple-100 p-3 text-sm"><div className="font-medium">{i + 1}. {qq.text}</div><div className="mt-1 text-xs text-green-700">✓ {qq.options[qq.correct]}</div></div>)}</div>
      )}
    </Modal>
  );
}
