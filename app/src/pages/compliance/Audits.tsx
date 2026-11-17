import { useRef, useState } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ClipboardCheck, Plus, Clock, Play, CheckCircle2, ChevronRight, ChevronLeft, Shield, CalendarDays, Sparkles, Upload, SquareCheck, AlertTriangle, FileText, Printer, Trash2, Info, ListPlus, Paperclip, ExternalLink } from 'lucide-react';
import { useStore, useData, activeNormDefs, fmtDate, uid, todayISO, userById, activeUsers } from '@/store/complianceStore';
import { Badge, Button, Card, Confirm, cx, Field, Modal } from '@/components/compliance/ui';
import { normById } from '@/data/compliance/norms';
import { generateAuditChecklistWithAI } from '@/data/compliance/docgen';
import { complianceStorage } from '@/services/complianceStorage';
import { documentService } from '@/services/documentService';
import { generateJson } from '@/lib/complianceAi';
import type { Audit, AuditChecklistItem } from '@/types/compliance';

const statusColor = (s: Audit['status']) => (s === 'Planejada' ? 'blue' : s === 'Em andamento' ? 'orange' : 'green') as 'blue' | 'orange' | 'green';

const QUESTION_TEMPLATES = [
  (t: string) => `Existe evidência documentada de que "${t.toLowerCase()}" está definido e implementado?`,
  (t: string) => `Os responsáveis por "${t.toLowerCase()}" conhecem suas atribuições e há registros que comprovem a execução?`,
  (t: string) => `O processo de "${t.toLowerCase()}" é monitorado e analisado criticamente com periodicidade definida?`,
];

