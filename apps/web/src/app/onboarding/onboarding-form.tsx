'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, Circle, Search, Flame, Cpu, BarChart3, Target } from 'lucide-react';

type Phase = 'form' | 'setup';
type StepState = 'done' | 'active' | 'pending';

const TIPS = [
  { Icon: Search, text: 'Finding the openings that cost you rating' },
  { Icon: Flame, text: 'Detecting tilt patterns across your sessions' },
  { Icon: Cpu, text: 'Grading your moves with the Stockfish engine' },
  { Icon: BarChart3, text: 'Measuring your strengths by game phase' },
  { Icon: Target, text: 'Getting you ready to scout any opponent' },
];

const POLL_MS = 2000;
const ADVANCE_TIMEOUT_MS = 55_000;

// ── Shared chrome ───────────────────────────────────────────────────────────

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#060a08',
        padding: 24,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'linear-gradient(rgba(34,197,94,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(34,197,94,0.03) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 460,
          background: 'rgba(255,255,255,0.035)',
          border: '1px solid rgba(34,197,94,0.18)',
          borderRadius: 20,
          padding: '40px 36px',
          backdropFilter: 'blur(24px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 8px 40px rgba(0,0,0,0.4)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Logo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: 'linear-gradient(135deg,#22c55e,#16a34a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          color: '#000',
          fontWeight: 900,
          boxShadow: '0 0 20px rgba(34,197,94,0.4)',
        }}
      >
        ♞
      </div>
      <span style={{ fontWeight: 800, fontSize: 20, color: '#f0fdf4' }}>
        <span style={{ color: '#22c55e' }}>Board</span>Wise
      </span>
    </div>
  );
}

