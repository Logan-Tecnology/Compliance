import { api } from "./api";
import type { AIConfig } from "../types";

export const aiService = {
  async getConfig(): Promise<AIConfig> {
    const { data } = await api.get<AIConfig>("/ai/config");
    return data;
  },

  async saveConfig(payload: {
    provider: string;
    model: string;
    apiKey?: string;
    endpoint?: string;
    temperature?: number;
    max_tokens?: number;
    custom_settings?: { systemPrompt?: string; topP?: number; frequencyPenalty?: number; presencePenalty?: number; requestTimeoutMs?: number };
  }): Promise<{ success: boolean; message: string }> {
    const { data } = await api.post<{ success: boolean; message: string }>("/ai/config", payload);
    return data;
  },

  async testConnection(payload: { provider?: string; model?: string; apiKey?: string; endpoint?: string }) {
    const { data } = await api.post<{ success: boolean; message: string; resposta?: string }>("/ai/test", payload);
    return data;
  },

  async generate(payload: { prompt: string; systemPrompt?: string; temperature?: number; maxTokens?: number }) {
    const { data } = await api.post<{ success: boolean; result?: string; provider?: string; model?: string }>("/ai/generate", payload);
    return data;
  },

  async webSearch(payload: { query: string }): Promise<{ success: boolean; query: string; answer: string; sources: { title: string; url: string }[]; searchedAt: string; provider: string; model: string }> {
    const { data } = await api.post("/ai/web-search", payload);
    return data;
  },

  async copilotChat(payload: {
    message: string;
    history?: { role: "user" | "assistant"; content: string }[];
    route?: string;
    module?: string;
    clientId?: string | null;
    contractId?: number | string | null;
    attachments?: {
      filename: string;
      url: string;
      key?: string;
      contentType?: string;
      size?: number;
      base64?: string;
    }[];
  }): Promise<{
    success: boolean;
    answer: string;
    proposedActions?: { type: string; data: Record<string, unknown>; summary: string }[];
    actionsToken?: string | null;
    citations?: { documentId: string; filename: string; chunk: number; chars: number }[];
    missing?: string[];
    attachmentsProcessed?: { filename: string; kind: string; status: string; error?: string | null }[];
    documentsInContext?: { total: number; included: number; indexed?: number; omitted: number } | null;
    suggestions: string[];
    context: { clientName: string | null; module: string };
  }> {
    const { data } = await api.post("/ai/copilot", payload);
    return data;
  },

  async copilotActions(payload: {
    token: string;
    decision: "apply" | "discard";
    clientId: string;
    contractId?: number | string | null;
  }): Promise<{
    success: boolean;
    message: string;
    executedActions: { action: string; status: "success" | "error"; summary: string }[];
  }> {
    const { data } = await api.post("/ai/copilot/actions", payload);
    return data;
  },
};
