export interface AIConfig {
  provider?: string;
  model?: string;
  endpoint?: string;
  temperature?: number;
  max_tokens?: number;
  custom_settings?: {
    systemPrompt?: string;
    topP?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
    requestTimeoutMs?: number;
  };
}
