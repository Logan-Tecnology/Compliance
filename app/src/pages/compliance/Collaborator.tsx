import { useMemo, useState } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ListChecks, X, ArrowRight, Clock, AlertTriangle, FileCheck, SquareCheck, Briefcase, Shield, Search, CheckCircle2, CircleCheck, GraduationCap, Library, BookOpen, Upload, Eye, Play, RotateCcw, Award, ExternalLink, ChevronDown, CircleHelp, Tag, Send, Loader2, Mail } from 'lucide-react';
import { useStore, useData, isOverdue, fmtDate, todayISO, addDays, userById } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Progress, Ring } from '@/components/compliance/ui';
import { normById, CLAUSE_GROUPS, groupOfClause } from '@/data/compliance/norms';
import { assignmentStatus } from './TrainingReport';
import { FAQ } from './Support';
import { askComplianceAssistant } from '@/lib/complianceAi';
import { complianceService, type TrainingReviewItem } from '@/services/complianceService';
import { complianceStorage } from '@/services/complianceStorage';
import type { Delegation, Question } from '@/types/compliance';

function useMine() {
  const d = useData();
  const { me } = useStore();
  const uidMe = me.userId;
  return useMemo(() => {
    const tasks = uidMe ? d.tasks.filter(t => t.userId === uidMe) : [];
    const delegs = uidMe ? d.delegations.filter(x => x.ownerId === uidMe && d.activeNorms.includes(x.normId)) : [];
    const trainings = uidMe ? d.trainings.filter(t => t.status === 'Publicado').flatMap(t => t.assignments.filter(a => a.userId === uidMe).map(a => ({ t, a, st: assignmentStatus(t, a) }))) : [];
    const docs = d.documents.filter(x => x.status === 'Publicado');
    return { uidMe, tasks, delegs, trainings, docs };
  }, [d, uidMe]);
}

