import { aiService } from '@/services/aiService';

/**
 * Gera um texto curto via IA central (/api/ai/generate) para preencher campos dos formulários do Compliance.
 * Lança erro quando a IA não responde, para que o chamador aplique um texto padrão (fallback).
 */
export async function generateFieldText(prompt: string, instruction: string, maxTokens = 500): Promise<string> {
  const res = await aiService.generate({
    prompt,
    systemPrompt: `Você é um consultor de Sistemas de Gestão (ISO 9001, 14001, 45001, 27001, 27701) escrevendo em português corporativo, claro e objetivo.\n${instruction}\nRetorne apenas o texto final, sem título, sem aspas, sem markdown (sem **, #) e sem introduções.`,
    temperature: 0.6,
    maxTokens,
  });
  const text = res?.success && res.result
    ? res.result.trim().replace(/^["“']+|["”']+$/g, '').replace(/\*\*/g, '').trim()
    : '';
  if (!text) throw new Error('Sem resposta da IA');
  return text;
}

/**
 * Pede à IA uma resposta estruturada em JSON e faz o parse (aceita resposta envolta em ```json ... ```).
 * Lança erro se não houver JSON válido, para que o chamador aplique o fallback local.
 */
export async function generateJson<T>(prompt: string, instruction: string, maxTokens = 1500, temperature = 0.4): Promise<T> {
  const res = await aiService.generate({
    prompt,
    systemPrompt: `Você é um consultor sênior de Sistemas de Gestão (ISO 9001, 14001, 45001, 27001, 27701) e escreve em português do Brasil.\n${instruction}\nResponda EXCLUSIVAMENTE com JSON válido, sem comentários, sem texto antes ou depois e sem blocos de código.`,
    temperature,
    maxTokens,
  });
  const raw = res?.success && res.result ? res.result.trim() : '';
  const match = raw.match(/[[{][\s\S]*[\]}]/);
  if (!match) throw new Error('Resposta da IA sem JSON');
  return JSON.parse(match[0]) as T;
}

/** Assistente de dúvidas do Compliance (portal de suporte). Usa o FAQ como base de conhecimento. */
export async function askComplianceAssistant(question: string, faq: [string, string, string][], context?: string): Promise<string> {
  const kb = faq.map(([q, area, a]) => `- [${area}] ${q} → ${a}`).join('\n');
  const res = await aiService.generate({
    prompt: `Pergunta do usuário: ${question}`,
    systemPrompt: `Você é o assistente de suporte do Logan Compliance, plataforma de Sistemas de Gestão (ISO 9001, 14001, 27001, 27701, SGD, auditorias internas, treinamentos, delegações).
Responda em português do Brasil, de forma objetiva (até 2 parágrafos curtos ou uma lista de passos), orientando onde clicar na plataforma quando aplicável.
Use a base de conhecimento abaixo como fonte prioritária sobre o funcionamento da plataforma; para dúvidas sobre as normas ISO, responda com base no seu conhecimento técnico citando a cláusula.
Se não souber, recomende abrir um chamado para a equipe de suporte. Não use markdown com ** ou #.
${context ? `\nContexto: ${context}\n` : ''}
Base de conhecimento:
${kb}`,
    temperature: 0.5,
    maxTokens: 700,
  });
  const text = res?.success && res.result ? res.result.replace(/\*\*/g, '').trim() : '';
  if (!text) throw new Error('Sem resposta da IA');
  return text;
}
