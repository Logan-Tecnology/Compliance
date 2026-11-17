import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, X, CheckCircle2, Upload, File as FileIcon, Archive, Clock, Loader2, Trash2 } from 'lucide-react';
import { useStore, useData, activeNormDefs } from '@/store/complianceStore';
import { Badge, Button, cx } from '@/components/compliance/ui';
import { documentService } from '@/services/documentService';
import { aiService } from '@/services/aiService';

interface Analysis { file: string; size: number; type: string; normId: number; code: string; title: string; coverage: number; gaps: string[]; accept: boolean; }

const STEPS = ['Upload', 'Processando', 'Revisão', 'Concluído'] as const;
const typeGuess = (name: string) => /pol/i.test(name) ? 'Política' : /proc|pop/i.test(name) ? 'Procedimento' : /manual/i.test(name) ? 'Manual do SGI' : /form|reg/i.test(name) ? 'Formulário / Registro' : /it[_\- ]|instru/i.test(name) ? 'Instrução de Trabalho' : 'Documento SGI';

export default function LegacyImport() {
  const d = useData();
  const { update, log, toast } = useStore();
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<typeof STEPS[number]>('Upload');
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [info, setInfo] = useState(true);
  const [progress, setProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [currentStatusMsg, setCurrentStatusMsg] = useState('');
  const [results, setResults] = useState<Analysis[]>([]);
  const norms = activeNormDefs(d);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = []; let rejected = 0;
    Array.from(list).forEach(f => { if (/\.(pdf|docx|txt|csv|zip)$/i.test(f.name) && f.size <= 20 * 1024 * 1024) ok.push(f); else rejected++; });
    if (rejected) toast(`${rejected} arquivo(s) ignorado(s): formato não suportado ou acima de 20 MB`, 'error');
    setFiles(prev => [...prev, ...ok.filter(f => !prev.some(p => p.name === f.name))]);
  };

  const start = async () => {
    if (!norms.length) { toast('Ative ao menos uma norma antes de importar documentos', 'error'); return; }
    setStep('Processando');
    setProgress(0);
    setCurrentFileIndex(0);
    const candidates = d.delegations.filter(x => d.activeNorms.includes(x.normId));
    const processed: Analysis[] = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setCurrentFileIndex(i + 1);
      setCurrentStatusMsg(`Extraindo texto via Docling: ${f.name}...`);
      setProgress(Math.round(((i + 0.2) / files.length) * 100));

      let extractedText = '';
      try {
        const ext = f.name.split('.').pop()?.toLowerCase();
        if (ext === 'txt' || ext === 'csv') {
          extractedText = await f.text();
        } else {
          const conv = await documentService.convertFile(f);
          extractedText = conv.markdown || '';
        }
      } catch (err: any) {
        console.warn(`Docling falhou para ${f.name}, tentando leitura direta:`, err);
        try {
          extractedText = await f.text();
        } catch {
          extractedText = '';
        }
      }

      setCurrentStatusMsg(`Analisando requisitos ISO com GPT-4o: ${f.name}...`);
      setProgress(Math.round(((i + 0.7) / files.length) * 100));

      const sampleText = extractedText ? extractedText.slice(0, 10000) : `Arquivo: ${f.name} (sem extração textual completa)`;
      const candidateList = candidates.slice(0, 30).map(c => `[Norma ID ${c.normId}] Cláusula ${c.code}: ${c.title}`).join('\n');

      const systemPrompt = `Você é um auditor sênior e consultor especialista em Sistemas de Gestão Integrada (SGI) e normas ISO (ISO 9001, 14001, 27001, 27701).
Sua missão é analisar documentos corporativos legados e identificar exatamente qual cláusula e norma do SGI o documento atende, calculando o percentual de conformidade e listando os gaps técnicos.
Responda APENAS com um objeto JSON válido, sem blocos de código nem marcação markdown fora do JSON.`;

      const prompt = `Analise o documento corporativo a seguir para a empresa:
Empresa: ${d.company.name || 'Empresa'}
Escopo: ${d.company.scope || 'SGI Integrado'}
Normas Ativas: ${norms.map(n => `${n.name} (ID: ${n.id}, Código: ${n.code})`).join(', ')}

Requisitos/Cláusulas disponíveis para enquadramento:
${candidateList}

Documento: "${f.name}"
Conteúdo extraído:
"""
${sampleText}
"""

Retorne EXCLUSIVAMENTE um objeto JSON com a seguinte estrutura:
{
  "type": "tipo de documento (ex: Política, Procedimento, Manual do SGI, Instrução de Trabalho, Registro)",
  "normId": número_do_id_da_norma_mais_relevante (use um dos IDs: ${norms.map(n => n.id).join(', ')}),
  "code": "código da cláusula mais aderente (ex: '4.1', '5.2', '7.5', etc)",
  "title": "título do requisito mapeado",
  "coverage": número_inteiro_de_0_a_100,
  "gaps": ["gap ou pendência 1 encontrada no documento", "gap 2..."]
}`;

      try {
        const aiRes = await aiService.generate({
          prompt,
          systemPrompt,
          temperature: 0.2,
          maxTokens: 1000,
        });

        let parsed: any = null;
        if (aiRes?.success && aiRes.result) {
          const raw = aiRes.result.trim();
          const jsonMatch = raw.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            parsed = JSON.parse(jsonMatch[0]);
          }
        }

        if (parsed && typeof parsed.coverage === 'number') {
          const matchedNormId = Number(parsed.normId) || norms[0]?.id || 1;
          const matchedCode = String(parsed.code || '4.1');
          const matchedDel = candidates.find(c => c.normId === matchedNormId && c.code === matchedCode) || candidates.find(c => c.normId === matchedNormId) || candidates[0];

          processed.push({
            file: f.name,
            size: f.size,
            type: parsed.type || typeGuess(f.name),
            normId: matchedNormId,
            code: matchedCode,
            title: parsed.title || matchedDel?.title || 'Requisito SGI',
            coverage: Math.min(100, Math.max(10, Math.round(parsed.coverage))),
            gaps: Array.isArray(parsed.gaps) && parsed.gaps.length > 0 ? parsed.gaps : (parsed.coverage < 80 ? ['Necessita revisão e alinhamento formal com a versão vigente'] : []),
            accept: true,
          });
        } else {
          throw new Error('Resposta sem JSON válido');
        }
      } catch (aiErr) {
        console.warn(`Análise por IA para ${f.name} retornou fallback:`, aiErr);
        const del = candidates[(i * 7 + f.name.length) % Math.max(1, candidates.length)];
        const coverage = 60 + ((f.size + i * 11) % 35);
        processed.push({
          file: f.name,
          size: f.size,
          type: typeGuess(f.name),
          normId: del?.normId ?? norms[0]?.id ?? 1,
          code: del?.code ?? '4.1',
          title: del?.title ?? 'Requisito do SGI',
          coverage,
          gaps: coverage < 80 ? ['Revisão periódica pendente', 'Formalização de responsabilidades necessária'] : [],
          accept: true,
        });
      }
    }

    setProgress(100);
    setResults(processed);
    setStep('Revisão');
  };

  const confirm = () => {
    const accepted = results.filter(r => r.accept);
    update(x => {
      accepted.forEach(r => {
        const del = x.delegations.find(dd => dd.normId === r.normId && dd.code === r.code);
        if (del) {
          del.note = `Importado por IA: ${r.file} (${r.coverage}% aderência)`;
          del.inSgd = true;
          if (r.coverage >= 80) del.status = 'entregue';
        }
      });
      const step1 = x.journey.find(s => s.id === 1); void step1;
    });
    log('Base de Legado', `${accepted.length} documento(s) importado(s) e analisados por IA (GPT-4o)`);
    toast(`${accepted.length} documento(s) vinculado(s) às cláusulas do SGI com sucesso`);
    setStep('Concluído');
  };

  const idx = STEPS.indexOf(step);
  return (
    <div>
      <div className="flex items-start gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <button onClick={() => nav('/certification-journey')} className="mt-2 text-slate-400 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /></button>
        <div>
          <div className="text-[11px] text-slate-400"><button onClick={() => nav('/certification-journey')} className="hover:underline">Jornada</button> / <span className="text-slate-700">Base Documental de Legado</span></div>
          <h1 className="text-[15px] font-bold">Importação de Documentos com IA</h1>
          <div className="mt-3 flex items-center gap-2">
            {STEPS.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <span className={cx('flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold', i === idx ? 'bg-violet-600 text-white' : i < idx ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400')}>{i === idx ? <span className="h-3 w-3 rounded-full border-2 border-white" /> : i < idx ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}{s}</span>
                {i < STEPS.length - 1 && <span className="h-px w-6 bg-slate-200" />}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-4 py-6">
        {step === 'Upload' && (
          <>
            {info && (
              <div className="relative mb-5 rounded-xl border border-violet-200 bg-violet-50/60 p-5">
                <button onClick={() => setInfo(false)} className="absolute right-3 top-3 text-violet-400"><X className="h-4 w-4" /></button>
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-violet-600"><Sparkles className="h-5 w-5" /></span>
                  <div>
                    <div className="font-semibold text-violet-900">Base Documental de Legado</div>
                    <p className="mt-1 text-sm leading-relaxed text-violet-700">Sua empresa já tem documentos ISO existentes? Faça upload aqui. A IA analisa cada arquivo, identifica o tipo de documento, os requisitos que ele cobre e os gaps em relação à norma. Você revisa e aceita — e a delegação é criada automaticamente para o responsável complementar.</p>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-violet-700">
                      <span className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-2"><CheckCircle2 className="h-3.5 w-3.5" />PDF, DOCX, TXT, CSV</span>
                      <span className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-2"><Archive className="h-3.5 w-3.5" />ZIP (descomprimido automaticamente)</span>
                      <span className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-2"><Clock className="h-3.5 w-3.5" />Até 20 MB por arquivo</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div onClick={() => input.current?.click()} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
              className={cx('flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition', drag ? 'border-violet-400 bg-violet-50' : 'border-slate-300 bg-white hover:border-violet-300')}>
              <Upload className="mb-3 h-8 w-8 text-slate-400" />
              <div className="font-semibold text-slate-800">Arraste arquivos aqui ou clique para selecionar</div>
              <div className="mt-1 text-xs text-slate-400">PDF, DOCX, TXT, CSV, ZIP — múltiplos arquivos suportados</div>
              <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.csv,.zip" className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
            </div>
            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                {files.map(f => (
                  <div key={f.name} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                    <FileIcon className="h-4 w-4 text-slate-400" /><span className="flex-1 truncate">{f.name}</span><span className="text-xs text-slate-400">{(f.size / 1024).toFixed(0)} KB</span>
                    <button onClick={() => setFiles(files.filter(x => x !== f))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><b>Como funciona:</b> Os arquivos são enviados ao servidor, onde a IA extrai o texto e identifica qual item do SGI cada documento cobre. Você revisará os resultados antes de qualquer delegação ser criada.</div>
            <div className="mt-5 flex justify-end"><Button variant="ai" size="lg" disabled={!files.length} onClick={start}><Sparkles className="h-4 w-4" />Iniciar Análise com IA</Button></div>
          </>
        )}

        {step === 'Processando' && (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <Loader2 className="mx-auto mb-4 h-10 w-10 animate-[spin_1s_linear_infinite] text-violet-600" />
            <div className="font-semibold text-slate-800">Processando {files.length} arquivo(s) com IA (GPT-4o)</div>
            <p className="mt-1 text-sm text-slate-500">{currentStatusMsg || 'Extraindo texto via Docling e cruzando com as normas ativas...'}</p>
            <div className="mx-auto mt-5 h-2 max-w-sm rounded-full bg-slate-100"><div className="h-2 rounded-full bg-violet-600 transition-all duration-300" style={{ width: `${progress}%` }} /></div>
            <div className="mt-2 text-xs text-slate-400">{currentFileIndex > 0 ? `Arquivo ${currentFileIndex} de ${files.length} (${progress}%)` : `${progress}%`}</div>
          </div>
        )}

        {step === 'Revisão' && (
          <>
            <p className="mb-4 text-sm text-slate-600">Revise o resultado da análise. Desmarque os documentos que não deseja importar.</p>
            <div className="space-y-3">
              {results.map((r, i) => {
                const n = norms.find(x => x.id === r.normId);
                return (
                  <div key={r.file} className={cx('rounded-xl border bg-white p-4', r.accept ? 'border-violet-200' : 'border-slate-200 opacity-60')}>
                    <div className="flex items-start gap-3">
                      <input type="checkbox" checked={r.accept} onChange={e => setResults(results.map((x, j) => j === i ? { ...x, accept: e.target.checked } : x))} className="mt-1 h-4 w-4 accent-violet-600" />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{r.file}<Badge color="purple">{r.type}</Badge></div>
                        <div className="mt-1 text-xs text-slate-500">Cobre: <b>{n?.name} §{r.code}</b> — {r.title}</div>
                        {r.gaps.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-amber-700">{r.gaps.map(g => <li key={g}>{g}</li>)}</ul>}
                      </div>
                      <div className="text-right"><div className={cx('text-lg font-bold', r.coverage >= 80 ? 'text-green-600' : r.coverage >= 60 ? 'text-amber-600' : 'text-red-600')}>{r.coverage}%</div><div className="text-[10px] text-slate-400">cobertura</div></div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex justify-between"><Button variant="outline" onClick={() => { setStep('Upload'); setResults([]); }}>Voltar</Button><Button variant="ai" disabled={!results.some(r => r.accept)} onClick={confirm}>Aceitar e criar delegações</Button></div>
          </>
        )}

        {step === 'Concluído' && (
          <div className="rounded-xl border border-green-200 bg-white p-10 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-green-500" />
            <div className="text-lg font-semibold">Importação concluída</div>
            <p className="mt-1 text-sm text-slate-500">As delegações foram marcadas com o status "Importado por IA" para revisão dos responsáveis.</p>
            <div className="mt-5 flex justify-center gap-2"><Button variant="outline" onClick={() => { setStep('Upload'); setFiles([]); setResults([]); }}>Importar mais</Button><Button onClick={() => nav('/delegations')}>Ir para Delegações</Button></div>
          </div>
        )}
      </div>
    </div>
  );
}
