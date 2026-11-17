import { useState } from 'react';
import { CircleHelp, MessageCircle, Send, BookOpen, ChevronDown, Tag, Loader2, LifeBuoy } from 'lucide-react';
import { useStore, useData, activeNormDefs } from '@/store/complianceStore';
import { Button, Card, cx, Field, Modal } from '@/components/compliance/ui';
import { askComplianceAssistant } from '@/lib/complianceAi';

export const FAQ: [string, string, string][] = [
  ['O que posso ver no Meu Painel?', 'Meu Painel', 'No Meu Painel você vê suas tarefas, delegações ISO, treinamentos pendentes e o progresso das suas entregas.'],
  ['Quais normas ISO a plataforma suporta?', 'Normas', 'ISO 9001 (Qualidade), ISO 14001 (Ambiental), ISO 27001 (Segurança da Informação) e ISO 27701 (Privacidade).'],
  ['Como gerar um documento com IA?', 'Documentos', 'Acesse Documentos › Meus Documentos › Gerar com IA, escolha o tipo, informe o contexto e revise o rascunho antes de enviar para aprovação.'],
  ['Como acesso os treinamentos disponíveis?', 'Treinamentos', 'No Portal do Colaborador, menu Treinamentos. Os treinamentos atribuídos a você aparecem com prazo e número de tentativas.'],
  ['Onde vejo minhas tarefas pendentes?', 'Tarefas', 'No menu Tarefas do Portal do Colaborador, com filtros por tarefas, responsabilidades e requisitos ISO.'],
  ['Como envio uma sugestão ou reporto um problema?', 'Sugestões / Problemas', 'Use o botão "Sugestões" no topo do Portal do Colaborador. Sua mensagem é registrada e encaminhada à equipe.'],
  ['Quanto tempo leva para receber uma resposta?', 'Sugestões / Problemas', 'Em geral até 2 dias úteis. Solicitações críticas são priorizadas.'],
  ['Como interpreto os indicadores de progresso?', 'Meu Painel', 'Os anéis mostram o percentual concluído; a cor indica o nível (vermelho < 40%, âmbar < 70%, verde ≥ 70%).'],
  ['Os treinamentos são obrigatórios?', 'Treinamentos', 'Os treinamentos atribuídos fazem parte da evidência de competência e conscientização exigida pelas normas (§7.2 e §7.3).'],
  ['Como concluo uma tarefa delegada?', 'Tarefas', 'Abra a tarefa, anexe a evidência (quando houver) e clique em "Concluir". O gestor será notificado.'],
  ['Como acesso os requisitos de uma norma específica?', 'Normas', 'No menu Normas, selecione a norma desejada para ver suas cláusulas e requisitos.'],
  ['O documento gerado pela IA pode ser editado?', 'Documentos', 'Sim. Todo documento gerado é salvo como rascunho e pode ser editado livremente antes da aprovação.'],
  ['O que significa o status de conformidade de um requisito?', 'Normas', 'Indica se o requisito possui responsável, evidência entregue e documento aprovado.'],
  ['Como faço para encontrar um documento já criado?', 'Documentos', 'Use a busca em Documentos ou o atalho Ctrl+K em qualquer tela.'],
  ['Posso acompanhar o status da minha solicitação?', 'Sugestões / Problemas', 'Sim, você recebe notificações a cada atualização.'],
  ['Como confirmo que concluí um treinamento?', 'Treinamentos', 'Ao atingir a nota mínima, o status muda para "Concluído" e a evidência fica registrada no relatório.'],
  ['Por que vejo tarefas vencidas no painel?', 'Meu Painel', 'Tarefas com prazo expirado continuam visíveis até serem concluídas ou reprogramadas pelo gestor.'],
];

const answer = (q: string) => {
  const l = q.toLowerCase();
  const hit = FAQ.find(([fq, , a]) => fq.toLowerCase().split(/\W+/).filter(w => w.length > 4).some(w => l.includes(w)) || a.toLowerCase().split(/\W+/).filter(w => w.length > 6).some(w => l.includes(w)));
  if (/procedimento|pop/.test(l)) return 'Para criar um procedimento documentado, vá em Documentos › Gerar com IA › Procedimento Operacional (POP). Vincule ao requisito (ex.: ISO 9001 §8.1), descreva o processo no contexto e revise o rascunho gerado. Depois envie para aprovação pelo fluxo configurado.';
  return hit ? hit[2] : 'Não encontrei uma resposta exata. Tente reformular a pergunta ou abra um chamado para a equipe de suporte.';
};

