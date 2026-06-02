'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { BookmarkIcon, Bookmark, ChevronDown, ChevronUp } from 'lucide-react';
import { GeminiKeyPrompt } from '@/components/gemini-key-prompt';
import { geminiRequestHeaders } from '@/lib/gemini-user-key';

export type CoachPersona = 'tactical' | 'opening' | 'positional' | 'full';

export interface CoachChatProps {
  gameId: string;
  currentPly: number;
  persona: CoachPersona;
  onPersonaChange?: (persona: CoachPersona) => void;
  onGoto?: (ply: number) => void;
  onArrow?: (arrow: { from: string; to: string; color: string }) => void;
  onHighlight?: (squares: string[]) => void;
  onFlip?: () => void;
  /** Called when a new stream starts (e.g. to clear previous coach arrows) */
  onStreamStart?: () => void;
  /** When set, send this prompt automatically on mount (e.g. opening coach assessment) */
  autoOpenerPrompt?: string;
  /** When set, prefill the input (e.g. from "What if?" button); call onPrefilledConsumed after applying */
  prefilledQuestion?: string;
  onPrefilledConsumed?: () => void;
  /** When false, hide the chat (e.g. mobile collapse) */
  visible?: boolean;
}

interface Message {
  role: 'user' | 'model';
  content: string;
  suggestions?: string[];
  /** Ply when this message was completed (for bookmarks) */
  plyAtMessage?: number;
}

interface Bookmark {
  id: string;
  ply: number;
  snippet: string;
}

const PERSONA_LABELS: Record<CoachPersona, string> = {
  tactical: 'Tactical',
  opening: 'Opening',
  positional: 'Positional',
  full: 'Full Analysis',
};

const CMD_REGEX = /\[\[([^\]]+)\]\]/g;

function parseStreamChunk(
  chunk: string,
  bufferRef: { current: string },
): { displayText: string; commands: Array<{ type: string; payload: unknown }> } {
  bufferRef.current += chunk;
  const raw = bufferRef.current;
  const commands: Array<{ type: string; payload: unknown }> = [];
  let lastIndex = 0;
  let displayText = '';
  let match: RegExpExecArray | null;
  CMD_REGEX.lastIndex = 0;
  while ((match = CMD_REGEX.exec(raw)) !== null) {
    displayText += raw.slice(lastIndex, match.index);
    lastIndex = match.index + match[0].length;
    const inner = match[1]!.trim();
    if (inner.startsWith('GOTO:')) {
      const n = parseInt(inner.slice(5), 10);
      if (!Number.isNaN(n)) commands.push({ type: 'GOTO', payload: n });
    } else if (inner.startsWith('ARROW:')) {
      const rest = inner.slice(6);
      const colon = rest.indexOf(':');
      const sq = colon >= 0 ? rest.slice(0, colon).trim() : rest.trim();
      const color = colon >= 0 ? rest.slice(colon + 1).trim() || 'cyan' : 'cyan';
      const [from, to] = sq.split('-').map((s) => s.trim().toLowerCase());
      if (from && to) commands.push({ type: 'ARROW', payload: { from, to, color } });
    } else if (inner.startsWith('HIGHLIGHT:')) {
      const sqs = inner.slice(10).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (sqs.length) commands.push({ type: 'HIGHLIGHT', payload: sqs });
    } else if (inner === 'FLIP') {
      commands.push({ type: 'FLIP', payload: null });
    } else if (inner.startsWith('SUGGESTIONS:')) {
      try {
        const json = inner.slice(12).trim();
        const arr = JSON.parse(json) as string[];
        if (Array.isArray(arr)) commands.push({ type: 'SUGGESTIONS', payload: arr });
      } catch { /* ignore */ }
    }
  }
  displayText += raw.slice(lastIndex);
  bufferRef.current = raw.slice(lastIndex);
  return { displayText, commands };
}