function StepRow({ state, label, sub }: { state: StepState; label: string; sub?: string }) {
  const icon =
    state === 'done' ? (
      <CheckCircle2 className="h-5 w-5" style={{ color: '#22c55e' }} />
    ) : state === 'active' ? (
      <Loader2 className="h-5 w-5 animate-spin" style={{ color: '#4ade80' }} />
    ) : (
      <Circle className="h-5 w-5" style={{ color: 'rgba(134,239,172,0.3)' }} />
    );
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minHeight: 44 }}>
      <span style={{ marginTop: 1, flexShrink: 0 }}>{icon}</span>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600, color: state === 'pending' ? 'rgba(240,253,244,0.4)' : '#f0fdf4' }}>
          {label}
        </div>
        {sub && (
          <div style={{ fontSize: 12.5, color: '#86efac', opacity: 0.6, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Setup / progress view ───────────────────────────────────────────────────

function SetupView({
  firstName,
  count,
  done,
  onSkip,
}: {
  firstName: string;
  count: number;
  done: boolean;
  onSkip: () => void;
}) {
  const [tipIndex, setTipIndex] = useState(0);
  const [tipVisible, setTipVisible] = useState(true);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const iv = setInterval(() => {
      setTipVisible(false);
      setTimeout(() => {
        if (!mounted.current) return;
        setTipIndex((i) => (i + 1) % TIPS.length);
        setTipVisible(true);
      }, 350);
    }, 3000);
    return () => {
      mounted.current = false;
      clearInterval(iv);
    };
  }, []);

  const tip = TIPS[tipIndex]!;
  const TipIcon = tip.Icon;
  const importSub = done
    ? `${count} games imported`
    : count > 0
      ? `${count} games so far…`
      : 'Fetching from Chess.com…';

  return (
    <Shell>
      <Logo />
      <h1 style={{ fontSize: 24, fontWeight: 800, color: '#f0fdf4', marginBottom: 6, lineHeight: 1.2 }}>
        {firstName ? `Hang tight, ${firstName}.` : 'Hang tight.'}
      </h1>
      <p style={{ fontSize: 14, color: '#86efac', opacity: 0.75, lineHeight: 1.6, marginBottom: 26 }}>
        We&apos;re importing your games and warming up your analytics. This usually takes a few seconds.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <StepRow state="done" label="Account linked" />
        <StepRow state={done ? 'done' : 'active'} label="Importing your games" sub={importSub} />
        <StepRow state={done ? 'done' : 'pending'} label="Preparing your dashboard" />
      </div>

      {/* Rotating value-prop tip */}
      <div
        style={{
          marginTop: 24,
          paddingTop: 20,
          borderTop: '1px solid rgba(34,197,94,0.12)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          minHeight: 30,
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 30,
            height: 30,
            borderRadius: 8,
            background: 'rgba(34,197,94,0.1)',
            border: '1px solid rgba(34,197,94,0.2)',
            flexShrink: 0,
            opacity: tipVisible ? 1 : 0,
            transition: 'opacity 0.35s ease',
          }}
        >
          <TipIcon className="h-4 w-4" style={{ color: '#4ade80' }} />
        </span>
        <span
          style={{
            fontSize: 13.5,
            color: '#86efac',
            opacity: tipVisible ? 0.85 : 0,
            transition: 'opacity 0.35s ease',
          }}
        >
          {tip.text}
        </span>
      </div>

      <button
        type="button"
        onClick={onSkip}
        style={{
          display: 'block',
          margin: '22px auto 0',
          background: 'none',
          border: 'none',
          color: '#86efac',
          opacity: 0.5,
          fontSize: 12.5,
          cursor: 'pointer',
          fontFamily: 'inherit',
        }}
      >
        Go to the dashboard →
      </button>
    </Shell>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export function OnboardingForm({ name }: { name?: string | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('form');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);

  const firstName = (name ?? '').trim().split(' ')[0] || '';

  const advancedRef = useRef(false);
  const advance = useCallback(() => {
    if (advancedRef.current) return;
    advancedRef.current = true;
    router.push('/dashboard');
    router.refresh();
  }, [router]);

  // Poll sync status while in setup; advance when it completes or times out.
  useEffect(() => {
    if (phase !== 'setup') return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();

    const tick = async () => {
      try {
        const res = await fetch('/api/sync/status');
        if (alive && res.ok) {
          const data = await res.json();
          const latest = data.runs?.[0];
          setCount(data.progress?.gamesProcessed ?? latest?.fetchedGames ?? 0);
          if (latest?.status === 'completed' || latest?.status === 'failed') {
            setDone(true);
            setTimeout(advance, 650); // let the "Ready" ticks land, then go
            return;
          }
        }
      } catch {
        /* ignore — the timeout below is the safety net */
      }
      if (!alive) return;
      if (Date.now() - started > ADVANCE_TIMEOUT_MS) {
        advance();
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };

    tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [phase, advance]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const u = username.trim();
    if (!u) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/account/chesscom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not link that account. Check the username and try again.');
        setLoading(false);
        return;
      }
      // Kick off the first sync, then hold the user on the progress view.
      await fetch('/api/sync/run', { method: 'POST' }).catch(() => {});
      setPhase('setup');
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  if (phase === 'setup') {
    return <SetupView firstName={firstName} count={count} done={done} onSkip={advance} />;
  }

  return (
    <Shell>
      <Logo />
      <h1 style={{ fontSize: 26, fontWeight: 800, color: '#f0fdf4', marginBottom: 8, lineHeight: 1.2 }}>
        {firstName ? `Welcome, ${firstName}!` : 'Welcome!'} One last step.
      </h1>
      <p style={{ fontSize: 14.5, color: '#86efac', opacity: 0.8, lineHeight: 1.6, marginBottom: 28 }}>
        Connect your Chess.com account so BoardWise can sync your games and start analyzing your
        openings, blunders, and patterns.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ fontSize: 12, fontWeight: 700, color: '#86efac', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          Chess.com username
        </label>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(255,255,255,0.05)',
            border: `1px solid ${error ? 'rgba(239,68,68,0.5)' : 'rgba(34,197,94,0.28)'}`,
            borderRadius: 12,
            padding: '0 16px',
          }}
        >
          <span style={{ color: '#86efac', opacity: 0.5, fontSize: 18, marginRight: 4 }}>@</span>
          <input
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="your-chesscom-name"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f0fdf4',
              fontSize: 17,
              padding: '14px 0',
            }}
          />
        </div>

        {error && (
          <div style={{ fontSize: 13, color: '#fca5a5', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '10px 14px' }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !username.trim()}
          style={{
            marginTop: 6,
            padding: '14px 0',
            borderRadius: 12,
            border: 'none',
            fontSize: 16,
            fontWeight: 800,
            cursor: loading || !username.trim() ? 'default' : 'pointer',
            color: '#06250f',
            background: loading || !username.trim() ? 'rgba(34,197,94,0.4)' : 'linear-gradient(135deg,#22c55e,#16a34a)',
            boxShadow: loading || !username.trim() ? 'none' : '0 2px 16px rgba(34,197,94,0.35)',
            transition: 'all 0.15s ease',
          }}
        >
          {loading ? 'Connecting…' : 'Connect & Sync →'}
        </button>
      </form>

      <p style={{ fontSize: 12, color: '#86efac', opacity: 0.45, marginTop: 18, textAlign: 'center' }}>
        You can change this anytime in Settings.
      </p>
    </Shell>
  );
}