export default function Support() {
  const d = useData();
  const { toast, log } = useStore();
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ q: string; a: string } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [ticket, setTicket] = useState(false);
  const [t, setT] = useState({ subject: '', body: '' });
  const ask = async () => {
    const question = q.trim();
    if (!question || loading) return;
    setLoading(true);
    let a: string;
    try {
      a = await askComplianceAssistant(
        question,
        FAQ,
        `Empresa: ${d.company.name || 'Organização'} | Normas ativas: ${activeNormDefs(d).map(n => n.name).join(', ') || 'Nenhuma'}`,
      );
    } catch {
      a = answer(question);
    }
    setRes({ q: question, a });
    setQ('');
    setLoading(false);
  };
  return (
    <div className="mx-auto max-w-[680px] px-4 py-6">
      <h1 className="text-lg font-bold">Portal de Suporte</h1>
      <p className="mb-5 text-xs text-slate-500">Tire dúvidas sobre compliance ISO com nossa IA especializada</p>
      <div className="mb-5 flex gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-800"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0" /><div><b>Consulte o assistente de IA antes de abrir um chamado</b><p>O assistente conhece todos os recursos da plataforma e responde na hora — incluindo como usar cada tela, o que cada cláusula ISO exige e como gerar evidências. Use o botão ? no canto superior direito de qualquer tela para perguntar diretamente sobre o que está vendo. Reserve o chamado para o que o assistente não conseguir resolver.</p></div></div>
      <Card className="mb-5 p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessageCircle className="h-4 w-4" />Pergunte à IA</div>
        <div className="flex gap-2"><input className="input" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()} placeholder="Ex: Como criar um procedimento documentado para ISO 9001?" /><button onClick={ask} disabled={!q.trim() || loading} className="rounded-lg bg-blue-600 px-3 text-white disabled:bg-blue-300">{loading ? <Loader2 className="h-4 w-4 animate-[spin_1s_linear_infinite]" /> : <Send className="h-4 w-4" />}</button></div>
        {res && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"><div className="mb-1 text-xs text-slate-400">Você perguntou: {res.q}</div>{res.a}<div className="mt-2 text-xs"><button onClick={() => { setTicket(true); setT({ subject: res.q, body: '' }); }} className="text-blue-600 hover:underline">Não resolveu? Abrir chamado</button></div></div>}
      </Card>
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4" />Perguntas Frequentes (FAQ)</div><Button variant="outline" size="xs" onClick={() => setTicket(true)}><LifeBuoy className="h-3 w-3" />Abrir chamado</Button></div>
        <div className="space-y-2">{FAQ.map(([fq, tag, a], i) => (
          <div key={fq} className="rounded-lg border border-slate-200">
            <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs"><CircleHelp className="h-3.5 w-3.5 text-blue-500" /><span className="flex-1 font-medium">{fq}</span><span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-400"><Tag className="h-2.5 w-2.5" />{tag}</span><ChevronDown className={cx('h-3.5 w-3.5 text-slate-400 transition', open === i && 'rotate-180')} /></button>
            {open === i && <p className="border-t border-slate-100 px-3 py-2.5 text-xs text-slate-600">{a}</p>}
          </div>
        ))}</div>
      </Card>
      <Modal open={ticket} onClose={() => setTicket(false)} title="Abrir chamado de suporte" footer={<><Button variant="outline" onClick={() => setTicket(false)}>Cancelar</Button><Button disabled={!t.subject.trim() || !t.body.trim()} onClick={() => { const n = Math.floor(Math.random() * 9000 + 1000); log('Suporte', 'Chamado aberto', `#${n}`); toast(`Chamado #${n} aberto — você receberá retorno por e-mail`); setTicket(false); setT({ subject: '', body: '' }); }}>Enviar chamado</Button></>}>
        <div className="space-y-4"><Field label="Assunto" required><input className="input" value={t.subject} onChange={e => setT({ ...t, subject: e.target.value })} /></Field><Field label="Descrição" required><textarea className="input h-28" value={t.body} onChange={e => setT({ ...t, body: e.target.value })} placeholder="Descreva o problema, a tela onde ocorreu e o que você esperava..." /></Field></div>
      </Modal>
    </div>
  );
}
