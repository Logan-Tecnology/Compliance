import type { TenantData, DocType } from '@/types/compliance';
import { aiService } from '@/services/aiService';

export const AI_MODELS = [
  { key: 'pop', name: 'Procedimento Operacional (POP)', short: 'Procedimento (POP)', icon: '📋', desc: 'Descreve como executar um processo de forma padronizada e repetível.', small: 'Descreve como executar um processo de forma padronizada', norms: ['ISO 9001', 'ISO 14001'], typeId: 'dt-pro', tpl: 'Formato POP com fluxo de atividades, responsáveis e registros.' },
  { key: 'pol', name: 'Política', short: 'Política', icon: '🏛️', desc: 'Declaração oficial de intenções e diretrizes da alta direção.', small: 'Declaração de intenções e diretrizes da alta direção', norms: ['ISO 9001', 'ISO 27001', 'ISO 27701'], typeId: 'dt-pol', tpl: 'Estrutura padrão: objetivo, escopo, diretrizes e responsabilidades.' },
  { key: 'man', name: 'Manual do SGI', short: 'Manual do SGI', icon: '📘', desc: 'Documento mestre que descreve todo o sistema de gestão integrado.', small: 'Documento mestre que descreve o sistema de gestão', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001'], typeId: 'dt-ni', tpl: '' },
  { key: 'it', name: 'Instrução de Trabalho', short: 'Instrução de Trabalho', icon: '🔧', desc: 'Passo a passo detalhado de uma atividade ou tarefa operacional específica.', small: 'Passo a passo detalhado de uma atividade específica', norms: ['ISO 9001', 'ISO 14001'], typeId: 'dt-it', tpl: 'Passo a passo detalhado com pontos de atenção e critérios.' },
  { key: 'for', name: 'Formulário / Registro', short: 'Formulário / Registro', icon: '📝', desc: 'Modelo para captura e comprovação de dados, resultados e evidências.', small: 'Modelo para captura e evidência de dados', norms: ['ISO 9001', 'ISO 27001'], typeId: 'dt-for', tpl: 'Formulário com campos de identificação, dados e assinaturas.' },
  { key: 'chk', name: 'Checklist de Verificação', short: 'Checklist de Verificação', icon: '✅', desc: 'Lista estruturada para conformidade em auditorias e rotinas de verificação.', small: 'Lista de verificação para garantir conformidade', norms: ['ISO 9001', 'ISO 14001', 'ISO 27001', 'ISO 27701'], typeId: 'dt-for', tpl: 'Lista de verificação com blocos, resultados e ações corretivas.' },
];

export const docCode = (t: DocType) => t.numbering === '3' ? `${t.prefix}-${String(t.seq).padStart(3, '0')}` : t.numbering === '4' ? `${t.prefix}-${String(t.seq).padStart(4, '0')}` : `${t.prefix}-${new Date().getFullYear()}-${String(t.seq).padStart(3, '0')}`;

export function generateContent(d: TenantData, modelKey: string, title: string, context: string, normNames: string[], clause: string | null): string {
  const m = AI_MODELS.find(x => x.key === modelKey) ?? AI_MODELS[0];
  const t = d.docTypes.find(x => x.id === m.typeId);
  const c = d.company;
  const company = c.name || 'a organização';
  const scope = c.scope || 'todas as atividades abrangidas pelo sistema de gestão';
  const sections = (t?.sections ?? []).filter(s => s.on && !s.locked).map(s => s.name);
  const ref = `${normNames.join(', ') || 'normas ISO aplicáveis'}${clause ? ` — requisito ${clause}` : ''}`;
  const body: Record<string, string> = {
    'Objetivo': `Estabelecer ${m.key === 'pol' ? 'as diretrizes e o compromisso da alta direção' : 'a sistemática'} relativa a "${title}" na ${company}, assegurando o atendimento aos requisitos da ${ref}.${context ? ` ${context}` : ''}`,
    'Abrangência': `Aplica-se a ${scope.charAt(0).toLowerCase() + scope.slice(1)}${scope.endsWith('.') ? '' : '.'} Envolve todos os colaboradores, terceiros e prestadores de serviço que atuem nos processos relacionados.`,
    'Responsabilidades': `• Alta Direção: aprovar este documento e prover os recursos necessários.\n• Responsável pelo SGI${c.elaborator.name ? ` (${c.elaborator.name} — ${c.elaborator.role})` : ''}: manter este documento atualizado e monitorar sua eficácia.\n• Gestores de área: garantir a aplicação nas respectivas equipes.\n• Colaboradores: cumprir as diretrizes aqui estabelecidas e reportar desvios.`,
    'Diretrizes / Conteúdo Principal': m.key === 'chk'
      ? `| # | Item de verificação | Conforme | NC | N/A | Observação |\n|---|---|---|---|---|---|\n| 1 | Documento vigente e aprovado está disponível no local de uso | ☐ | ☐ | ☐ | |\n| 2 | Registros do processo estão preenchidos e legíveis | ☐ | ☐ | ☐ | |\n| 3 | Responsáveis conhecem suas atribuições | ☐ | ☐ | ☐ | |\n| 4 | Indicadores do processo são monitorados | ☐ | ☐ | ☐ | |\n| 5 | Não conformidades anteriores foram tratadas | ☐ | ☐ | ☐ | |`
      : m.key === 'for'
        ? `Identificação: ____________________   Data: ___/___/______\nProcesso/Área: ____________________   Responsável: ____________________\n\nDados registrados:\n1. ______________________________________________\n2. ______________________________________________\n3. ______________________________________________\n\nResultado: ☐ Conforme  ☐ Não conforme\nAções tomadas: ____________________________________\n\nAssinatura: ____________________`
        : m.key === 'it' || m.key === 'pop'
          ? `1. Planejamento — identificar as entradas, recursos e responsáveis da atividade.\n2. Execução — realizar as etapas conforme o fluxo definido, registrando as evidências no formulário aplicável.\n3. Verificação — conferir os resultados em relação aos critérios de aceitação.\n4. Tratamento de desvios — registrar não conformidades e abrir plano de ação quando necessário.\n5. Registro — arquivar as evidências no SGD da plataforma Logan Compliance.\n\n⚠ Pontos de atenção: seguir as orientações de segurança e confidencialidade da informação.`
          : `A ${company} compromete-se a:\n• atender aos requisitos legais, regulamentares e das partes interessadas;\n• estabelecer e analisar criticamente objetivos mensuráveis;\n• proteger as informações e os dados pessoais sob sua responsabilidade;\n• promover a conscientização e a competência dos colaboradores;\n• melhorar continuamente a eficácia do sistema de gestão.`,
    'Documentos Relacionados': `• Manual do SGI\n• Procedimento de Controle de Informação Documentada\n• ${normNames.map(n => `${n}`).join(' / ') || 'Normas ISO aplicáveis'}`,
    'Vigência e Revisão': `Este documento entra em vigor na data de sua publicação e deve ser revisado a cada ${t?.validityMonths ?? 12} meses ou sempre que houver mudanças significativas no processo.`,
    'Assinaturas de Aprovação': `Elaborado por: ${c.elaborator.name || '__________'}${c.elaborator.role ? ` — ${c.elaborator.role}` : ''}\nAprovado por: ${c.approver.name || '__________'}${c.approver.role ? ` — ${c.approver.role}` : ''}`,
  };
  return sections.map((s, i) => `${i + 1}. ${s.toUpperCase()}\n${body[s] ?? 'Conteúdo a ser definido.'}`).join('\n\n');
}

export async function generateDocWithAI(
  d: TenantData,
  modelKey: string,
  title: string,
  context: string,
  normNames: string[],
  clause: string | null
): Promise<{ content: string; isAiGenerated: boolean }> {
  const m = AI_MODELS.find(x => x.key === modelKey) ?? AI_MODELS[0];
  const t = d.docTypes.find(x => x.id === m.typeId);
  const company = d.company.name || 'Empresa';
  const scope = d.company.scope || 'Operações e serviços da organização';
  const sections = (t?.sections ?? []).filter(s => s.on && !s.locked).map(s => s.name);

  const systemPrompt = `Você é um consultor líder e auditor sênior especialista em Sistemas de Gestão Integrados (SGI), com vasta experiência nas normas ISO 9001, ISO 14001, ISO 27001, ISO 27701 e LGPD.
Seu objetivo é redigir a íntegra de um documento normativo técnico e executável, em português formal corporativo, pronto para auditoria de certificação.
Estruture o documento obrigatoriamente nas seguintes seções numeradas:
${sections.map((s, i) => `${i + 1}. ${s.toUpperCase()}`).join('\n')}

Diretrizes essenciais:
- Seja específico e prático, sem generalismos vagos.
- No conteúdo principal, descreva detalhadamente os passos, critérios de aceitação, controles de segurança ou diretrizes aplicáveis.
- Inclua papéis claros nas responsabilidades.
- Não use placeholders como "[inserir aqui]" se for possível deduzir pelo contexto fornecido.`;

  const prompt = `Gere o documento oficial completo:
Tipo de Documento: ${m.name} (${m.short})
Título do Documento: ${title}
Organização: ${company}
Escopo de Atuação: ${scope}
Norma(s) Aplicável(is): ${normNames.join(', ') || 'ISO 9001 / ISO 27001'}
${clause ? `Requisito / Cláusula da Norma: ${clause}` : ''}
${context ? `Contexto Operacional Específico e Regras: ${context}` : ''}

Elaborador previsto: ${d.company.elaborator.name || 'Gestor da Área'} (${d.company.elaborator.role || 'Responsável Técnico'})
Aprovador previsto: ${d.company.approver.name || 'Diretoria'} (${d.company.approver.role || 'Alta Direção'})
Periodicidade de Revisão: ${t?.validityMonths ?? 12} meses`;

  try {
    const res = await aiService.generate({
      prompt,
      systemPrompt,
      temperature: 0.6,
      maxTokens: 3500,
    });

    if (res?.success && res.result && res.result.trim().length > 50) {
      return { content: res.result.trim(), isAiGenerated: true };
    }
  } catch (err) {
    console.warn('[docgen] IA central indisponível ou não configurada, utilizando fallback estruturado:', err);
  }

  // Fallback seguro caso a IA não esteja configurada no Gestor
  return {
    content: generateContent(d, modelKey, title, context, normNames, clause),
    isAiGenerated: false,
  };
}

export async function generateAuditChecklistWithAI(
  normName: string,
  scope: string,
  companyName: string
): Promise<{ id: string; norm: string; clause: string; question: string; requirement: string }[]> {
  const systemPrompt = `Você é um Auditor Líder de Certificação de Sistemas de Gestão ISO (9001, 14001, 27001, 27701).
Sua missão é gerar um checklist de auditoria interna minucioso e aplicável ao escopo fornecido.
Retorne EXCLUSIVAMENTE um array JSON válido sem marcações markdown ou blocos extras de texto, onde cada elemento possui:
- "clause": número/nome da cláusula (ex: "4.1", "5.2", "8.1", "9.2", "A.8.1")
- "question": a pergunta exata de verificação que o auditor fará (ex: "Como a organização monitora...")
- "requirement": a evidência objetiva que deve ser solicitada (ex: "Registros de análise de risco, atas de reunião...")`;

  const prompt = `Gere entre 6 a 10 itens de checklist de auditoria para:
Norma: ${normName}
Empresa: ${companyName}
Escopo / Processo Auditado: ${scope}`;

  try {
    const res = await aiService.generate({
      prompt,
      systemPrompt,
      temperature: 0.4,
      maxTokens: 2500,
    });

    if (res?.success && res.result) {
      const cleaned = res.result.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item, idx) => ({
          id: `ai-chk-${Date.now()}-${idx + 1}`,
          norm: normName,
          clause: String(item.clause || `Item ${idx + 1}`),
          question: String(item.question || 'Verificar conformidade com o requisito normativo.'),
          requirement: String(item.requirement || 'Evidências documentais e registros do processo.'),
        }));
      }
    }
  } catch (err) {
    console.warn('[docgen] Falha ao gerar checklist com IA central, aplicando itens padrão:', err);
  }

  // Fallback padrão
  return [
    { id: `chk-fb-1`, norm: normName, clause: '5.2', question: 'A política do sistema de gestão está formalizada, aprovada e divulgada a todos os envolvidos?', requirement: 'Política aprovada pela alta direção e registros de comunicação.' },
    { id: `chk-fb-2`, norm: normName, clause: '6.1', question: 'Foram identificados e avaliados os riscos e oportunidades para os processos do escopo?', requirement: 'Matriz de riscos atualizada e planos de tratamento vigentes.' },
    { id: `chk-fb-3`, norm: normName, clause: '7.5', question: 'A informação documentada está devidamente identificada, protegida e com controle de versão?', requirement: 'Procedimentos vigentes e rastreabilidade de revisões.' },
    { id: `chk-fb-4`, norm: normName, clause: '8.1', question: 'Os controles operacionais e procedimentos estão sendo executados conforme planejado?', requirement: 'Registros e evidências objetivas de execução diária.' },
    { id: `chk-fb-5`, norm: normName, clause: '9.2', question: 'As auditorias internas anteriores e não conformidades tiveram suas ações verificadas quanto à eficácia?', requirement: 'Relatório da auditoria anterior e planos de ação concluídos.' },
  ];
}
