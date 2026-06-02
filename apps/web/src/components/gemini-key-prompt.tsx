'use client';

import { useState } from 'react';
import { Key, ChevronDown } from 'lucide-react';
import { saveProviderConfig, getProviderConfig, clearProviderConfig, type AIProvider } from '@/lib/gemini-user-key';

// ── Provider metadata ──────────────────────────────────────────────────────────

const PROVIDERS: Array<{
  id: AIProvider;
  label: string;
  keyPlaceholder: string;
  keyHint: string;
  getKeyUrl: string;
  models: Array<{ id: string; label: string }>;
}> = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    keyPlaceholder: 'AIza…',
    keyHint: 'Starts with AIza',
    getKeyUrl: 'https://aistudio.google.com/app/apikey',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (recommended)' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
      { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyPlaceholder: 'sk-…',
    keyHint: 'Starts with sk-',
    getKeyUrl: 'https://platform.openai.com/api-keys',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini (fast & cheap)' },
      { id: 'gpt-4o', label: 'GPT-4o (best quality)' },
    ],
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    keyPlaceholder: 'sk-ant-…',
    keyHint: 'Starts with sk-ant-',
    getKeyUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku (fast & cheap)' },
      { id: 'claude-sonnet-4-6', label: 'Claude Sonnet (best quality)' },
    ],
  },
];

// ── Exported component ─────────────────────────────────────────────────────────

interface Props {
  /** Called after a key is saved so the parent can retry the request */
  onSave: () => void;
  /** If true, show as a standalone settings card (no "quota exceeded" headline) */
  settingsMode?: boolean;
}

export function GeminiKeyPrompt({ onSave, settingsMode = false }: Props) {
  const existing = getProviderConfig();
  const [provider, setProvider] = useState<AIProvider>(existing?.provider ?? 'gemini');
  const [model, setModel] = useState<string>(existing?.model ?? PROVIDERS[0]!.models[0]!.id);
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');

  const meta = PROVIDERS.find((p) => p.id === provider)!;

  function handleProviderChange(p: AIProvider) {
    setProvider(p);
    setModel(PROVIDERS.find((x) => x.id === p)!.models[0]!.id);
    setError('');
  }

  function handleSave() {
    const trimmed = apiKey.trim();
    if (!trimmed) { setError('Please enter an API key.'); return; }
    if (provider === 'gemini' && !trimmed.startsWith('AIza')) {
      setError('Gemini keys start with "AIza".');
      return;
    }
    if (provider === 'openai' && !trimmed.startsWith('sk-')) {
      setError('OpenAI keys start with "sk-".');
      return;
    }
    if (provider === 'anthropic' && !trimmed.startsWith('sk-ant-')) {
      setError('Anthropic keys start with "sk-ant-".');
      return;
    }
    saveProviderConfig({ provider, model, apiKey: trimmed });
    setApiKey('');
    onSave();
  }

  function handleClear() {
    clearProviderConfig();
    setApiKey('');
    setError('');
  }

  return (
    <div style={{
      background: settingsMode ? 'rgba(255,255,255,0.02)' : 'rgba(234,179,8,0.05)',
      border: `1px solid ${settingsMode ? 'rgba(255,255,255,0.1)' : 'rgba(234,179,8,0.25)'}`,
      borderRadius: 14, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14,
    }}>
      {/* Header */}
      {!settingsMode && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <Key size={15} style={{ color: '#fbbf24', flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#fef3c7', marginBottom: 3 }}>
              Free quota reached — use your own API key
            </div>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.7, lineHeight: 1.6 }}>
              Your key stays in this browser tab only and is never stored on our servers.
            </div>
          </div>
        </div>
      )}
      {settingsMode && (
        <div style={{ fontSize: 12, fontWeight: 700, color: '#86efac', opacity: 0.5, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          Custom AI Provider
        </div>
      )}

      {/* Provider tabs */}
      <div style={{ display: 'flex', gap: 6 }}>
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handleProviderChange(p.id)}
            style={{
              flex: 1, padding: '7px 4px', borderRadius: 8, fontSize: 11, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
              border: `1px solid ${provider === p.id ? 'rgba(34,197,94,0.5)' : 'rgba(255,255,255,0.1)'}`,
              background: provider === p.id ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.03)',
              color: provider === p.id ? '#86efac' : '#86efac',
              opacity: provider === p.id ? 1 : 0.5,
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Model selector */}
      <div style={{ position: 'relative' }}>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          style={{
            width: '100%', padding: '8px 32px 8px 12px', borderRadius: 8, fontSize: 12,
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
            color: '#f0fdf4', fontFamily: 'inherit', appearance: 'none', outline: 'none', cursor: 'pointer',
          }}
        >
          {meta.models.map((m) => (
            <option key={m.id} value={m.id} style={{ background: '#1a1a2e' }}>{m.label}</option>
          ))}
        </select>
        <ChevronDown size={13} style={{
          position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
          color: '#86efac', opacity: 0.5, pointerEvents: 'none',
        }} />
      </div>

      {/* API key input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="password"
            placeholder={meta.keyPlaceholder}
            value={apiKey}
            onChange={(e) => { setApiKey(e.target.value); setError(''); }}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            autoComplete="off"
            spellCheck={false}
            style={{
              flex: 1, padding: '8px 12px', borderRadius: 8, fontSize: 13,
              background: 'rgba(255,255,255,0.06)',
              border: `1px solid ${error ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.12)'}`,
              color: '#f0fdf4', fontFamily: 'monospace', outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={handleSave}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600, flexShrink: 0,
              background: 'rgba(34,197,94,0.85)', color: '#fff', border: 'none',
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Save & Retry
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <a
            href={meta.getKeyUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 11, color: '#fbbf24', textDecoration: 'underline', opacity: 0.85 }}
          >
            Get a free {meta.label} key ↗
          </a>
          <span style={{ fontSize: 11, color: '#86efac', opacity: 0.4 }}>{meta.keyHint}</span>
        </div>
      </div>

      {error && <div style={{ fontSize: 12, color: '#fca5a5' }}>{error}</div>}

      {/* Clear existing key */}
      {existing && (
        <div style={{
          fontSize: 11, color: '#86efac', opacity: 0.5,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.06)',
        }}>
          <span>Using: {PROVIDERS.find((p) => p.id === existing.provider)?.label} / {existing.model}</span>
          <button
            type="button"
            onClick={handleClear}
            style={{
              fontSize: 11, color: '#ef4444', background: 'none', border: 'none',
              cursor: 'pointer', fontFamily: 'inherit', opacity: 0.7, padding: 0,
            }}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
