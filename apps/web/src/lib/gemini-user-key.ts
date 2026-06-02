import { type AIProvider, DEFAULT_MODELS } from './gemini';

export type { AIProvider };

export interface UserProviderConfig {
  provider: AIProvider;
  model: string;
  apiKey: string;
}

const STORAGE_KEY = 'boardwise_ai_provider';

export function getProviderConfig(): UserProviderConfig | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as UserProviderConfig; } catch { return null; }
}

export function saveProviderConfig(config: UserProviderConfig): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearProviderConfig(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(STORAGE_KEY);
}

export function geminiRequestHeaders(): HeadersInit {
  const config = getProviderConfig();
  if (!config) return {};
  return {
    'x-user-api-key': config.apiKey,
    'x-ai-provider': config.provider,
    'x-ai-model': config.model,
  };
}

export { DEFAULT_MODELS };
