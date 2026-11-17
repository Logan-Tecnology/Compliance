import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Sparkles, Globe, BookMarked, Building2, BadgeCheck, ArrowRight, Loader2 } from 'lucide-react';
import { useStore, useData, uid } from '@/store/complianceStore';
import { NORMS, PRIVACY_MODULES, type NormDef, CLAUSE_GROUPS, groupOfClause } from '@/data/compliance/norms';
import { Badge, Confirm, cx, Tabs, Toggle } from '@/components/compliance/ui';
import { aiService } from '@/services/aiService';
import type { Delegation } from '@/types/compliance';

export default function Norms() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<'all' | 'active' | 'available'>('all');
  const [selected, setSelected] = useState<number>(NORMS.find(n => !d.activeNorms.includes(n.id))?.id ?? NORMS[0].id);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [faqOpen, setFaqOpen] = useState(0);
  const [deact, setDeact] = useState<NormDef | null>(null);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const askAi = async () => {
    if (!aiQuestion.trim() || aiLoading) return;
    setAiLoading(true);
    setAiAnswer('');
    try {
      const res = await aiService.generate({
        prompt: `Dúvida sobre a norma ${sel.name} (${sel.title}): "${aiQuestion.trim()}"`,
        systemPrompt: `Você é um consultor líder e auditor especialista na norma ${sel.name} (${sel.title}).
Responda a dúvida de forma didática, precisa e prática em até 2 parágrafos objetivos em português.`,
        temperature: 0.6,
        maxTokens: 800,
      });
      if (res?.success && res.result) {
        setAiAnswer(res.result.trim());
      } else {
        setAiAnswer('Não foi possível obter uma resposta no momento. Tente novamente.');
      }
    } catch {
      setAiAnswer('Erro ao comunicar com a IA central. Verifique as configurações de IA no menu de Configurações.');
    } finally {
      setAiLoading(false);
    }
  };

  const ordered = [...NORMS].sort((a, b) => Number(d.activeNorms.includes(a.id)) - Number(d.activeNorms.includes(b.id)) || a.name.localeCompare(b.name));
  const list = ordered.filter(n => tab === 'all' || (tab === 'active' ? d.activeNorms.includes(n.id) : !d.activeNorms.includes(n.id)));
  const sel = NORMS.find(n => n.id === selected)!;

  const activate = (n: NormDef) => {
    update(x => {
      x.activeNorms.push(n.id);
      if (n.code === '27701') {
        const present = new Set((x.privacy || []).map(p => p.key));
        for (const module of PRIVACY_MODULES) {
          if (!present.has(module.key)) x.privacy.push({ key: module.key, ownerId: null, progress: 0, content: '' });
        }
      }
      const existing = new Set(x.delegations.filter(dd => dd.normId === n.id).map(dd => dd.code));
      const add: Delegation[] = n.clauses.filter(c => !existing.has(c.code)).map(c => ({ id: uid('d'), normId: n.id, code: c.code, title: c.title, ownerId: null, status: 'sem_dono', due: null, inSgd: false, lastActivity: null }));
      x.delegations.push(...add);
      if (x.sgiItems.length === 0) {
        ['Estrutura do SGI', 'Escopo Formal', 'Partes Interessadas', 'Política', 'Matriz RACI', 'Liderança e Comprometimento', 'Programa de Conscientização', 'Riscos', 'Objetivos e Indicadores', 'Análise Crítica', 'Comunicação']
          .forEach(t => x.sgiItems.push({ id: uid('sgi'), title: t, status: 'sem_dono', ownerId: null, module: 'estrutura' }));
      }
      x.firstSteps[1].done = true;
    });
    log('Norma', 'Norma ativada', `#${n.id}`);
    toast(`${n.name} ativada — cláusulas e requisitos carregados`);
  };
  const deactivate = (n: NormDef) => {
    update(x => { x.activeNorms = x.activeNorms.filter(id => id !== n.id); });
    log('Norma', 'Norma desativada', `#${n.id}`);
    toast(`${n.name} desativada`, 'info');
  };

  return (
    <div className="flex min-h-full">
      <div className="flex-1">
        <div className="flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="text-[11px] text-slate-400">Início / <span className="text-slate-700">Minhas Normas</span></div>
            <h1 className="text-[15px] font-bold">Minhas Normas</h1>
            <p className="text-xs text-slate-500">Explore, ative e gerencie as normas ISO disponíveis na plataforma.</p>
            <div className="mt-3">
              <Tabs variant="pill" value={tab} onChange={setTab} tabs={[
                { key: 'all', label: <>Todas as normas <span className="rounded-full bg-white/20 px-1.5 text-[10px]">{NORMS.length}</span></> },
                { key: 'active', label: <>Ativas <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-500">{d.activeNorms.length}</span></> },
                { key: 'available', label: <>Disponíveis <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-500">{NORMS.length - d.activeNorms.length}</span></> },
              ]} />
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2 text-center">
            <div className="text-[10px] font-bold uppercase text-blue-700">Normas ativas</div>
            <div className="mt-1 flex items-center gap-1">{NORMS.map(n => <span key={n.id} className={cx('h-3.5 w-3.5 rounded-full border-2', d.activeNorms.includes(n.id) ? 'border-blue-600 bg-blue-600' : 'border-blue-300 bg-white')} />)}<span className="ml-1 text-sm font-bold text-blue-700">{d.activeNorms.length} / {NORMS.length}</span></div>
          </div>
        </div>

        <div className="space-y-3 p-5">
          {list.map(n => {
            const active = d.activeNorms.includes(n.id);
            const isSel = selected === n.id;
            return (
              <div key={n.id} onClick={() => setSelected(n.id)} className={cx('cursor-pointer rounded-xl border-2 transition', n.color.bg, isSel ? (active ? 'border-blue-300' : 'border-green-300') : 'border-transparent shadow-sm', 'bg-opacity-60')}>
                <div className="flex items-center gap-4 px-4 py-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-xl shadow-sm">{n.emoji}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2"><span className={cx('text-[15px] font-bold', n.color.text)}>{n.name}</span><span className="font-mono text-[10px] text-slate-400">v{n.version}</span>
                      {active ? <Badge color="green">Ativa</Badge> : <Badge color="white">Disponível</Badge>}<span className={cx('h-1.5 w-5 rounded-full opacity-40', n.color.dot)} /></div>
                    <div className="text-[13px] text-slate-700">{n.name} — {n.title}</div>
                  </div>
                  <div className="hidden items-center gap-2 md:flex">
                    <div className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-center"><div className={cx('font-bold', n.color.text)}>{n.clausesCount}</div><div className="text-[9px] text-slate-400">Cláusulas</div></div>
                    <div className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-center"><div className={cx('font-bold', n.color.text)}>{n.requirementsCount}</div><div className="text-[9px] text-slate-400">Requisitos</div></div>
                  </div>
                  <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                    {active ? (
                      <div className="flex items-center gap-2">
                        <Toggle on color="green" onChange={() => setDeact(n)} />
                        <button onClick={() => nav(`/norms/${n.id}`)} className="flex items-center gap-1 text-sm font-semibold text-slate-800 hover:text-blue-700">Gerenciar <ArrowRight className="h-3.5 w-3.5" /></button>
                      </div>
                    ) : (
                      <button onClick={() => activate(n)} className="flex items-center gap-2 rounded-md bg-blue-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-800"><span className="flex h-4 w-7 items-center rounded-full bg-blue-900/40 px-0.5"><span className="h-3 w-3 rounded-full bg-white" /></span>Ativar</button>
                    )}
                    <button onClick={() => setExpanded(expanded === n.id ? null : n.id)} className="p-1 text-slate-400">{expanded === n.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
                  </div>
                </div>
                {expanded === n.id && (
                  <div className="border-t border-white/60 bg-white/70 px-5 py-4" onClick={e => e.stopPropagation()}>
                    {Object.entries(n.clauses.reduce<Record<string, typeof n.clauses>>((acc, c) => { const g = groupOfClause(c.code); (acc[g] ||= []).push(c); return acc; }, {})).map(([g, cls]) => (
                      <div key={g} className="mb-3">
                        <div className="mb-1 text-xs font-bold text-slate-700">{g === 'A' ? '' : `${g}. `}{CLAUSE_GROUPS[g]}</div>
                        <div className="grid grid-cols-1 gap-1 md:grid-cols-2">{cls.map(c => <div key={c.code} className="text-xs text-slate-600"><span className="font-mono text-slate-400">{c.code}</span> {c.title}</div>)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right info panel */}
      <aside className="hidden w-80 shrink-0 border-l border-slate-200 bg-white lg:block">
        <div className="flex items-center gap-2 border-b border-green-100 bg-green-50/50 px-4 py-3"><span className="text-lg">{sel.emoji}</span><div><div className="text-sm font-bold">{sel.name}</div><div className="text-[11px] text-slate-500">Informações e recursos</div></div></div>
        <div className="space-y-5 p-4">
          <div>
            <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-slate-500"><Sparkles className="h-3.5 w-3.5 text-amber-500" />PERGUNTAR À IA ({sel.name})</div>
            <div className="flex gap-2">
              <input
                value={aiQuestion}
                onChange={e => setAiQuestion(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && askAi()}
                placeholder={`Dúvidas sobre ${sel.name}...`}
                className="input text-xs"
                disabled={aiLoading}
              />
              <button
                disabled={aiLoading || !aiQuestion.trim()}
                onClick={askAi}
                className="rounded-lg bg-blue-600 px-3 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              </button>
            </div>
            {aiAnswer && (
              <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50/70 p-2.5 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                {aiAnswer}
              </div>
            )}
            <p className="mt-1.5 text-[11px] text-slate-400">Consultor especialista conectado à IA central</p>
          </div>
          <div>
            <div className="mb-2 text-[11px] font-bold text-slate-500">DÚVIDAS FREQUENTES</div>
            {sel.faq.map((f, i) => (
              <div key={f.q} className="mb-2 rounded-lg border border-slate-200">
                <button onClick={() => setFaqOpen(faqOpen === i ? -1 : i)} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-slate-800">{f.q}{faqOpen === i ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}</button>
                {faqOpen === i && <p className="border-t border-slate-100 px-3 py-2.5 text-xs text-slate-600">{f.a}</p>}
              </div>
            ))}
          </div>
          <div>
            <div className="mb-2 text-[11px] font-bold text-slate-500">LINKS OFICIAIS</div>
            <a href="https://www.iso.org" target="_blank" rel="noreferrer" className="mb-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium hover:bg-slate-50"><Globe className="h-3.5 w-3.5 text-blue-500" />ISO — Site oficial da norma</a>
            <a href="https://www.abntcatalogo.com.br" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium hover:bg-slate-50"><BookMarked className="h-3.5 w-3.5 text-green-600" />ABNT — Adquirir norma em PT-BR</a>
          </div>
          <div className="rounded-xl border border-green-100 bg-green-50/50 p-3">
            <div className="text-[10px] font-bold uppercase text-green-700">Tempo estimado de certificação</div>
            <div className="mt-1 font-bold text-green-800">{sel.certTime}</div>
            <div className="text-[11px] text-green-700">Varia conforme maturidade dos processos</div>
          </div>
          <div>
            <div className="mb-2 text-[11px] font-bold text-slate-500">REDE DE PARCEIROS</div>
            {[['Consultorias Especializadas na Norma', 'Parceiros certificados Logan Compliance', Building2], ['Certificadoras da Norma', 'Organismos acreditados pelo Inmetro', BadgeCheck]].map(([t, s, I]) => {
              const Ic = I as typeof Building2;
              return <div key={t as string} className="mb-2 flex items-center gap-3 rounded-lg border border-slate-200 p-3"><Ic className="h-5 w-5 text-slate-400" /><div className="flex-1"><div className="text-xs font-medium">{t as string}</div><div className="text-[10px] text-slate-400">{s as string}</div></div><Badge color="amber">Em breve</Badge></div>;
            })}
          </div>
        </div>
      </aside>
      <Confirm open={!!deact} onClose={() => setDeact(null)} onConfirm={() => deact && deactivate(deact)} danger confirmLabel="Desativar"
        title={`Desativar ${deact?.name}?`} message="A norma deixará de aparecer no menu e nos painéis. As delegações e documentos já criados serão preservados e voltarão a aparecer se a norma for reativada." />
    </div>
  );
}