export function CoachChat({
  gameId,
  currentPly,
  persona,
  onPersonaChange,
  onGoto,
  onArrow,
  onHighlight,
  onFlip,
  onStreamStart,
  autoOpenerPrompt,
  prefilledQuestion,
  onPrefilledConsumed,
  visible = true,
}: CoachChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const hasAutoOpened = useRef(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [openerSuggestion, setOpenerSuggestion] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const streamBufferRef = useRef('');
  const latestSuggestionsRef = useRef<string[]>([]);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const send = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      if (!trimmed || loading) return;

      const userMessage: Message = { role: 'user', content: trimmed };
      setMessages((m) => [...m, userMessage]);
      setInput('');
      setStreamingContent('');
      setSuggestions([]);
      setLoading(true);
      streamBufferRef.current = '';
      onStreamStart?.();
      abortRef.current = new AbortController();

      const requestMessages: Message[] = [...messages, userMessage];

      try {
        const res = await fetch(`/api/games/${gameId}/coach`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...geminiRequestHeaders() },
          body: JSON.stringify({
            messages: requestMessages,
            persona: persona ?? 'full',
            currentPly,
          }),
          signal: abortRef.current.signal,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const errMsg = (err as { error?: string }).error ?? '';
          if (errMsg === 'quota_exceeded') {
            setQuotaExceeded(true);
            setMessages((m) => m.slice(0, -1));
            setLoading(false);
            return;
          }
          if (res.status === 429) {
            setRateLimited(true);
            setMessages((m) => m.slice(0, -1));
            setLoading(false);
            return;
          }
          throw new Error(errMsg || `HTTP ${res.status}`);
        }

        const reader = res.body?.getReader();
        const decoder = new TextDecoder();
        let fullDisplayText = '';

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const data = line.slice(6).trim();
              if (data === '[DONE]') continue;
              try {
                const parsed = JSON.parse(data) as { text?: string };
                if (parsed.text) {
                  const { displayText, commands } = parseStreamChunk(parsed.text, streamBufferRef);
                  fullDisplayText += displayText;
                  for (const cmd of commands) {
                    if (cmd.type === 'GOTO' && typeof cmd.payload === 'number') onGoto?.(cmd.payload);
                    else if (cmd.type === 'ARROW' && cmd.payload && typeof cmd.payload === 'object') {
                      const p = cmd.payload as { from: string; to: string; color: string };
                      onArrow?.(p);
                    } else if (cmd.type === 'HIGHLIGHT' && Array.isArray(cmd.payload)) onHighlight?.(cmd.payload as string[]);
                    else if (cmd.type === 'FLIP') onFlip?.();
                    else if (cmd.type === 'SUGGESTIONS' && Array.isArray(cmd.payload)) {
                      const arr = cmd.payload as string[];
                      latestSuggestionsRef.current = arr;
                      setSuggestions(arr);
                    }
                  }
                  setStreamingContent(fullDisplayText);
                  scrollToBottom();
                }
              } catch { /* skip */ }
            }
          }
        }

        if (fullDisplayText.trim()) {
          setMessages((m) => [...m, { role: 'model', content: fullDisplayText.trim(), suggestions: latestSuggestionsRef.current, plyAtMessage: currentPly }]);
        }
        setStreamingContent('');
        latestSuggestionsRef.current = [];
        setSuggestions([]);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setMessages((m) => [...m, { role: 'model', content: `Error: ${(err as Error).message}` }]);
      } finally {
        setLoading(false);
        abortRef.current = null;
        scrollToBottom();
      }
    },
    [gameId, loading, messages, persona, currentPly, scrollToBottom],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(input);
  };

  // Show opener as a suggestion chip rather than auto-sending
  useEffect(() => {
    if (autoOpenerPrompt?.trim() && !hasAutoOpened.current) {
      hasAutoOpened.current = true;
      setOpenerSuggestion(autoOpenerPrompt.trim());
    }
  }, [autoOpenerPrompt]);

  useEffect(() => {
    if (prefilledQuestion?.trim()) {
      setInput(prefilledQuestion.trim());
      onPrefilledConsumed?.();
    }
  }, [prefilledQuestion, onPrefilledConsumed]);

  if (!visible) return null;

  return (
    <div className="flex flex-col h-full min-h-0 bg-card rounded-xl border border-border">
      {/* Bookmarks drawer */}
      {bookmarks.length > 0 && (
        <div className="border-b border-border">
          <button
            type="button"
            onClick={() => setBookmarksOpen((o) => !o)}
            className="w-full flex items-center justify-between px-3 py-2 text-xs text-muted-foreground hover:bg-muted/50"
          >
            <span className="flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5" />
              {bookmarks.length} bookmark{bookmarks.length !== 1 ? 's' : ''}
            </span>
            {bookmarksOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {bookmarksOpen && (
            <div className="max-h-32 overflow-y-auto px-2 pb-2 space-y-1">
              {bookmarks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onGoto?.(b.ply)}
                  className="w-full text-left text-xs px-2 py-1.5 rounded bg-muted/50 hover:bg-muted truncate"
                  title={`Go to ply ${b.ply}`}
                >
                  <span className="text-muted-foreground">Ply {b.ply}</span> {b.snippet}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Persona tabs */}
      {onPersonaChange && (
        <div className="flex border-b border-border p-1 gap-0.5 overflow-x-auto scrollbar-none">
          {(Object.keys(PERSONA_LABELS) as CoachPersona[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPersonaChange(p)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors shrink-0 whitespace-nowrap',
                persona === p
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {PERSONA_LABELS[p]}
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {messages.length === 0 && !streamingContent && (
          <div className="flex flex-col items-center gap-3 py-6">
            <p className="text-sm text-muted-foreground text-center">
              Ask about this game. The coach can explain key moments and suggest improvements.
            </p>
            {openerSuggestion && (
              <button
                type="button"
                onClick={() => { send(openerSuggestion); setOpenerSuggestion(null); }}
                className="px-3 py-2 rounded-lg text-xs bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary font-medium transition-colors text-left max-w-xs"
              >
                ✦ {openerSuggestion}
              </button>
            )}
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={cn('max-w-[95%] space-y-2', msg.role === 'user' ? 'ml-auto' : 'mr-auto')}>
            <div
              className={cn(
                'rounded-lg px-3 py-2 text-sm relative group',
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-foreground',
              )}
            >
              <div className="whitespace-pre-wrap break-words">{msg.content}</div>
              {msg.role === 'model' && (
                <button
                  type="button"
                  onClick={() => {
                    const ply = msg.plyAtMessage ?? 0;
                    setBookmarks((b) => [...b, { id: `${Date.now()}-${i}`, ply, snippet: msg.content.slice(0, 60).replace(/\n/g, ' ') + (msg.content.length > 60 ? '…' : '') }]);
                  }}
                  className="absolute top-1.5 right-2 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-background/20 transition-opacity"
                  title="Bookmark this message and position"
                >
                  <BookmarkIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {msg.role === 'model' && msg.suggestions?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {msg.suggestions.map((s, j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setInput(s)}
                    className="px-2.5 py-1 rounded-md text-xs bg-muted/80 hover:bg-muted border border-border text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
        {streamingContent && (
          <div className="mr-auto max-w-[95%] space-y-2">
            <div className="rounded-lg px-3 py-2 text-sm bg-muted text-foreground">
              <div className="whitespace-pre-wrap break-words">{streamingContent}</div>
            </div>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { setInput(s); setSuggestions([]); }}
                    className="px-2.5 py-1 rounded-md text-xs bg-muted/80 hover:bg-muted border border-border text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Rate limit banner */}
      {rateLimited && !quotaExceeded && (
        <div className="px-4 py-2.5 border-t border-border flex items-center justify-between gap-3 bg-yellow-950/30">
          <span className="text-xs text-yellow-400">Rate limit reached — 20 coach messages per hour.</span>
          <button type="button" onClick={() => setRateLimited(false)} className="text-xs text-muted-foreground hover:text-foreground shrink-0">Dismiss</button>
        </div>
      )}

      {/* Quota prompt */}
      {quotaExceeded && (
        <div className="p-3 border-t border-border">
          <GeminiKeyPrompt onSave={() => setQuotaExceeded(false)} />
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className={`p-2 ${quotaExceeded ? '' : 'border-t border-border'}`}>
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this game..."
            className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            disabled={loading}
          />
          {loading ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90 transition-colors"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none"
            >
              Send
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
