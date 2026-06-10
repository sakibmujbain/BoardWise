'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

interface SummaryResponse {
  game: {
    color: string;
    result: string;
    opponent: string;
    player_rating: number;
    opponent_rating: number;
    opening_name: string | null;
  };
  analysisStatus: 'none' | 'queued' | 'running' | 'completed' | 'stale' | 'failed';
  analysisError: string | null;
  ready: boolean;
  accuracyLike: number | null;
  opponentAccuracy: number | null;
  graph: Array<{ ply: number; evalCp: number; isMate: boolean }>;
  classifications: { player: Record<string, number>; opponent: Record<string, number> } | null;
  phaseAccuracy: {
    player:   { opening: number | null; middlegame: number | null; endgame: number | null };
    opponent: { opening: number | null; middlegame: number | null; endgame: number | null };
  } | null;
}

// ── Loading screen ─────────────────────────────────────────────────────────────

const MSGS = [
  'Connecting to analysis engine…',
  'Evaluating every position with Stockfish…',
  'Classifying your moves…',
  'Computing accuracy score…',
  'Almost done…',
];

function LoadingScreen({ status }: { status: string }) {
  const [idx, setIdx] = useState(0);
  const [dots, setDots] = useState(1);
  useEffect(() => {
    const t1 = setInterval(() => setIdx((i) => (i + 1) % MSGS.length), 5000);
    const t2 = setInterval(() => setDots((d) => (d % 3) + 1), 600);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, []);
  return (
    <div style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', width: 72, height: 72, borderRadius: 8, overflow: 'hidden', boxShadow: '0 0 28px rgba(34,197,94,0.25)' }}>
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} style={{ background: (Math.floor(i/4) + i) % 2 === 0 ? '#4a6741' : '#c8e6b4', animation: `sq 2s ease-in-out ${(i % 8) * 0.15}s infinite` }} />
        ))}
      </div>
      <style>{`@keyframes sq{0%,100%{opacity:1}50%{opacity:0.45}}`}</style>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#ffffff', marginBottom: 8 }}>
          Analyzing your game{'•'.repeat(dots)}
        </div>
        <div style={{ fontSize: 13, color: '#a0a0a0', marginBottom: 6 }}>{MSGS[idx]}</div>
        <div style={{ fontSize: 11, color: '#555' }}>
          {status === 'queued' ? 'Job queued — worker starting…' : 'Stockfish is running · 30–60s'}
        </div>
      </div>
      <div style={{ width: 260, height: 3, background: '#222', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ height: '100%', background: 'linear-gradient(90deg,#22c55e,#4ade80)', borderRadius: 99, animation: 'bar 2.5s ease-in-out infinite' }} />
      </div>
      <style>{`@keyframes bar{0%{width:4%}60%{width:85%}100%{width:95%}}`}</style>
    </div>
  );
}

// ── Inline SVG eval graph ─────────────────────────────────────────────────────

