'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, RotateCcw } from 'lucide-react';
import { GeminiKeyPrompt } from '@/components/gemini-key-prompt';
import { geminiRequestHeaders } from '@/lib/gemini-user-key';

interface Message {
  role: 'user' | 'model';
  content: string;
  streaming?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'What opening should I play if they go 1.e4?',
  'How do I handle their endgame?',
  'What if they play very aggressively early?',
  'Any specific traps I can set?',
  'How should I play if I get a worse position?',
  'When should I offer or accept a draw?',
];

interface Props {
  username: string;
  battlePlan: Record<string, unknown> | null;
}

export function PrepChat({ username, battlePlan }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendMessage(text: string) {
    if (!text.trim() || streaming) return;

    const userMsg: Message = { role: 'user', content: text.trim() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setStreaming(true);

    // Placeholder for streaming response
    const assistantPlaceholder: Message = { role: 'model', content: '', streaming: true };
    setMessages((prev) => [...prev, assistantPlaceholder]);

    abortRef.current = new AbortController();
    let accumulated = '';

    try {
      const res = await fetch(`/api/opponent/${encodeURIComponent(username)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...geminiRequestHeaders() },
        body: JSON.stringify({
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
          battlePlan,
        }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        const err = await res.json();
        if (err.error === 'quota_exceeded') {
          setQuotaExceeded(true);
          setMessages((prev) => prev.slice(0, -1)); // remove placeholder
          setStreaming(false);
          return;
        }
        throw new Error(err.error ?? 'Failed to get response');
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const chunk = JSON.parse(data) as { text?: string };
            if (chunk.text) {
              accumulated += chunk.text;
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'model', content: accumulated, streaming: true };
                return updated;
              });
            }
          } catch { /* skip */ }
        }
      }

      // Finalize — remove streaming flag
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: 'model', content: accumulated, streaming: false };
        return updated;
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: 'model', content: accumulated || '(stopped)', streaming: false };
          return updated;
        });
      } else {
        const msg = err instanceof Error ? err.message : 'Something went wrong';
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: 'model', content: `Error: ${msg}`, streaming: false };
          return updated;
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function clear() {
    setMessages([]);
    setInput('');
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%', minHeight: 520,
      background: 'rgba(255,255,255,0.02)',
      border: '1px solid rgba(34,197,94,0.15)',
      borderRadius: 16, overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 20px',
        borderBottom: '1px solid rgba(34,197,94,0.1)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'rgba(34,197,94,0.04)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 10,
            background: 'linear-gradient(135deg,#22c55e,#16a34a)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 12px rgba(34,197,94,0.3)',
          }}>
            <Bot size={16} color="#fff" />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4' }}>AI Coach</div>
            <div style={{ fontSize: 11, color: '#86efac', opacity: 0.6 }}>
              Ask anything about {username}
            </div>
          </div>
          {streaming && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 600,
              background: 'rgba(34,197,94,0.1)', color: '#22c55e',
              border: '1px solid rgba(34,197,94,0.2)',
            }}>
              <div style={{
                width: 6, height: 6, borderRadius: '50%',
                background: '#22c55e', boxShadow: '0 0 6px #22c55e',
                animation: 'pulse 1s ease-in-out infinite',
              }} />
              Thinking…
            </div>
          )}
        </div>
        {messages.length > 0 && (
          <button
            onClick={clear}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px',
              borderRadius: 8, fontSize: 12, background: 'transparent',
              border: '1px solid rgba(255,255,255,0.08)', color: '#86efac', opacity: 0.5,
              cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.5')}
          >
            <RotateCcw size={12} /> New chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Welcome */}
            <div style={{
              display: 'flex', gap: 10, alignItems: 'flex-start',
            }}>
              <div style={{
                width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                background: 'linear-gradient(135deg,#22c55e,#16a34a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Bot size={14} color="#fff" />
              </div>
              <div style={{
                padding: '12px 16px', borderRadius: '4px 14px 14px 14px',
                background: 'rgba(34,197,94,0.07)',
                border: '1px solid rgba(34,197,94,0.15)',
                fontSize: 13, color: '#f0fdf4', lineHeight: 1.6, maxWidth: 420,
              }}>
                I've analyzed <strong style={{ color: '#22c55e' }}>{username}</strong>'s games.
                Ask me anything about how to prepare — openings, tactics, endgames, psychological edges. I'll give you direct, specific answers based on the data.
              </div>
            </div>

            {/* Suggested questions */}
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>
                Try asking
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    style={{
                      padding: '7px 13px', borderRadius: 99, fontSize: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(34,197,94,0.18)',
                      color: '#86efac', cursor: 'pointer', fontFamily: 'inherit',
                      transition: 'all 0.15s', textAlign: 'left',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(34,197,94,0.1)';
                      e.currentTarget.style.borderColor = 'rgba(34,197,94,0.35)';
                      e.currentTarget.style.color = '#f0fdf4';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                      e.currentTarget.style.borderColor = 'rgba(34,197,94,0.18)';
                      e.currentTarget.style.color = '#86efac';
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
                flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
              }}
            >
              {/* Avatar */}
              <div style={{
                width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                background: msg.role === 'user'
                  ? 'rgba(255,255,255,0.08)'
                  : 'linear-gradient(135deg,#22c55e,#16a34a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginTop: 2,
              }}>
                {msg.role === 'user'
                  ? <User size={14} style={{ color: '#86efac' }} />
                  : <Bot size={14} color="#fff" />}
              </div>

              {/* Bubble */}
              <div style={{
                padding: '11px 15px',
                borderRadius: msg.role === 'user' ? '14px 4px 14px 14px' : '4px 14px 14px 14px',
                background: msg.role === 'user'
                  ? 'rgba(255,255,255,0.06)'
                  : 'rgba(34,197,94,0.06)',
                border: `1px solid ${msg.role === 'user' ? 'rgba(255,255,255,0.08)' : 'rgba(34,197,94,0.15)'}`,
                fontSize: 13, color: '#f0fdf4', lineHeight: 1.65,
                maxWidth: '80%',
                whiteSpace: 'pre-wrap',
              }}>
                {msg.content}
                {msg.streaming && (
                  <span style={{
                    display: 'inline-block', width: 8, height: 14, marginLeft: 2,
                    background: '#22c55e', borderRadius: 2, verticalAlign: 'text-bottom',
                    animation: 'blink 0.8s step-end infinite',
                  }} />
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quota prompt */}
      {quotaExceeded && (
        <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(34,197,94,0.08)' }}>
          <GeminiKeyPrompt onSave={() => setQuotaExceeded(false)} />
        </div>
      )}

      {/* Input */}
      <div style={{
        padding: '12px 16px',
        borderTop: quotaExceeded ? 'none' : '1px solid rgba(34,197,94,0.08)',
        background: 'rgba(0,0,0,0.15)',
      }}>
        <form
          onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
          style={{ display: 'flex', gap: 8, alignItems: 'center' }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${username}…`}
            disabled={streaming}
            style={{
              flex: 1, padding: '10px 14px', borderRadius: 10,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(34,197,94,0.18)',
              color: '#f0fdf4', fontSize: 13, outline: 'none', fontFamily: 'inherit',
              transition: 'border-color 0.15s',
              opacity: streaming ? 0.6 : 1,
            }}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(34,197,94,0.45)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(34,197,94,0.18)')}
          />
          {streaming ? (
            <button
              type="button"
              onClick={stop}
              style={{
                padding: '10px 16px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)',
                color: '#ef4444', cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              style={{
                padding: '10px 14px', borderRadius: 10,
                background: input.trim() ? 'linear-gradient(135deg,#22c55e,#16a34a)' : 'rgba(255,255,255,0.05)',
                border: 'none', color: input.trim() ? '#fff' : '#86efac',
                cursor: input.trim() ? 'pointer' : 'not-allowed',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                opacity: input.trim() ? 1 : 0.4, transition: 'all 0.15s',
              }}
            >
              <Send size={16} />
            </button>
          )}
        </form>
        <style>{`
          @keyframes blink { 0%,100% { opacity: 1 } 50% { opacity: 0 } }
          @keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: 0.4 } }
        `}</style>
      </div>
    </div>
  );
}