export function MyPanel() {
  const d = useData();
  const { me, log, toast } = useStore();
  const nav = useNavigate();
  const { tasks, delegs, trainings, docs, uidMe } = useMine();
  const pendingTasks = tasks.filter(t => t.status === 'Pendente');
  const openDelegs = delegs.filter(x => !['entregue', 'aprovado'].includes(x.status));
  const pendingTr = trainings.filter(x => x.st !== 'Concluído');
  const unread = docs.filter(x => !(x.readBy ?? []).includes(uidMe ?? ''));
  const done = delegs.filter(x => ['aguardando', 'entregue', 'aprovado'].includes(x.status)).length + tasks.filter(t => t.status === 'Concluída').length + trainings.filter(x => x.st === 'Concluído').length;
  const total = delegs.length + tasks.length + trainings.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const isDsarOwner = !!uidMe && d.dsarConfig.ownerId === uidMe;
  return (
    <div className="mx-auto max-w-[900px] px-4 py-6">
      <div className="mb-5 flex items-center justify-between rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 p-6 text-white">
        <div><div className="text-sm opacity-80">Olá,</div><h1 className="text-2xl font-bold">{me.name || me.email}</h1><p className="mt-1 text-sm opacity-90">Acompanhe aqui suas tarefas, requisitos ISO, treinamentos e documentos para leitura.</p></div>
        <Ring value={pct} size={84} stroke={7} color="#ffffff" track="rgba(255,255,255,0.25)"><span className="text-lg font-bold">{pct}%</span><span className="text-[9px] opacity-80">concluído</span></Ring>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[ListChecks, 'Tarefas pendentes', pendingTasks.length, '/user/tasks', 'text-blue-600 bg-blue-50'], [Shield, 'Requisitos ISO', openDelegs.length, '/user/tasks', 'text-violet-600 bg-violet-50'], [GraduationCap, 'Treinamentos', pendingTr.length, '/user/trainings', 'text-amber-600 bg-amber-50'], [Library, 'Docs para leitura', unread.length, '/user/documents', 'text-green-600 bg-green-50']].map(([I, l, v, to, c]) => { const Ic = I as typeof ListChecks; return (
          <Card key={l as string} onClick={() => nav(to as string)} className="flex cursor-pointer items-center gap-3 p-4 hover:border-blue-200"><span className={cx('flex h-9 w-9 items-center justify-center rounded-lg', c as string)}><Ic className="h-4 w-4" /></span><div><div className="text-xl font-bold">{v as number}</div><div className="text-[11px] text-slate-500">{l as string}</div></div></Card>
        ); })}
      </div>
      {isDsarOwner && <Card className="mb-5 flex items-center gap-4 border-violet-200 bg-violet-50/50 p-4"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-violet-600"><Mail className="h-4 w-4" /></span><div className="flex-1"><div className="font-semibold">DSARs — Solicitações de titulares</div><div className="text-xs text-slate-500">Você é o Dono do Processo. Prazo legal: {d.dsarConfig.days} dias corridos.</div></div><Button size="sm" variant="ai" onClick={() => { log('Privacidade', 'DSAR registrada'); toast(`DSAR registrada — prazo até ${fmtDate(addDays(todayISO(), d.dsarConfig.days))}`); }}>Registrar DSAR</Button></Card>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-4"><div className="mb-3 flex items-center justify-between font-semibold"><span>Próximas entregas</span><button onClick={() => nav('/user/tasks')} className="text-xs text-blue-600">Ver todas →</button></div>
          {[...pendingTasks.map(t => ({ k: t.id, title: t.title, due: t.due, tag: t.kind })), ...openDelegs.map(x => ({ k: x.id, title: `§${x.code} ${x.title}`, due: x.due, tag: normById(x.normId).name }))].sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')).slice(0, 6).map(i => (
            <div key={i.k} className="flex items-center gap-2 border-b border-slate-50 py-2 text-sm"><span className="flex-1 truncate">{i.title}</span><Badge color="white">{i.tag}</Badge><span className={cx('text-xs', isOverdue(i.due) ? 'text-red-600' : 'text-slate-400')}>{fmtDate(i.due)}</span></div>
          ))}
          {pendingTasks.length + openDelegs.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Tudo em dia! 🎉</p>}
        </Card>
        <Card className="p-4"><div className="mb-3 flex items-center justify-between font-semibold"><span>Treinamentos</span><button onClick={() => nav('/user/trainings')} className="text-xs text-blue-600">Ver todos →</button></div>
          {trainings.slice(0, 6).map(({ t, st }) => <div key={t.id} className="flex items-center gap-2 border-b border-slate-50 py-2 text-sm"><GraduationCap className="h-4 w-4 text-slate-400" /><span className="flex-1 truncate">{t.title}</span><Badge color={st === 'Concluído' ? 'green' : st === 'Reprovado' ? 'red' : st === 'Em andamento' ? 'amber' : 'indigo'}>{st}</Badge></div>)}
          {trainings.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Nenhum treinamento atribuído.</p>}
        </Card>
      </div>
    </div>
  );
}

