'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Loader2 } from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

interface SummaryData {
  game: {
    color: string;
    result: string;
    opponent: string;
    player_rating: number;
    opponent_rating: number;
    opening_name: string | null;
    accuracy_like: number | null;
  };
  analysisStatus: 'none' | 'queued' | 'running' | 'completed' | 'failed';
  analysisError: string | null;
  graph: Array<{ ply: number; evalCp: number; isMate: boolean }>;
  classifications: { player: Record<string, number>; opponent: Record<string, number> } | null;
  phaseAccuracy: {
    player:   { opening: number | null; middlegame: number | null; endgame: number | null };
    opponent: { opening: number | null; middlegame: number | null; endgame: number | null };
  } | null;
}

// ── Inline SVG game graph (no Recharts — avoids SSR/hydration issues) ─────────

function EvalGraph({ data }: { data: Array<{ ply: number; evalCp: number }> }) {
  const points = useMemo(() => {
    if (!data.length) return '';
    const W = 340, H = 80;
    const minPly = 0, maxPly = data[data.length - 1]!.ply;
    const range = Math.max(maxPly - minPly, 1);
    return data.map((d) => {
      const x = ((d.ply - minPly) / range) * W;
      const capped = Math.max(-1200, Math.min(1200, d.evalCp));
      const y = H / 2 - (capped / 1200) * (H / 2 - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }, [data]);

  if (!data.length) return null;
  const W = 340, H = 80;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: H, display: 'block' }}>
      {/* Background */}
      <rect width={W} height={H} fill="#0a0f0c" rx="4" />
      {/* Zero line */}
      <line x1={0} y1={H/2} x2={W} y2={H/2} stroke="rgba(134,239,172,0.2)" strokeWidth={0.8} strokeDasharray="4 3" />
      {/* Eval area fill */}
      <polygon
        points={`0,${H/2} ${points} ${W},${H/2}`}
        fill="rgba(134,239,172,0.15)"
      />
      {/* Eval line */}
      <polyline
        points={points}
        fill="none"
        stroke="rgba(134,239,172,0.7)"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ── Loading screen ─────────────────────────────────────────────────────────────

const MSGS = ['Connecting to analysis engine…', 'Evaluating positions…', 'Classifying moves…', 'Computing accuracy…', 'Building your summary…'];

function LoadingScreen({ status }: { status: string }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % MSGS.length), 4000);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ minHeight: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 }}>
      <div style={{ fontSize: 48, animation: 'pulse 1.5s ease-in-out infinite' }}>♟</div>
      <style>{`@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.6;transform:scale(0.9)}}`}</style>
      <div style={{ display: 'flex', gap: 7 }}>
        {[0,1,2].map((i) => (
          <div key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', animation: `bdot 1.2s ease-in-out ${i*0.2}s infinite` }} />
        ))}
      </div>
      <style>{`@keyframes bdot{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-8px)}}`}</style>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#f0fdf4', marginBottom: 5 }}>Analyzing your game</div>
        <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6 }}>{MSGS[idx]}</div>
        <div style={{ fontSize: 11, color: '#86efac', opacity: 0.3, marginTop: 5 }}>{status === 'queued' ? 'Waiting in queue…' : '30–60 seconds'}</div>
      </div>
    </div>
  );
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.slice(0, 2).toUpperCase();
  const hue = [...name].reduce((h, c) => (h + c.charCodeAt(0)) % 360, 0);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: `hsl(${hue},50%,32%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.35, fontWeight: 700, color: '#fff',
      border: '2px solid rgba(255,255,255,0.12)',
    }}>
      {initials}
    </div>
  );
}

// ── Classification rows ───────────────────────────────────────────────────────

const CLS: Array<{ key: string; icon: string; color: string; label: string }> = [
  { key: 'brilliant',  icon: '!!', color: '#06b6d4', label: 'Brilliant'  },
  { key: 'great',      icon: '!',  color: '#3b82f6', label: 'Great'      },
  { key: 'best',       icon: '★',  color: '#22c55e', label: 'Best'       },
  { key: 'excellent',  icon: '✓',  color: '#84cc16', label: 'Excellent'  },
  { key: 'good',       icon: '·',  color: '#a3e635', label: 'Good'       },
  { key: 'inaccuracy', icon: '?!', color: '#eab308', label: 'Inaccuracy' },
  { key: 'mistake',    icon: '?',  color: '#f97316', label: 'Mistake'    },
  { key: 'blunder',    icon: '??', color: '#ef4444', label: 'Blunder'    },
];

// ── Phase icon ────────────────────────────────────────────────────────────────

function PhaseIcon({ pct }: { pct: number | null }) {
  if (pct === null) return <span style={{ color: '#86efac', opacity: 0.25, fontSize: 13 }}>—</span>;
  const { icon, color } =
    pct >= 90 ? { icon: '!!', color: '#06b6d4' } :
    pct >= 80 ? { icon: '★',  color: '#22c55e' } :
    pct >= 68 ? { icon: '!',  color: '#84cc16' } :
    pct >= 52 ? { icon: '·',  color: '#eab308' } :
    pct >= 38 ? { icon: '?!', color: '#f97316' } :
                { icon: '??', color: '#ef4444' };
  return (
    <div title={`${pct}%`} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 28, height: 28, borderRadius: '50%',
      background: `${color}20`, border: `1.5px solid ${color}55`,
      fontSize: 9, fontWeight: 900, color,
    }}>
      {icon}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GameSummaryPage() {
  const params = useParams();
  const router = useRouter();
  const gameId = params.id as string;

  const [data,  setData]  = useState<SummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${gameId}/summary`);
      if (!res.ok) { setError('Game not found'); return null; }
      const d = await res.json() as SummaryData;
      setData(d);
      return d;
    } catch { setError('Failed to load'); return null; }
  }, [gameId]);

  const triggerAnalysis = useCallback(async () => {
    await fetch(`/api/games/${gameId}/analyze`, { method: 'POST' });
  }, [gameId]);

  useEffect(() => {
    fetchSummary().then((d) => {
      if (d?.analysisStatus === 'none') triggerAnalysis();
    });
  }, [fetchSummary, triggerAnalysis]);

  useEffect(() => {
    if (!data || data.analysisStatus === 'completed' || data.analysisStatus === 'failed') return;
    const t = setInterval(fetchSummary, 3000);
    return () => clearInterval(t);
  }, [data?.analysisStatus, fetchSummary]);

  if (error) return (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <div style={{ color: '#f0fdf4', marginBottom: 12 }}>{error}</div>
      <Link href="/dashboard/games" style={{ color: '#22c55e', fontSize: 13 }}>← Back to Games</Link>
    </div>
  );

  if (!data) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
      <Loader2 size={28} style={{ color: '#22c55e', animation: 'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  const isAnalyzing = data.analysisStatus !== 'completed' && data.analysisStatus !== 'failed';
  const rc = data.game.result === 'win' ? '#22c55e' : data.game.result === 'loss' ? '#ef4444' : '#eab308';
  const rl = data.game.result === 'win' ? 'Victory' : data.game.result === 'loss' ? 'Defeat' : 'Draw';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420, margin: '0 auto' }}>

      {/* Back */}
      <Link href="/dashboard/games" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#86efac', opacity: 0.5, fontSize: 12, textDecoration: 'none' }}>
        <ChevronLeft size={13} /> Games
      </Link>

      {/* Stats card — Chess.com style */}
      <div style={{ background: 'rgba(6,10,8,0.8)', border: '1px solid rgba(34,197,94,0.18)', borderRadius: 16, overflow: 'hidden' }}>

        {/* Graph */}
        {data.graph.length > 0 ? (
          <div style={{ background: '#0a0f0c', padding: '10px 10px 0', cursor: 'pointer' }}
               onClick={() => router.push(`/dashboard/games/${gameId}/review`)}>
            <EvalGraph data={data.graph} />
          </div>
        ) : (
          <div style={{ height: 80, background: '#0a0f0c', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 11, color: '#86efac', opacity: 0.25 }}>Graph available after analysis</span>
          </div>
        )}

        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Players */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <Avatar name={data.game.opponent} />
              <span style={{ fontSize: 11, color: '#f0fdf4', fontWeight: 600, maxWidth: 90, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.game.opponent}</span>
              <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4 }}>({data.game.opponent_rating})</span>
            </div>
            <div style={{ fontSize: 11, color: '#86efac', opacity: 0.25, textAlign: 'center' }}>vs</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <Avatar name="You" />
              <span style={{ fontSize: 11, color: '#f0fdf4', fontWeight: 700, textAlign: 'center' }}>You</span>
              <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4 }}>({data.game.player_rating})</span>
            </div>
          </div>

          {/* Result */}
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: rc, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {rl} · as {data.game.color}
          </div>

          <div style={{ height: 1, background: 'rgba(134,239,172,0.08)' }} />

          {/* Accuracy */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 48px 1fr', alignItems: 'center' }}>
            <div style={{ textAlign: 'right', paddingRight: 10 }}>
              <div style={{ fontSize: 10, color: '#86efac', opacity: 0.35, marginBottom: 3 }}>Accuracy</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#86efac', opacity: 0.25 }}>—</div>
            </div>
            <div style={{ textAlign: 'center', fontSize: 10, color: '#86efac', opacity: 0.2, fontWeight: 700 }}>ACC</div>
            <div style={{ paddingLeft: 10 }}>
              <div style={{ fontSize: 10, color: '#86efac', opacity: 0.35, marginBottom: 3 }}>Accuracy</div>
              {data.game.accuracy_like != null ? (
                <div style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 5, background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', fontSize: 17, fontWeight: 900, color: '#22c55e' }}>
                  {data.game.accuracy_like.toFixed(1)}
                </div>
              ) : (
                <div style={{ fontSize: 18, fontWeight: 900, color: '#86efac', opacity: 0.25 }}>—</div>
              )}
            </div>
          </div>

          <div style={{ height: 1, background: 'rgba(134,239,172,0.08)' }} />

          {/* Classification rows */}
          {isAnalyzing ? (
            <div style={{ textAlign: 'center', padding: '10px 0', color: '#86efac', opacity: 0.3, fontSize: 12 }}>Analyzing…</div>
          ) : data.classifications && (
            <div>
              {CLS.map(({ key, icon, color, label }) => {
                const p = data.classifications!.player[key]  ?? 0;
                const o = data.classifications!.opponent[key] ?? 0;
                if (p === 0 && o === 0) return null;
                return (
                  <div key={key} style={{ display: 'grid', gridTemplateColumns: '1fr 32px 1fr', alignItems: 'center', padding: '5px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: o > 0 ? color : '#86efac', opacity: o > 0 ? 0.7 : 0.2, textAlign: 'right', paddingRight: 10 }}>{o}</span>
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <span title={label} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%', background: `${color}18`, border: `1.5px solid ${color}50`, fontSize: 9, fontWeight: 900, color }}>
                        {icon}
                      </span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: p > 0 ? color : '#86efac', opacity: p > 0 ? 1 : 0.2, paddingLeft: 10 }}>{p}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ height: 1, background: 'rgba(134,239,172,0.08)' }} />

          {/* Phase grades */}
          {data.phaseAccuracy && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(['opening', 'middlegame', 'endgame'] as const).map((phase) => (
                <div key={phase} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', alignItems: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', paddingRight: 8 }}>
                    <PhaseIcon pct={data.phaseAccuracy!.opponent[phase]} />
                  </div>
                  <div style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.35, textTransform: 'capitalize', letterSpacing: '0.05em' }}>
                    {phase === 'middlegame' ? 'Midgame' : phase}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-start', paddingLeft: 8 }}>
                    <PhaseIcon pct={data.phaseAccuracy!.player[phase]} />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ height: 1, background: 'rgba(134,239,172,0.08)' }} />

          {/* Opening */}
          {data.game.opening_name && (
            <div style={{ textAlign: 'center', fontSize: 11, color: '#86efac', opacity: 0.4, fontStyle: 'italic' }}>
              {data.game.opening_name}
            </div>
          )}

          {/* CTA */}
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => router.push(`/dashboard/games/${gameId}/review`)}
            style={{
              width: '100%', padding: '13px 0', borderRadius: 10, fontSize: 15, fontWeight: 800,
              background: isAnalyzing ? 'rgba(34,197,94,0.1)' : 'linear-gradient(135deg,#22c55e,#16a34a)',
              color: isAnalyzing ? 'rgba(134,239,172,0.35)' : '#fff',
              border: 'none', cursor: isAnalyzing ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit', letterSpacing: '0.02em',
              boxShadow: isAnalyzing ? 'none' : '0 0 24px rgba(34,197,94,0.3)',
            }}
          >
            {isAnalyzing ? 'Analyzing…' : 'Start Review →'}
          </button>

          {/* Loading animation inside card */}
          {isAnalyzing && <LoadingScreen status={data.analysisStatus} />}

        </div>
      </div>
    </div>
  );
}