function EvalGraph({ data }: { data: Array<{ ply: number; evalCp: number }> }) {
  const { line, fillWhite, fillBlack } = useMemo(() => {
    if (!data.length) return { line: '', fillWhite: '', fillBlack: '' };
    const W = 400, H = 96, MID = H / 2;
    const maxPly = Math.max(data[data.length - 1]!.ply, 1);
    const pts = data.map((d) => {
      const x = (d.ply / maxPly) * W;
      const capped = Math.max(-1200, Math.min(1200, d.evalCp));
      const y = MID - (capped / 1200) * (MID - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const line = pts.join(' ');
    return {
      line,
      fillWhite: `0,${MID} ${line} ${W},${MID}`,
      fillBlack: `0,0 ${W},0 ${W},${MID} ${line} 0,${MID}`,
    };
  }, [data]);

  return (
    <div style={{ height: 96, background: '#0d1110', overflow: 'hidden' }}>
      <svg viewBox="0 0 400 96" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
        <polygon points={fillBlack} fill="#2d2d2d" />
        <polygon points={fillWhite} fill="#d4d4d4" />
        <line x1="0" y1="48" x2="400" y2="48" stroke="#555" strokeWidth="0.6" />
        <polyline points={line} fill="none" stroke="#777" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function Avatar({ name, size = 50 }: { name: string; size?: number }) {
  const hue = [...name].reduce((h, c) => (h + c.charCodeAt(0)) % 360, 0);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: `hsl(${hue},40%,32%)`, border: '2px solid rgba(255,255,255,0.12)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.34, fontWeight: 700, color: '#fff',
    }}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

// ── Phase icon ────────────────────────────────────────────────────────────────

// Shared accuracy → colour (used by both the big accuracy numbers and phase grades)
function accuracyColor(pct: number | null): string {
  if (pct == null) return '#444';
  if (pct >= 80) return '#4ade80';
  if (pct >= 60) return '#facc15';
  return '#f87171';
}

function PhaseIcon({ pct }: { pct: number | null }) {
  if (pct == null) return <span style={{ color: '#444', fontSize: 14 }}>—</span>;
  const color = accuracyColor(pct);
  return (
    <div style={{
      minWidth: 46, padding: '3px 8px', borderRadius: 8,
      background: `${color}18`, border: `1px solid ${color}40`,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 13, fontWeight: 800, color,
    }}>
      {pct}%
    </div>
  );
}

// ── Classification rows ───────────────────────────────────────────────────────

const CLS = [
  { key: 'brilliant',  icon: '!!', color: '#22d3ee', label: 'Brilliant'  },
  { key: 'great',      icon: '!',  color: '#60a5fa', label: 'Great'      },
  { key: 'best',       icon: '★',  color: '#4ade80', label: 'Best'       },
  { key: 'excellent',  icon: '✓',  color: '#a3e635', label: 'Excellent'  },
  { key: 'good',       icon: '·',  color: '#d4d4d4', label: 'Good'       },
  { key: 'inaccuracy', icon: '?!', color: '#facc15', label: 'Inaccuracy' },
  { key: 'mistake',    icon: '?',  color: '#fb923c', label: 'Mistake'    },
  { key: 'blunder',    icon: '??', color: '#f87171', label: 'Blunder'    },
] as const;

// ── Summary card ──────────────────────────────────────────────────────────────

function SummaryCard({ d, gameId }: { d: SummaryResponse; gameId: string }) {
  const router = useRouter();
  const rc = d.game.result === 'win' ? '#4ade80' : d.game.result === 'loss' ? '#f87171' : '#facc15';
  const rl = d.game.result === 'win' ? 'You Won!' : d.game.result === 'loss' ? 'You Lost' : 'Draw';

  return (
    <div style={{ maxWidth: 460, margin: '0 auto' }}>
      {/* Graph */}
      <div style={{ borderRadius: '12px 12px 0 0', overflow: 'hidden', cursor: 'pointer' }}
           onClick={() => router.push(`/dashboard/games/${gameId}/review`)}>
        <EvalGraph data={d.graph} />
      </div>

      <div style={{ background: '#1c1f1e', border: '1px solid #2a2e2c', borderTop: 'none', borderRadius: '0 0 12px 12px' }}>

        {/* Players */}
        <div style={{ padding: '18px 20px 14px', display: 'grid', gridTemplateColumns: '1fr 40px 1fr', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
            <Avatar name={d.game.opponent} />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#e0e0e0', maxWidth: 100, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.game.opponent}</span>
            <span style={{ fontSize: 11, color: '#666' }}>({d.game.opponent_rating})</span>
          </div>
          <div style={{ textAlign: 'center', fontSize: 11, color: '#444' }}>vs</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
            <Avatar name="You" />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#ffffff', textAlign: 'center' }}>You</span>
            <span style={{ fontSize: 11, color: '#666' }}>({d.game.player_rating})</span>
          </div>
        </div>

        {/* Result */}
        <div style={{ background: `${rc}15`, borderTop: `1px solid ${rc}25`, borderBottom: `1px solid ${rc}25`, padding: '8px 0', textAlign: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: rc }}>{rl}</span>
          <span style={{ fontSize: 12, color: '#777', marginLeft: 8 }}>as {d.game.color}</span>
        </div>

        {/* Accuracy */}
        <div style={{ padding: '14px 20px', background: '#181a19', display: 'grid', gridTemplateColumns: '1fr 1px 1fr' }}>
          <div style={{ textAlign: 'center', paddingRight: 16 }}>
            <div style={{ fontSize: 10, color: '#555', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>Accuracy</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: accuracyColor(d.opponentAccuracy) }}>
              {d.opponentAccuracy != null ? d.opponentAccuracy.toFixed(1) : '—'}
            </div>
          </div>
          <div style={{ background: '#2a2a2a' }} />
          <div style={{ textAlign: 'center', paddingLeft: 16 }}>
            <div style={{ fontSize: 10, color: '#555', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>Accuracy</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: accuracyColor(d.accuracyLike) }}>
              {d.accuracyLike != null ? d.accuracyLike.toFixed(1) : '—'}
            </div>
          </div>
        </div>

        {/* Classifications */}
        {d.classifications && (
          <div style={{ borderTop: '1px solid #232323' }}>
            {CLS.map(({ key, icon, color, label }) => {
              const p = d.classifications!.player[key]  ?? 0;
              const o = d.classifications!.opponent[key] ?? 0;
              if (p === 0 && o === 0) return null;
              return (
                <div key={key} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 60px', alignItems: 'center', padding: '6px 20px', borderBottom: '1px solid #1e1e1e' }}>
                  <span style={{ fontSize: 16, fontWeight: 700, color: o > 0 ? color : '#2e2e2e', textAlign: 'center' }}>{o}</span>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <span style={{ width: 24, height: 24, borderRadius: '50%', background: `${color}12`, border: `1.5px solid ${color}40`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 900, color }} title={label}>{icon}</span>
                    <span style={{ fontSize: 12, color: '#777' }}>{label}</span>
                  </div>
                  <span style={{ fontSize: 16, fontWeight: 700, color: p > 0 ? color : '#2e2e2e', textAlign: 'center' }}>{p}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Phase grades */}
        {d.phaseAccuracy && (
          <div style={{ borderTop: '1px solid #232323', padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(['opening','middlegame','endgame'] as const).map((phase) => (
              <div key={phase} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 60px', alignItems: 'center' }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}><PhaseIcon pct={d.phaseAccuracy!.opponent[phase]} /></div>
                <div style={{ textAlign: 'center', fontSize: 12, color: '#666', textTransform: 'capitalize' }}>{phase}</div>
                <div style={{ display: 'flex', justifyContent: 'center' }}><PhaseIcon pct={d.phaseAccuracy!.player[phase]} /></div>
              </div>
            ))}
          </div>
        )}

        {/* Opening */}
        {d.game.opening_name && (
          <div style={{ borderTop: '1px solid #1e1e1e', padding: '8px 20px', textAlign: 'center', fontSize: 11, color: '#555', fontStyle: 'italic' }}>
            {d.game.opening_name}
          </div>
        )}

        {/* CTA — guided Key Moments tour when there are mistakes to drill, plain browse otherwise */}
        <div style={{ padding: '16px 20px 20px' }}>
          {(() => {
            const p = d.classifications?.player;
            const hasMistakes = ((p?.blunder ?? 0) + (p?.mistake ?? 0)) > 0;
            return (
              <>
                <button type="button"
                  onClick={() => router.push(`/dashboard/games/${gameId}/review${hasMistakes ? '?tour=1' : ''}`)}
                  style={{ width: '100%', padding: '14px 0', borderRadius: 8, fontSize: 16, fontWeight: 800, background: '#4caf50', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 2px 16px rgba(76,175,80,0.35)' }}>
                  Start Review
                </button>
                {hasMistakes && (
                  <button type="button" onClick={() => router.push(`/dashboard/games/${gameId}/review`)}
                    style={{ width: '100%', marginTop: 8, padding: '10px 0', borderRadius: 8, fontSize: 13, fontWeight: 600, background: 'transparent', color: '#9ca3af', border: '1px solid #2a2e2c', cursor: 'pointer', fontFamily: 'inherit' }}>
                    Browse moves
                  </button>
                )}
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GameSummaryPage() {
  const params  = useParams();
  const gameId  = params.id as string;

  const [data,  setData]  = useState<SummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const triggered = useRef(false);

  const fetchSummary = useCallback(async (): Promise<SummaryResponse | null> => {
    try {
      const res = await fetch(`/api/games/${gameId}/summary`);
      if (!res.ok) { setError('Game not found'); return null; }
      const d = await res.json() as SummaryResponse;
      setData(d);
      return d;
    } catch { setError('Failed to load'); return null; }
  }, [gameId]);

  const triggerAnalysis = useCallback(async () => {
    // Optimistically flip to 'queued' so the UI shows the loading screen
    // immediately (and never flashes the stale 'failed' state on a retry).
    setData((prev) => (prev ? { ...prev, analysisStatus: 'queued', ready: false } : prev));
    const res = await fetch(`/api/games/${gameId}/analyze`, { method: 'POST' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string; detail?: string };
      const msg = body.detail ?? body.error ?? `HTTP ${res.status}`;
      console.error('[analyze] trigger failed:', msg);
      setError(`Could not start analysis: ${msg}`);
    }
  }, [gameId]);

  // On mount: load, then trigger if needed.
  // 'none' = never analyzed, 'stale' = analyzed without positions (old system),
  // 'failed' = a previous run errored — auto-retry it (the cause is usually transient).
  useEffect(() => {
    fetchSummary().then((d) => {
      if (!d) return;
      if (
        (d.analysisStatus === 'none' || d.analysisStatus === 'stale' || d.analysisStatus === 'failed') &&
        !triggered.current
      ) {
        triggered.current = true;
        triggerAnalysis();
      }
    });
  }, [fetchSummary, triggerAnalysis]);

  // Poll every 3s until the analysis is ready or has failed
  useEffect(() => {
    if (data?.ready || data?.analysisStatus === 'failed') return;
    const t = setInterval(fetchSummary, 3000);
    return () => clearInterval(t);
  }, [data?.ready, data?.analysisStatus, fetchSummary]);

  if (error) return (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <div style={{ color: '#fff', marginBottom: 12 }}>{error}</div>
      <Link href="/dashboard/games" style={{ color: '#4ade80', fontSize: 13 }}>← Back to Games</Link>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 480, margin: '0 auto' }}>
      <Link href="/dashboard/games" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#777', fontSize: 12, textDecoration: 'none' }}>
        <ChevronLeft size={13} /> Back to Games
      </Link>

      {data?.ready ? (
        <SummaryCard d={data} gameId={gameId} />
      ) : data?.analysisStatus === 'failed' ? (
        <div style={{ padding: '24px', background: '#1c1f1e', borderRadius: 12, border: '1px solid #f87171', textAlign: 'center' }}>
          <div style={{ color: '#f87171', fontWeight: 700, marginBottom: 8 }}>Analysis failed</div>
          <div style={{ color: '#777', fontSize: 13, marginBottom: 16 }}>{data.analysisError ?? 'Unknown error'}</div>
          <button type="button" onClick={() => { triggered.current = false; triggerAnalysis(); }}
            style={{ padding: '8px 20px', borderRadius: 8, background: '#f87171', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
            Retry
          </button>
        </div>
      ) : (
        <LoadingScreen status={data?.analysisStatus ?? 'none'} />
      )}
    </div>
  );
}