export function Audits() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const norms = activeNormDefs(d);
  const [f, setF] = useState({ title: '', normId: '', type: 'Auditoria Interna' as Audit['type'], date: '', scope: '', auditorId: '' });
  const counts = { p: d.audits.filter(a => a.status === 'Planejada').length, e: d.audits.filter(a => a.status === 'Em andamento').length, c: d.audits.filter(a => a.status === 'Concluída').length };

  const create = () => {
    const id = uid('a');
    update(x => {
      x.audits.unshift({ id, title: f.title.trim(), status: 'Planejada', type: f.type, normId: Number(f.normId), date: f.date, startedAt: null, scope: f.scope, auditorId: f.auditorId || null, checklist: [], evidences: [], ncs: [], planFile: null });
      const st = x.journey.find(s => s.id === 6); if (st) st.checklist[0].done = true;
    });
    log('Auditoria', 'Auditoria criada'); toast('Auditoria criada'); setOpen(false); nav(`/audits/${id}`);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-5 flex items-start justify-between">
        <div><h1 className="flex items-center gap-2 text-2xl font-bold"><ClipboardCheck className="h-6 w-6 text-blue-600" />Auditorias</h1><p className="text-sm text-slate-500">Gerencie ciclos completos de auditoria interna com apoio de IA</p></div>
        <Button onClick={() => { if (!norms.length) { toast('Ative uma norma antes de criar auditorias', 'error'); return; } setF({ title: '', normId: String(norms[0].id), type: 'Auditoria Interna', date: '', scope: '', auditorId: '' }); setOpen(true); }}><Plus className="h-4 w-4" />Nova Auditoria</Button>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-4">
        {[[counts.p, 'Planejadas', Clock, 'bg-blue-50 text-blue-600'], [counts.e, 'Em andamento', Play, 'bg-orange-50 text-orange-500'], [counts.c, 'Concluídas', CheckCircle2, 'bg-green-50 text-green-600']].map(([v, l, I, c]) => {
          const Ic = I as typeof Clock;
          return <Card key={l as string} className="flex items-center gap-3 p-4"><span className={cx('flex h-10 w-10 items-center justify-center rounded-lg', c as string)}><Ic className="h-5 w-5" /></span><div><div className="text-xl font-bold">{v as number}</div><div className="text-sm text-slate-500">{l as string}</div></div></Card>;
        })}
      </div>
      <div className="space-y-3">
        {d.audits.length === 0 && <Card className="p-10 text-center text-sm text-slate-400">Nenhuma auditoria cadastrada.</Card>}
        {d.audits.map(a => { const n = normById(a.normId); return (
          <button key={a.id} onClick={() => nav(`/audits/${a.id}`)} className="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-200">
            <span className={cx('flex h-10 w-10 items-center justify-center rounded-lg', a.status === 'Concluída' ? 'bg-green-50 text-green-600' : a.status === 'Em andamento' ? 'bg-orange-50 text-orange-500' : 'bg-blue-50 text-blue-600')}>{a.status === 'Concluída' ? <CheckCircle2 className="h-5 w-5" /> : a.status === 'Em andamento' ? <Play className="h-5 w-5" /> : <Clock className="h-5 w-5" />}</span>
            <div className="flex-1">
              <div className="flex items-center gap-2"><span className="font-semibold">{a.title}</span><Badge color={statusColor(a.status)}>{a.status}</Badge><Badge color="white">{a.type}</Badge></div>
              <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-500"><span className="flex items-center gap-1"><Shield className="h-3 w-3" />{n.name} — {n.name} — {n.title}</span><span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{fmtDate(a.date)}</span><span>{a.scope}</span></div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        ); })}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Nova Auditoria"
        footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button disabled={!f.title.trim() || !f.date || !f.normId} onClick={create}>Criar Auditoria</Button></>}>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><Field label="Título" required><input autoFocus className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Ex: Auditoria Interna 2026 — Ciclo 1" /></Field></div>
          <Field label="Norma" required><select className="input" value={f.normId} onChange={e => setF({ ...f, normId: e.target.value })}>{norms.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>
          <Field label="Tipo"><select className="input" value={f.type} onChange={e => setF({ ...f, type: e.target.value as Audit['type'] })}><option>Auditoria Interna</option><option>Auditoria Simulada</option><option>Auditoria Externa</option></select></Field>
          <Field label="Data prevista" required><input type="date" className="input" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Auditor líder"><select className="input" value={f.auditorId} onChange={e => setF({ ...f, auditorId: e.target.value })}><option value="">—</option>{activeUsers(d).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <div className="col-span-2"><Field label="Escopo"><textarea className="input h-20" value={f.scope} onChange={e => setF({ ...f, scope: e.target.value })} placeholder="Processos, unidades e cláusulas que serão auditados..." /></Field></div>
        </div>
      </Modal>
    </div>
  );
}

type Tab = 'plan' | 'exec' | 'evid' | 'ncs' | 'report';

export function AuditDetail() {
  const { id } = useParams();
  const d = useData();
  const { update, log, toast, clientId } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('plan');
  const [gen, setGen] = useState(false);
  const [uploadingPlan, setUploadingPlan] = useState(false);
  const [evOpen, setEvOpen] = useState(false);
  const [ncOpen, setNcOpen] = useState<{ clause: string; description: string } | null>(null);
  const [concludeOpen, setConcludeOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const a = d.audits.find(x => x.id === id);
  if (!a) return <Navigate to="/audits" replace />;
  const n = normById(a.normId);
  const mut = (fn: (au: Audit) => void) => update(x => { fn(x.audits.find(y => y.id === a.id)!); });
  const answered = a.checklist.filter(c => c.answer).length;
  const conf = a.checklist.filter(c => c.answer && c.answer !== 'NA').length ? Math.round((a.checklist.filter(c => c.answer === 'C').length / a.checklist.filter(c => c.answer && c.answer !== 'NA').length) * 100) : null;

  const generate = async () => {
    setGen(true);
    try {
      const items = await generateAuditChecklistWithAI(n.name, a.scope || n.title, d.company.name || 'Organização');
      mut(au => {
        au.checklist = items.map(it => ({
          id: it.id,
          clause: it.clause,
          question: `${it.question} (Critério: ${it.requirement})`,
          answer: null
        }));
      });
      update(x => { const st = x.journey.find(s => s.id === 6); if (st) st.checklist[2].done = true; });
      log('Auditoria', 'Checklist gerado com IA Gemini');
      toast(`${items.length} perguntas técnicas geradas com a IA central`);
      setTab('exec');
    } catch {
      const fallbackItems: AuditChecklistItem[] = n.clauses.flatMap((c, i) => [{ id: uid('ck'), clause: c.code, question: QUESTION_TEMPLATES[i % 3](c.title), answer: null }]);
      mut(au => { au.checklist = fallbackItems; });
      toast(`${fallbackItems.length} perguntas geradas com modelo padrão`);
      setTab('exec');
    } finally {
      setGen(false);
    }
  };

  const importPlan = async (file: File) => {
    if (!/\.pdf$/i.test(file.name)) { toast('Envie o plano de auditoria em PDF', 'error'); return; }
    setUploadingPlan(true);
    toast('Enviando plano de auditoria para o Cloudflare R2...', 'info');
    try {
      const res = await complianceStorage.uploadFile(clientId, file, 'audits');
      let extractedClauses: { clause: string; description: string }[] = [];
      let usedAi = false;
      try {
        const conv = await documentService.convertFile(file);
        const text = (conv?.markdown || '').trim();
        if (text.length > 20) {
          const clauseList = n.clauses.map(c => `${c.code} — ${c.title}`).join('\n');
          const aiItems = await generateJson<{ clause: string; description: string }[]>(
            `Norma: ${n.name} (${n.title})\nCláusulas disponíveis:\n${clauseList}\n\nConteúdo extraído do Plano de Auditoria ("${file.name}"):\n"""\n${text.slice(0, 10000)}\n"""`,
            'Analise o plano de auditoria e identifique as cláusulas da norma listadas acima que serão auditadas. Retorne um array JSON (máx. 15 itens) onde cada objeto tem "clause" (código exato da cláusula, ex: "4.1", "7.5", "A.8.1") e "description" (descrição objetiva da evidência esperada para essa cláusula neste plano).',
            1500,
            0.2,
          );
          const validCodes = new Map(n.clauses.map(c => [c.code.toLowerCase(), c]));
          if (Array.isArray(aiItems)) {
            extractedClauses = aiItems
              .filter(it => typeof it?.clause === 'string' && it.clause.trim())
              .map(it => {
                const code = it.clause.trim().replace(/^§/, '');
                const matched = validCodes.get(code.toLowerCase());
                return {
                  clause: matched ? matched.code : code,
                  description: typeof it.description === 'string' && it.description.trim()
                    ? it.description.trim()
                    : `Evidência para ${matched ? `${matched.code} — ${matched.title}` : code}`,
                };
              });
            usedAi = extractedClauses.length > 0;
          }
        }
      } catch (aiErr) {
        console.warn('[Audits] Extração de cláusulas do plano via IA indisponível, aplicando fallback:', aiErr);
      }

      if (!extractedClauses.length) {
        extractedClauses = n.clauses.slice(0, Math.min(8, n.clauses.length)).map(c => ({
          clause: c.code,
          description: `Evidência para ${c.code} — ${c.title}`,
        }));
      }

      mut(au => {
        au.planFile = file.name;
        au.planFileUrl = res.url || res.proxyUrl;
        extractedClauses.forEach(c => {
          if (!au.evidences.some(e => e.clause === c.clause)) {
            au.evidences.push({
              id: uid('ev'),
              clause: c.clause,
              description: c.description,
              status: 'Pendente'
            });
          }
        });
      });
      update(x => { const st = x.journey.find(s => s.id === 6); if (st) st.checklist[2].done = true; });
      log('Auditoria', usedAi ? 'Plano salvo no R2 e cláusulas extraídas com IA' : 'Plano salvo no R2');
      toast(
        usedAi
          ? `Plano salvo no R2 e ${extractedClauses.length} cláusula(s) extraída(s) pela IA!`
          : `Plano salvo no R2 (compliance/${clientId}/audits/) e tracker de evidências criado!`,
        'success',
      );
      setTab('evid');
    } catch (err) {
      console.error(err);
      toast('Falha ao armazenar plano no R2. Verifique a conexão com o servidor.', 'error');
    } finally {
      setUploadingPlan(false);
    }
  };
  const answer = (ck: AuditChecklistItem, v: 'C' | 'NC' | 'NA') => {
    if (a.status === 'Concluída') return;
    mut(au => { au.checklist.find(c => c.id === ck.id)!.answer = v; if (au.status === 'Planejada') { au.status = 'Em andamento'; au.startedAt = todayISO(); } });
    if (v === 'NC') setNcOpen({ clause: ck.clause, description: `Não atendimento: ${ck.question}` });
  };

  return (
    <div className="mx-auto max-w-[900px] px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-4"><button onClick={() => nav('/audits')} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"><ChevronLeft className="h-3.5 w-3.5" />Auditorias</button><span className="text-slate-300">/</span><h1 className="text-lg font-bold">{a.title}</h1></div>
        <div className="flex items-center gap-2"><Badge color={statusColor(a.status)} className="rounded-md">{a.status}</Badge><button onClick={() => setDelOpen(true)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div>
      </div>
      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {([['plan', 'Planejamento', ClipboardCheck], ['exec', 'Execução', SquareCheck], ['evid', `Evidências (${a.evidences.length})`, Shield], ['ncs', `NCs (${a.ncs.length})`, AlertTriangle], ['report', 'Relatório', FileText]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm', tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600')}><I className="h-4 w-4" />{l}</button>
        ))}
      </div>

      {tab === 'plan' && (
        <div className="space-y-4">
          <Card className="grid grid-cols-2 gap-x-10 gap-y-3 p-5 text-sm">
            <div><span className="text-slate-500">Norma:</span> <b className="font-medium">{n.name} — {n.name} — {n.title}</b></div>
            <div><span className="text-slate-500">Tipo:</span> <span className="font-medium">{a.type}</span></div>
            <div><span className="text-slate-500">Status:</span> <span className={a.status === 'Em andamento' ? 'text-orange-600' : a.status === 'Concluída' ? 'text-green-600' : 'text-blue-600'}>{a.status}</span></div>
            <div><span className="text-slate-500">Data prevista:</span> <span className="font-medium">{fmtDate(a.date)}</span></div>
            <div><span className="text-slate-500">Iniciada em:</span> <span className="font-medium">{fmtDate(a.startedAt)}</span></div>
            <div><span className="text-slate-500">Auditor:</span> <span className="font-medium">{userById(d, a.auditorId)?.name ?? '—'}</span></div>
            <div className="col-span-2"><span className="text-slate-500">Escopo:</span> <span className="font-medium">{a.scope || '—'}</span></div>
            {a.status === 'Planejada' && <div className="col-span-2"><Button size="sm" variant="success" onClick={() => { mut(au => { au.status = 'Em andamento'; au.startedAt = todayISO(); }); update(x => { const st = x.journey.find(s => s.id === 6); if (st) st.checklist[1].done = true; }); log('Auditoria', 'Auditoria iniciada'); toast('Auditoria iniciada — responsáveis notificados'); }}><Play className="h-3.5 w-3.5" />Iniciar auditoria</Button></div>}
          </Card>
          <Card className="p-5">
            <div className="mb-1 flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-purple-600" />Checklist de Auditoria</div>
            <p className="mb-3 text-sm text-slate-500">A IA gera perguntas de auditoria específicas para a {n.name}, organizadas por cláusula, com base nos requisitos da norma.</p>
            {a.checklist.length > 0 && <p className="mb-3 text-xs text-green-700">✓ Checklist com {a.checklist.length} perguntas gerado · {answered} respondidas</p>}
            <Button variant="ai" size="sm" loading={gen} disabled={a.status === 'Concluída'} onClick={generate}><Sparkles className="h-4 w-4" />{a.checklist.length ? 'Gerar novamente com IA' : 'Gerar Checklist com IA'}</Button>
          </Card>
          <Card className="p-5">
            <div className="mb-1 flex items-center gap-2 font-semibold"><Upload className="h-4 w-4 text-blue-600" />Plano de Auditoria (PDF)</div>
            <p className="mb-3 text-sm text-slate-500">Importe o plano de auditoria em PDF. O arquivo é armazenado no Cloudflare R2 e a IA irá extrair as cláusulas auditadas criando o tracker de evidências.</p>
            {a.planFile && (
              <div className="mb-3 flex items-center gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <Paperclip className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="font-medium truncate">{a.planFile}</span>
                {a.planFileUrl && (
                  <a href={a.planFileUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
                    Visualizar no R2 <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
            <Button variant="outline" size="sm" disabled={a.status === 'Concluída' || uploadingPlan} loading={uploadingPlan} onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" />{uploadingPlan ? 'Salvando no R2...' : 'Importar Plano PDF'}
            </Button>
            <input ref={fileRef} type="file" accept=".pdf" className="hidden" onChange={e => { const fl = e.target.files?.[0]; if (fl) importPlan(fl); e.target.value = ''; }} />
          </Card>
        </div>
      )}

      {tab === 'exec' && (
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm text-slate-600">{a.checklist.length ? <>{answered}/{a.checklist.length} perguntas respondidas{conf !== null && <> · conformidade parcial <b>{conf}%</b></>}</> : null}</div>
            {a.status !== 'Concluída' && <Button variant="success" onClick={() => setConcludeOpen(true)}><CheckCircle2 className="h-4 w-4" />Concluir Auditoria</Button>}
          </div>
          {a.checklist.length === 0 ? <Card className="p-10 text-center text-sm text-slate-400">Nenhum checklist gerado. <button onClick={() => setTab('plan')} className="font-semibold text-blue-700 hover:underline">Gere o checklist na aba Planejamento</button>.</Card> : (
            <div className="space-y-2">
              {a.checklist.map(ck => (
                <Card key={ck.id} className="flex items-center gap-4 px-4 py-3">
                  <span className="w-14 font-mono text-xs text-slate-400">§{ck.clause}</span>
                  <span className="flex-1 text-sm">{ck.question}</span>
                  <div className="flex gap-1">
                    {(['C', 'NC', 'NA'] as const).map(v => (
                      <button key={v} disabled={a.status === 'Concluída'} onClick={() => answer(ck, v)} className={cx('rounded-md border px-2.5 py-1 text-xs font-semibold', ck.answer === v ? (v === 'C' ? 'border-green-500 bg-green-500 text-white' : v === 'NC' ? 'border-red-500 bg-red-500 text-white' : 'border-slate-500 bg-slate-500 text-white') : 'border-slate-200 text-slate-500 hover:bg-slate-50')}>{v === 'C' ? 'Conforme' : v === 'NC' ? 'NC' : 'N/A'}</button>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'evid' && (
        <div>
          <div className="mb-3 flex items-start justify-between"><div><div className="font-semibold">Tracker de Evidências por Cláusula</div><div className="text-sm text-slate-500">Registre e valide as evidências para cada cláusula auditada.</div></div><Button size="sm" disabled={a.status === 'Concluída'} onClick={() => setEvOpen(true)}><Plus className="h-4 w-4" />Nova Evidência</Button></div>
          {a.evidences.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-slate-200 py-14 text-center"><Shield className="mb-3 h-8 w-8 text-slate-300" /><div className="font-medium text-slate-600">Nenhuma evidência registrada</div><div className="mb-3 text-sm text-slate-400">Importe o plano PDF na aba Planejamento ou adicione manualmente.</div><Button variant="outline" size="xs" onClick={() => setTab('plan')}>Ir para Planejamento</Button></div>
          ) : (
            <div className="space-y-2">
              {a.evidences.map(ev => (
                <Card key={ev.id} className="flex items-center gap-4 px-4 py-3">
                  <span className="w-14 font-mono text-xs text-slate-400">§{ev.clause}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800">{ev.description}</div>
                    {ev.fileUrl && (
                      <a href={ev.fileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline">
                        <Paperclip className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[240px]">{ev.fileName || 'Arquivo Comprobatório (R2)'}</span>
                        <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                      </a>
                    )}
                  </div>
                  <select disabled={a.status === 'Concluída'} value={ev.status} onChange={e => mut(au => { au.evidences.find(x => x.id === ev.id)!.status = e.target.value as typeof ev.status; })} className={cx('rounded-md border px-2 py-1 text-xs font-semibold', ev.status === 'Validada' ? 'border-green-200 bg-green-50 text-green-700' : ev.status === 'Rejeitada' ? 'border-red-200 bg-red-50 text-red-600' : 'border-amber-200 bg-amber-50 text-amber-700')}>
                    <option>Pendente</option><option>Validada</option><option>Rejeitada</option>
                  </select>
                  {a.status !== 'Concluída' && <button onClick={() => mut(au => { au.evidences = au.evidences.filter(x => x.id !== ev.id); })} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ncs' && (
        <div>
          <div className="mb-3 flex items-center justify-between"><div className="font-semibold">Não Conformidades</div><Button variant="danger" size="sm" disabled={a.status === 'Concluída'} onClick={() => setNcOpen({ clause: n.clauses[0].code, description: '' })}><Plus className="h-4 w-4" />Registrar NC</Button></div>
          {a.ncs.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center"><CheckCircle2 className="mb-3 h-10 w-10 text-green-500" /><div className="text-lg font-medium text-slate-700">Nenhuma não conformidade</div><div className="text-sm text-slate-400">Todos os itens avaliados estão em conformidade.</div></div>
          ) : (
            <div className="space-y-2">
              {a.ncs.map(nc => (
                <Card key={nc.id} className="flex items-center gap-4 px-4 py-3">
                  <AlertTriangle className={cx('h-4 w-4', nc.severity === 'Maior' ? 'text-red-600' : nc.severity === 'Menor' ? 'text-orange-500' : 'text-slate-400')} />
                  <span className="w-14 font-mono text-xs text-slate-400">§{nc.clause}</span><span className="flex-1 text-sm">{nc.description}</span>
                  <Badge color={nc.severity === 'Maior' ? 'red' : nc.severity === 'Menor' ? 'orange' : 'gray'}>NC {nc.severity}</Badge>
                  <button title="Criar plano de ação" onClick={() => { update(x => { x.actionPlans.unshift({ id: uid('ap'), title: `${a.title} — §${nc.clause}`, description: nc.description, nature: 'Corretiva', ncType: nc.severity === 'Maior' ? 'NC Maior' : nc.severity === 'Menor' ? 'NC Menor' : 'Observação', due: null, responsible: '', status: 'Aberto', createdAt: todayISO() }); }); log('Planos de Ação', 'Plano criado a partir de NC'); toast('Plano de ação corretiva criado'); }} className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"><ListPlus className="h-3 w-3" />Plano de ação</button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'report' && (a.status !== 'Concluída' ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800"><Info className="h-4 w-4" />Conclua a auditoria para gerar o relatório final.</div>
      ) : (
        <Card className="p-6 print:shadow-none">
          <div className="mb-4 flex items-start justify-between"><div><div className="text-xs text-slate-400">{d.company.name} · Relatório de Auditoria</div><h2 className="text-xl font-bold">{a.title}</h2><div className="text-sm text-slate-500">{n.name} — {n.title} · {a.type}</div></div><Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" />Imprimir / PDF</Button></div>
          <div className="mb-5 grid grid-cols-4 gap-3">
            {[[`${conf ?? 0}%`, 'Conformidade'], [a.checklist.length, 'Perguntas'], [a.evidences.filter(e => e.status === 'Validada').length + '/' + a.evidences.length, 'Evidências validadas'], [a.ncs.length, 'Não conformidades']].map(([v, l]) => <div key={l as string} className="rounded-lg bg-slate-50 p-3 text-center"><div className="text-xl font-bold">{v}</div><div className="text-[11px] text-slate-500">{l}</div></div>)}
          </div>
          <div className="space-y-1 text-sm"><p><b>Período:</b> {fmtDate(a.startedAt)} a {fmtDate(todayISO())}</p><p><b>Escopo:</b> {a.scope || '—'}</p><p><b>Auditor:</b> {userById(d, a.auditorId)?.name ?? '—'}</p></div>
          <h3 className="mb-2 mt-5 font-semibold">Não conformidades</h3>
          {a.ncs.length ? <ul className="list-disc pl-5 text-sm">{a.ncs.map(nc => <li key={nc.id}>§{nc.clause} — NC {nc.severity}: {nc.description}</li>)}</ul> : <p className="text-sm text-slate-500">Nenhuma não conformidade registrada.</p>}
          <h3 className="mb-2 mt-5 font-semibold">Conclusão</h3>
          <p className="text-sm text-slate-600">{(conf ?? 0) >= 80 && !a.ncs.some(x => x.severity === 'Maior') ? 'O sistema de gestão demonstra conformidade com os requisitos auditados e está apto a seguir para a auditoria de certificação, observadas as ações corretivas das NCs menores.' : 'Foram identificados gaps relevantes. Recomenda-se tratar as não conformidades por meio de planos de ação corretiva antes da auditoria de certificação.'}</p>
        </Card>
      ))}

      <EvidenceModal
        open={evOpen}
        onClose={() => setEvOpen(false)}
        clauses={n.clauses.map(c => c.code)}
        clientId={clientId}
        onSave={(clause, description, fileData) => {
          mut(au => {
            au.evidences.push({
              id: uid('ev'),
              clause,
              description,
              status: 'Pendente',
              fileUrl: fileData?.fileUrl ?? null,
              fileName: fileData?.fileName ?? null,
              fileKey: fileData?.fileKey ?? null,
              fileSize: fileData?.fileSize ?? null,
            });
          });
          log('Auditoria', 'Evidência registrada');
          toast('Evidência registrada' + (fileData ? ' com anexo no R2' : ''));
        }}
      />
      <NCModal data={ncOpen} onClose={() => setNcOpen(null)} clauses={n.clauses.map(c => c.code)} onSave={(clause, description, severity) => { mut(au => { au.ncs.push({ id: uid('nc'), clause, description, severity }); }); log('Auditoria', 'NC registrada'); toast('Não conformidade registrada', 'info'); }} />
      <Confirm open={concludeOpen} onClose={() => setConcludeOpen(false)} confirmLabel="Concluir" title="Concluir auditoria?"
        message={<>Após concluir, o checklist, as evidências e as NCs ficam bloqueados para edição e o relatório final é gerado.{a.checklist.length > answered && <><br /><br /><b className="text-amber-700">Atenção:</b> {a.checklist.length - answered} pergunta(s) ainda sem resposta.</>}</>}
        onConfirm={() => { mut(au => { au.status = 'Concluída'; if (!au.startedAt) au.startedAt = todayISO(); }); update(x => { const st = x.journey.find(s => s.id === 6); if (st) { st.checklist[3].done = true; st.completed = st.checklist.every(c => c.done); } }); log('Auditoria', 'Auditoria concluída'); toast('Auditoria concluída — relatório gerado'); setTab('report'); }} />
      <Confirm open={delOpen} onClose={() => setDelOpen(false)} danger confirmLabel="Excluir" title="Excluir auditoria?" message="A auditoria, o checklist, as evidências e as NCs serão excluídos permanentemente."
        onConfirm={() => { update(x => { x.audits = x.audits.filter(y => y.id !== a.id); }); log('Auditoria', 'Auditoria excluída'); toast('Auditoria excluída'); nav('/audits'); }} />
    </div>
  );
}

function EvidenceModal({
  open,
  onClose,
  clauses,
  clientId,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  clauses: string[];
  clientId: string;
  onSave: (c: string, d: string, fileData?: { fileUrl: string; fileName: string; fileKey: string; fileSize: number }) => void;
}) {
  const [c, setC] = useState(clauses[0]);
  const [desc, setDesc] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleSave = async () => {
    if (!desc.trim()) return;
    if (file) {
      setUploading(true);
      try {
        const res = await complianceStorage.uploadFile(clientId, file, 'audits');
        onSave(c, desc.trim(), {
          fileUrl: res.url || res.proxyUrl,
          fileName: file.name,
          fileKey: res.key,
          fileSize: res.size
        });
        setDesc('');
        setFile(null);
        onClose();
      } catch (err) {
        console.error('Falha no upload da evidência:', err);
      } finally {
        setUploading(false);
      }
    } else {
      onSave(c, desc.trim());
      setDesc('');
      setFile(null);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova Evidência de Auditoria"
      width="max-w-md"
      footer={<>
        <Button variant="outline" disabled={uploading} onClick={onClose}>Cancelar</Button>
        <Button disabled={!desc.trim() || uploading} loading={uploading} onClick={handleSave}>
          {uploading ? 'Salvando no R2...' : 'Registrar'}
        </Button>
      </>}
    >
      <div className="space-y-4">
        <Field label="Cláusula"><select className="input" value={c} onChange={e => setC(e.target.value)}>{clauses.map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Descrição da evidência" required><textarea className="input h-20" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Ex: Ata da análise crítica assinada pela direção e registros de medição" /></Field>
        <Field label="Anexo Comprobatório (Armazenamento Cloudflare R2)" hint={`Salvo em compliance/${clientId}/audits/`}>
          <input
            type="file"
            className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            onChange={e => setFile(e.target.files?.[0] || null)}
          />
        </Field>
      </div>
    </Modal>
  );
}

function NCModal({ data, onClose, clauses, onSave }: { data: { clause: string; description: string } | null; onClose: () => void; clauses: string[]; onSave: (c: string, d: string, s: 'Menor' | 'Maior' | 'Observação') => void }) {
  const [c, setC] = useState(''); const [desc, setDesc] = useState(''); const [sev, setSev] = useState<'Menor' | 'Maior' | 'Observação'>('Menor');
  const [lastKey, setLastKey] = useState<string | null>(null);
  const key = data ? data.clause + data.description : null;
  if (key !== lastKey) { setLastKey(key); if (data) { setC(data.clause); setDesc(data.description); setSev('Menor'); } }
  return (
    <Modal open={!!data} onClose={onClose} title="Registrar Não Conformidade" width="max-w-md" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button variant="danger" disabled={!desc.trim()} onClick={() => { onSave(c, desc.trim(), sev); onClose(); }}>Registrar NC</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3"><Field label="Cláusula"><select className="input" value={c} onChange={e => setC(e.target.value)}>{clauses.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Severidade"><select className="input" value={sev} onChange={e => setSev(e.target.value as typeof sev)}><option>Menor</option><option>Maior</option><option>Observação</option></select></Field></div>
        <Field label="Descrição" required><textarea className="input h-24" value={desc} onChange={e => setDesc(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