export function MyTasks() {
  const { applyServerState, toast, me, clientId } = useStore();
  const { tasks, delegs } = useMine();
  const [banner, setBanner] = useState(true);
  const [tab, setTab] = useState<'all' | 'tasks' | 'resp' | 'iso'>('all');
  const [q, setQ] = useState('');
  const [deliver, setDeliver] = useState<Delegation | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const weekEnd = addDays(todayISO(), 7);
  const items = [
    ...tasks.map(t => ({ id: t.id, kind: t.kind === 'Tarefa' ? 'tasks' : 'resp', title: t.title, sub: t.description, due: t.due, done: t.status === 'Concluída', tag: t.kind, task: t, deleg: null as Delegation | null })),
    ...delegs.map(x => ({ id: x.id, kind: 'iso', title: `§${x.code} — ${x.title}`, sub: `${normById(x.normId).name}${x.note && x.note !== 'Importado por IA' ? ` · Ressalva: ${x.note}` : ''}`, due: x.due, done: ['aguardando', 'entregue', 'aprovado'].includes(x.status), tag: x.status === 'aguardando' ? 'Aguardando aprovação' : x.status === 'aprovado' ? 'Aprovado' : 'Requisito ISO', task: null, deleg: x })),
  ];
  const pending = items.filter(i => !i.done);
  const list = items.filter(i => (tab === 'all' || i.kind === tab) && (!q || i.title.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? '9').localeCompare(b.due ?? '9'));

  const handleCompleteTask = async (taskId: string) => {
    setCompletingId(taskId);
    try {
      const res = await complianceService.completeTask(clientId, taskId);
      applyServerState(res.data, res.version, res.sectionHashes);
      toast('Tarefa concluída com sucesso');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Erro ao concluir tarefa.';
      toast(msg, 'error');
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] px-4 py-2">
      {banner && (
        <div className="relative mb-4 flex gap-4 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 p-5 text-white">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15"><ListChecks className="h-5 w-5" /></span>
          <div><div className="font-semibold">Bem-vindo às suas Tarefas!</div><p className="mt-1 text-sm opacity-90">Aqui ficam todas as atividades atribuídas a você — tarefas, delegações ISO e evidências. Conclua no prazo para contribuir com a certificação da sua empresa.</p><button onClick={() => setBanner(false)} className="mt-3 flex items-center gap-1 rounded-md bg-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/30">Entendi, vamos lá! <ArrowRight className="h-3 w-3" /></button></div>
          <button onClick={() => setBanner(false)} className="absolute right-3 top-3 opacity-80"><X className="h-4 w-4" /></button>
        </div>
      )}
      <div className="mb-4 grid grid-cols-4 gap-3">
        {[[ListChecks, pending.length, 'Pendentes (total)', 'border-blue-100 bg-blue-50/60 text-blue-700'], [Clock, pending.filter(i => i.due && i.due >= todayISO() && i.due <= weekEnd).length, 'Vencendo esta semana', 'border-orange-100 bg-orange-50/60 text-orange-600'], [AlertTriangle, pending.filter(i => isOverdue(i.due)).length, 'Atrasadas', 'border-slate-100 bg-white text-slate-500'], [FileCheck, items.filter(i => i.done).length, 'Concluídas', 'border-green-100 bg-green-50/60 text-green-700']].map(([I, v, l, c]) => { const Ic = I as typeof Clock; return (
          <div key={l as string} className={cx('flex items-center gap-3 rounded-xl border p-3', c as string)}><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/80"><Ic className="h-4 w-4" /></span><div><div className="text-lg font-bold">{v as number}</div><div className="text-[10px] opacity-80">{l as string}</div></div></div>
        ); })}
      </div>
      <div className="mb-6 flex items-center justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">{([['all', 'Tudo', ListChecks], ['tasks', 'Tarefas', SquareCheck], ['resp', 'Responsabilidades', Briefcase], ['iso', 'Requisitos ISO', Shield]] as const).map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={cx('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs', tab === k ? 'bg-white font-semibold text-blue-700 shadow-sm' : 'text-slate-600')}><I className="h-3.5 w-3.5" />{l}</button>)}</div>
        <div className="relative w-44"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input className="input !py-1.5 pl-8 !text-xs" placeholder="Buscar..." value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      {list.length === 0 ? (
        <div className="py-12 text-center"><CircleCheck className="mx-auto mb-3 h-10 w-10 text-green-500" /><div className="font-semibold text-slate-700">Nenhuma tarefa atribuída</div><div className="text-sm text-slate-400">Tudo em dia! Novas tarefas aparecerão aqui quando forem atribuídas.</div></div>
      ) : (
        <div className="space-y-2">{list.map(i => (
          <Card key={i.id} className={cx('flex items-center gap-3 px-4 py-3', i.done && 'opacity-60')}>
            {i.kind === 'iso' ? <Shield className="h-4 w-4 text-violet-500" /> : i.kind === 'resp' ? <Briefcase className="h-4 w-4 text-cyan-600" /> : <SquareCheck className="h-4 w-4 text-blue-600" />}
            <div className="min-w-0 flex-1"><div className={cx('text-sm font-medium', i.done && 'line-through')}>{i.title}</div><div className="truncate text-xs text-slate-400">{i.sub}</div></div>
            <Badge color={i.tag === 'Aprovado' ? 'green' : i.tag === 'Aguardando aprovação' ? 'orange' : 'white'}>{i.tag}</Badge>
            <span className={cx('w-20 text-right text-xs', !i.done && isOverdue(i.due) ? 'font-semibold text-red-600' : 'text-slate-400')}>{fmtDate(i.due)}</span>
            {!i.done && i.task && <Button size="xs" variant="success" loading={completingId === i.task.id} onClick={() => handleCompleteTask(i.task!.id)}><CheckCircle2 className="h-3 w-3" />Concluir</Button>}
            {!i.done && i.deleg && <Button size="xs" onClick={() => setDeliver(i.deleg)}><Upload className="h-3 w-3" />Entregar</Button>}
          </Card>
        ))}</div>
      )}
      <DeliverModal deleg={deliver} onClose={() => setDeliver(null)} onDone={() => toast('Evidência enviada e armazenada com sucesso — aguardando aprovação do gestor')} />
      {!me.userId && <p className="mt-6 text-center text-xs text-slate-400">Você está no modo parceiro; as tarefas são exibidas para os usuários da empresa.</p>}
    </div>
  );
}

