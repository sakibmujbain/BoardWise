import { type NextRequest } from 'next/server';

// ── Types ─────────────────────────────────────────────────────────────────────

export type AIProvider = 'gemini' | 'openai' | 'anthropic';

export interface ProviderConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
}

export class QuotaError extends Error {
  constructor() { super('quota_exceeded'); this.name = 'QuotaError'; }
}

// ── Default models ─────────────────────────────────────────────────────────────

export const DEFAULT_MODELS: Record<AIProvider, string> = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
};

// ── Provider detection from key format ────────────────────────────────────────

function detectProvider(key: string): AIProvider {
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-')) return 'openai';
  return 'gemini';
}

// ── Resolve from request (user header > server env) ───────────────────────────

export function resolveProviderConfig(req: NextRequest): ProviderConfig | null {
  const userKey = (req.headers.get('x-user-api-key') ?? '').trim();
  if (userKey) {
    const provider = (req.headers.get('x-ai-provider') as AIProvider | null) ?? detectProvider(userKey);
    const model = req.headers.get('x-ai-model') ?? DEFAULT_MODELS[provider];
    return { provider, apiKey: userKey, model };
  }
  const serverKey = process.env.GEMINI_API_KEY;
  if (!serverKey) return null;
  return {
    provider: 'gemini',
    apiKey: serverKey,
    model: process.env.GEMINI_MODEL ?? DEFAULT_MODELS.gemini,
  };
}

// ── Generate (non-streaming, returns raw text) ────────────────────────────────

export async function generateContent(
  config: ProviderConfig,
  system: string,
  prompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<string> {
  const { provider, apiKey, model } = config;
  const maxTokens = opts.maxTokens ?? 4096;
  const temperature = opts.temperature ?? 0.5;

  if (provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: maxTokens, temperature, responseMimeType: 'application/json' },
        }),
      },
    );
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 429) throw new QuotaError();
      throw new Error(`Gemini ${res.status}: ${body.slice(0, 120)}`);
    }
    const data = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        max_tokens: maxTokens,
        temperature,
        response_format: { type: 'json_object' },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 429) throw new QuotaError();
      throw new Error(`OpenAI ${res.status}: ${body.slice(0, 120)}`);
    }
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content ?? '';
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: maxTokens,
        temperature,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 429) throw new QuotaError();
      throw new Error(`Anthropic ${res.status}: ${body.slice(0, 120)}`);
    }
    const data = await res.json() as { content?: Array<{ text?: string }> };
    return data.content?.[0]?.text ?? '';
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

// ── Stream (emits normalized SSE: data: {"text":"..."}\n\n … data: [DONE]\n\n) ─

type ChatMessage = { role: 'user' | 'model'; content: string };

type StreamResult =
  | { stream: ReadableStream<Uint8Array>; error?: never }
  | { stream?: never; error: 'quota' | 'provider' };

export async function streamContent(
  config: ProviderConfig,
  system: string,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<StreamResult> {
  const { provider, apiKey, model } = config;
  const maxTokens = opts.maxTokens ?? 1024;
  const temperature = opts.temperature ?? 0.6;
  const enc = new TextEncoder();
  const emit = (t: string) => enc.encode(`data: ${JSON.stringify({ text: t })}\n\n`);
  const done = () => enc.encode('data: [DONE]\n\n');

  // ── Gemini ────────────────────────────────────────────────────────────────
  if (provider === 'gemini') {
    const contents = messages.map((m) => ({ role: m.role, parts: [{ text: m.content }] }));
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: { maxOutputTokens: maxTokens, temperature },
        }),
      },
    );
    if (!res.ok) {
      const body = await res.text();
      return { error: res.status === 429 || body.includes('RESOURCE_EXHAUSTED') ? 'quota' : 'provider' };
    }
    return {
      stream: new ReadableStream<Uint8Array>({
        async start(ctrl) {
          const reader = res.body!.getReader();
          const dec = new TextDecoder();
          let buf = '';
          try {
            while (true) {
              const { done: d, value } = await reader.read();
              if (d) break;
              buf += dec.decode(value, { stream: true });
              const lines = buf.split('\n'); buf = lines.pop() ?? '';
              for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const raw = line.slice(6).trim();
                if (raw === '[DONE]') continue;
                try {
                  const chunk = JSON.parse(raw) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
                  const text = chunk.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (text) ctrl.enqueue(emit(text));
                } catch { /* skip */ }
              }
            }
          } finally { ctrl.enqueue(done()); ctrl.close(); }
        },
      }),
    };
  }

  // ── OpenAI ────────────────────────────────────────────────────────────────
  if (provider === 'openai') {
    const msgs = [
      { role: 'system', content: system },
      ...messages.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.content })),
    ];
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages: msgs, max_tokens: maxTokens, temperature, stream: true }),
    });
    if (!res.ok) return { error: res.status === 429 ? 'quota' : 'provider' };
    return {
      stream: new ReadableStream<Uint8Array>({
        async start(ctrl) {
          const reader = res.body!.getReader();
          const dec = new TextDecoder();
          let buf = '';
          try {
            while (true) {
              const { done: d, value } = await reader.read();
              if (d) break;
              buf += dec.decode(value, { stream: true });
              const lines = buf.split('\n'); buf = lines.pop() ?? '';
              for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const raw = line.slice(6).trim();
                if (raw === '[DONE]') continue;
                try {
                  const chunk = JSON.parse(raw) as { choices?: Array<{ delta?: { content?: string } }> };
                  const text = chunk.choices?.[0]?.delta?.content;
                  if (text) ctrl.enqueue(emit(text));
                } catch { /* skip */ }
              }
            }
          } finally { ctrl.enqueue(done()); ctrl.close(); }
        },
      }),
    };
  }

  // ── Anthropic ─────────────────────────────────────────────────────────────
  if (provider === 'anthropic') {
    const msgs = messages
      .filter((m) => m.content.trim())
      .map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.content }));
    if (!msgs.length || msgs[0]?.role !== 'user') return { error: 'provider' };
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model, system, messages: msgs, max_tokens: maxTokens, temperature, stream: true }),
    });
    if (!res.ok) return { error: res.status === 429 ? 'quota' : 'provider' };
    return {
      stream: new ReadableStream<Uint8Array>({
        async start(ctrl) {
          const reader = res.body!.getReader();
          const dec = new TextDecoder();
          let buf = '';
          try {
            while (true) {
              const { done: d, value } = await reader.read();
              if (d) break;
              buf += dec.decode(value, { stream: true });
              const lines = buf.split('\n'); buf = lines.pop() ?? '';
              for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const raw = line.slice(6).trim();
                try {
                  const chunk = JSON.parse(raw) as { type?: string; delta?: { text?: string } };
                  if (chunk.type === 'content_block_delta' && chunk.delta?.text) {
                    ctrl.enqueue(emit(chunk.delta.text));
                  }
                } catch { /* skip */ }
              }
            }
          } finally { ctrl.enqueue(done()); ctrl.close(); }
        },
      }),
    };
  }

  return { error: 'provider' };
}