function DeliverModal({ deleg, onClose, onDone }: { deleg: Delegation | null; onClose: () => void; onDone: () => void }) {
  const d = useData();
  const { applyServerState, toast, clientId } = useStore();
  const [model, setModel] = useState('');
  const [desc, setDesc] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const models = d.evidenceModels.filter(m => m.active);
  const close = () => { setModel(''); setDesc(''); setSelectedFile(null); onClose(); };

  const handleSubmit = async () => {
    if (!deleg || !desc.trim() || submitting) return;
    setSubmitting(true);
    try {
      let attachment: { attachmentName?: string; attachmentUrl?: string; attachmentKey?: string; attachmentSize?: number } = {};
      if (selectedFile) {
        const uploaded = await complianceStorage.uploadFile(clientId, selectedFile, 'evidences');
        attachment = {
          attachmentName: uploaded.filename,
          attachmentUrl: uploaded.url || uploaded.proxyUrl,
          attachmentKey: uploaded.key,
          attachmentSize: uploaded.size,
        };
      }
      const res = await complianceService.deliverDelegation(clientId, deleg.id, {
        model: model || undefined,
        description: desc.trim(),
        ...attachment,
      });
      applyServerState(res.data, res.version, res.sectionHashes);
      onDone();
      close();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Falha ao enviar evidência.';
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={!!deleg} onClose={close} title="Enviar evidência" width="max-w-md" footer={<><Button variant="outline" onClick={close}>Cancelar</Button><Button disabled={!desc.trim() || submitting} loading={submitting} onClick={handleSubmit}>Enviar</Button></>}>
      <p className="mb-4 text-sm text-slate-600"><b>{deleg && normById(deleg.normId).name} §{deleg?.code}</b> — {deleg?.title}</p>
      <div className="space-y-4">
        <Field label="Modelo de evidência"><select className="input" value={model} onChange={e => setModel(e.target.value)}><option value="">Selecione...</option>{models.map(m => <option key={m.id}>{m.name}</option>)}</select></Field>
        <Field label="Descrição" required><textarea className="input h-24" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Descreva a evidência entregue..." /></Field>
        <Field label="Anexo (salvo no R2 Storage)"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip" className="input" onChange={e => setSelectedFile(e.target.files?.[0] ?? null)} /></Field>
      </div>
    </Modal>
  );
}

export function MyDocuments() {
  const d = useData();
  const { applyServerState, toast, me, clientId } = useStore();
  const { docs } = useMine();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [acknowledging, setAcknowledging] = useState(false);
  const doc = docs.find(x => x.id === open);
  const list = docs.filter(x => !q || `${x.code} ${x.title}`.toLowerCase().includes(q.toLowerCase()));

  const handleAcknowledge = async () => {
    if (!doc || acknowledging) return;
    setAcknowledging(true);
    try {
      const res = await complianceService.acknowledgeDocument(clientId, doc.id);
      applyServerState(res.data, res.version, res.sectionHashes);
      toast('Leitura confirmada e registrada na trilha de auditoria');
      setOpen(null);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Erro ao confirmar leitura.';
      toast(msg, 'error');
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <div className="mx-auto max-w-[800px] px-4 py-6">
      <h1 className="mb-1 text-xl font-bold">Biblioteca de Documentos</h1>
      <p className="mb-4 text-sm text-slate-500">Documentos publicados do sistema de gestão. Confirme a leitura dos documentos aplicáveis à sua função.</p>
      <div className="relative mb-4"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Buscar documento..." value={q} onChange={e => setQ(e.target.value)} /></div>
      {list.length === 0 ? <div className="py-14 text-center"><Library className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="text-slate-400">Nenhum documento publicado ainda.</p></div> : (
        <div className="space-y-2">{list.map(x => { const t = d.docTypes.find(y => y.id === x.typeId); const read = !!me.userId && (x.readBy ?? []).includes(me.userId); return (
          <Card key={x.id} onClick={() => setOpen(x.id)} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:border-blue-200"><span className="text-xl">{t?.icon}</span><div className="flex-1"><div className="text-sm font-medium"><span className="font-mono text-xs" style={{ color: t?.color }}>{x.code}</span> {x.title}</div><div className="text-xs text-slate-400">{t?.name} · v{x.version} · publicado em {fmtDate(x.createdAt)}</div></div>{read ? <Badge color="green"><CheckCircle2 className="h-3 w-3" />Lido</Badge> : <Badge color="amber">Leitura pendente</Badge>}</Card>
        ); })}</div>
      )}
      <Modal open={!!doc} onClose={() => setOpen(null)} title={doc ? `${doc.code} — ${doc.title}` : ''} width="max-w-2xl" footer={doc && me.userId && !(doc.readBy ?? []).includes(me.userId) ? <Button loading={acknowledging} onClick={handleAcknowledge}><Eye className="h-4 w-4" />Confirmar leitura</Button> : <Button variant="outline" onClick={() => setOpen(null)}>Fechar</Button>}>
        <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{doc?.content}</div>
      </Modal>
    </div>
  );
}

export function MyTrainings() {
  const nav = useNavigate();
  const { trainings } = useMine();
  return (
    <div className="mx-auto max-w-[800px] px-4 py-6">
      <h1 className="mb-1 text-xl font-bold">Meus Treinamentos</h1>
      <p className="mb-5 text-sm text-slate-500">Treinamentos atribuídos a você — evidência de competência e conscientização (ISO 7.2 / 7.3).</p>
      {trainings.length === 0 ? <div className="py-14 text-center"><GraduationCap className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="text-slate-400">Nenhum treinamento atribuído.</p></div> : (
        <div className="space-y-3">{trainings.map(({ t, a, st }) => (
          <Card key={t.id} className="flex items-center gap-4 p-4">
            <span className={cx('flex h-10 w-10 items-center justify-center rounded-lg', st === 'Concluído' ? 'bg-green-50 text-green-600' : st === 'Reprovado' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600')}>{st === 'Concluído' ? <Award className="h-5 w-5" /> : <GraduationCap className="h-5 w-5" />}</span>
            <div className="flex-1"><div className="font-semibold">{t.title}</div><div className="text-xs text-slate-500">{t.questions.length} questões · nota mínima {t.minScore}% · {a.attempts}/{t.maxAttempts} tentativas{a.due ? ` · prazo ${fmtDate(a.due)}` : ''}{a.score !== null ? ` · última nota ${a.score}%` : ''}</div></div>
            <Badge color={st === 'Concluído' ? 'green' : st === 'Reprovado' ? 'red' : st === 'Em andamento' ? 'amber' : 'indigo'}>{st}</Badge>
            {st !== 'Concluído' && st !== 'Reprovado' && <Button size="sm" onClick={() => nav(`/user/trainings/${t.id}`)}>{a.attempts ? <><RotateCcw className="h-3.5 w-3.5" />Tentar novamente</> : <><Play className="h-3.5 w-3.5" />Iniciar</>}</Button>}
          </Card>
        ))}</div>
      )}
    </div>
  );
}

const shuffle = <T,>(arr: T[]) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function TakeTraining() {
  const { id } = useParams();
  const d = useData();
  const { applyServerState, toast, me, clientId } = useStore();
  const nav = useNavigate();
  const t = d.trainings.find(x => x.id === id);
  const a = t?.assignments.find(x => x.userId === me.userId);
  const [quiz] = useState(() => {
    if (!t) return [] as { q: Question; order: number[] }[];
    const qs = t.randomize ? shuffle(t.questions) : t.questions;
    return qs.slice(0, t.perAttempt ?? qs.length).map(q => ({ q, order: shuffle(q.options.map((_, i) => i)) }));
  });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ score: number; passed: boolean; attempts: number; maxAttempts: number; review: TrainingReviewItem[] } | null>(null);
  if (!t || !a) return <Navigate to="/user/trainings" replace />;
  const st = assignmentStatus(t, a);
  if (!result && (st === 'Concluído' || st === 'Reprovado')) return <Navigate to="/user/trainings" replace />;

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await complianceService.submitTraining(clientId, t.id, answers);
      applyServerState(res.data, res.version, res.sectionHashes);
      setResult({
        score: res.score,
        passed: res.passed,
        attempts: res.attempts,
        maxAttempts: res.maxAttempts,
        review: res.review || [],
      });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Erro ao enviar respostas do treinamento.';
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const attemptsLeft = t.maxAttempts - a.attempts;
  const reviewByQ = new Map((result?.review || []).map((r) => [r.questionId, r]));

  return (
    <div className="mx-auto max-w-[720px] px-4 py-6">
      <button onClick={() => nav('/user/trainings')} className="mb-3 text-xs text-slate-500 hover:underline">← Meus treinamentos</button>
      <h1 className="text-xl font-bold">{t.title}</h1>
      <p className="mb-3 text-sm text-slate-500">{t.description}</p>
      {t.material && <a href={t.material.startsWith('http') ? t.material : undefined} target="_blank" rel="noreferrer" className="mb-4 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700"><ExternalLink className="h-3.5 w-3.5" />Material do treinamento</a>}
      {result ? (
        <Card className={cx('p-6 text-center', result.passed ? 'border-green-200' : 'border-red-200')}>
          {result.passed ? <Award className="mx-auto mb-2 h-12 w-12 text-green-500" /> : <AlertTriangle className="mx-auto mb-2 h-12 w-12 text-red-500" />}
          <div className="text-3xl font-bold">{result.score}%</div>
          <div className={cx('font-semibold', result.passed ? 'text-green-700' : 'text-red-600')}>{result.passed ? 'Aprovado!' : 'Não atingiu a nota mínima'}</div>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{result.passed ? t.approvalMsg : t.failMsg}</p>
          {!result.passed && <p className="mt-1 text-xs text-slate-400">{result.maxAttempts - result.attempts > 0 ? `Você ainda tem ${result.maxAttempts - result.attempts} tentativa(s).` : 'Limite de tentativas atingido — fale com o gestor.'}</p>}
          {t.showAnswers && result.review.length > 0 && (
            <div className="mt-5 space-y-2 text-left">
              {quiz.map(({ q }, i) => {
                const rev = reviewByQ.get(q.id);
                const ok = Boolean(rev?.correct);
                const correctText = rev?.correctOption !== undefined ? q.options[rev.correctOption] : '—';
                return (
                  <div key={q.id} className={cx('rounded-lg border p-3 text-sm', ok ? 'border-green-200 bg-green-50/50' : 'border-red-200 bg-red-50/50')}>
                    <div className="font-medium">{i + 1}. {q.text}</div>
                    <div className="mt-1 text-xs">{ok ? '✓ Correta' : <>✕ Sua resposta: {q.options[answers[q.id]] ?? '—'} · <b>Correta: {correctText}</b></>}</div>
                    {rev?.explanation && <div className="mt-1 text-xs text-slate-600"><b className="text-blue-700">Explicação:</b> {rev.explanation}</div>}
                  </div>
                );
              })}
            </div>
          )}
          <Button className="mt-5" onClick={() => nav('/user/trainings')}>Voltar</Button>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600"><span>{quiz.length} questões</span><span>· nota mínima {t.minScore}%</span><span>· tentativa {a.attempts + 1} de {t.maxAttempts}</span>{t.timeLimit && <span>· limite {t.timeLimit} min</span>}<span className="ml-auto">{Object.keys(answers).length}/{quiz.length} respondidas</span></div>
          <Progress value={(Object.keys(answers).length / quiz.length) * 100} className="mb-4" />
          <div className="space-y-3">{quiz.map(({ q, order }, i) => (
            <Card key={q.id} className="p-4"><div className="mb-3 text-sm font-medium">{i + 1}. {q.text}</div>
              <div className="space-y-1.5">{order.map(oi => <label key={oi} className={cx('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', answers[q.id] === oi ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:bg-slate-50')}><input type="radio" name={q.id} className="accent-blue-600" checked={answers[q.id] === oi} onChange={() => setAnswers({ ...answers, [q.id]: oi })} />{q.options[oi]}</label>)}</div>
            </Card>
          ))}</div>
          <div className="mt-5 flex justify-end"><Button size="lg" loading={submitting} disabled={Object.keys(answers).length < quiz.length || attemptsLeft <= 0 || submitting} onClick={submit}>Enviar respostas</Button></div>
        </>
      )}
    </div>
  );
}

export function MySupport() {
  const [open, setOpen] = useState<number | null>(null);
  const [q, setQ] = useState(''); const [loading, setLoading] = useState(false); const [ans, setAns] = useState('');
  const ask = async () => {
    const question = q.trim();
    if (!question || loading) return;
    setLoading(true);
    try {
      const a = await askComplianceAssistant(question, FAQ);
      setAns(a);
    } catch {
      const hit = FAQ.find(([fq]) => fq.toLowerCase().split(/\W+/).filter(w => w.length > 4).some(w => question.toLowerCase().includes(w)));
      setAns(hit ? hit[2] : 'Não encontrei uma resposta exata. Use o botão "Sugestões" no topo para falar com a equipe.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="mx-auto max-w-[680px] px-4 py-6">
      <h1 className="text-lg font-bold">Suporte</h1>
      <p className="mb-4 text-xs text-slate-500">Tire dúvidas sobre a plataforma e sobre as normas ISO.</p>
      <Card className="mb-4 p-4"><div className="flex gap-2"><input className="input" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()} placeholder="Pergunte algo..." /><button onClick={ask} disabled={!q.trim() || loading} className="rounded-lg bg-blue-600 px-3 text-white disabled:bg-blue-300">{loading ? <Loader2 className="h-4 w-4 animate-[spin_1s_linear_infinite]" /> : <Send className="h-4 w-4" />}</button></div>{ans && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">{ans}</p>}</Card>
      <Card className="p-4"><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4" />Perguntas Frequentes</div>
        {FAQ.map(([fq, tag, a], i) => <div key={fq} className="mb-2 rounded-lg border border-slate-200"><button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs"><CircleHelp className="h-3.5 w-3.5 text-blue-500" /><span className="flex-1 font-medium">{fq}</span><span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-400"><Tag className="h-2.5 w-2.5" />{tag}</span><ChevronDown className={cx('h-3.5 w-3.5 text-slate-400', open === i && 'rotate-180')} /></button>{open === i && <p className="border-t border-slate-100 px-3 py-2.5 text-xs text-slate-600">{a}</p>}</div>)}
      </Card>
    </div>
  );
}

export function MyNorm() {
  const { id } = useParams();
  const d = useData();
  const { me } = useStore();
  const n = normById(Number(id));
  if (!n || !d.activeNorms.includes(n.id)) return <Navigate to="/user/painel" replace />;
  const groups = n.clauses.reduce<Record<string, typeof n.clauses>>((acc, c) => { (acc[groupOfClause(c.code)] ||= []).push(c); return acc; }, {});
  return (
    <div className="mx-auto max-w-[800px] px-4 py-6">
      <div className={cx('mb-5 rounded-xl bg-gradient-to-r p-5 text-white', n.color.hero)}><div className="text-xs opacity-80">{n.name} · Versão {n.version}</div><h1 className="text-lg font-bold">{n.name} — {n.title}</h1></div>
      {Object.entries(groups).map(([g, cls]) => (
        <Card key={g} className="mb-3 p-4"><div className="mb-2 text-sm font-bold text-slate-700">{g === 'A' ? '' : `${g}. `}{CLAUSE_GROUPS[g]}</div>
          {cls.map(c => { const del = d.delegations.find(x => x.normId === n.id && x.code === c.code); const mine = !!me.userId && del?.ownerId === me.userId; return (
            <div key={c.code} className={cx('flex items-center gap-3 border-b border-slate-50 py-2 text-sm', mine && 'bg-blue-50/50')}><span className="w-14 font-mono text-xs text-slate-400">{c.code}</span><span className="flex-1">{c.title}</span>{mine && <Badge color="blue">Sob sua responsabilidade</Badge>}{del && !mine && <span className="text-xs text-slate-400">{userById(d, del.ownerId)?.name ?? 'Sem responsável'}</span>}</div>
          ); })}
        </Card>
      ))}
    </div>
  );
}
