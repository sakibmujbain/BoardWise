'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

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

// ── Inline SVG eval graph ─────────────────────────────────────────────────────

function EvalGraph({ data }: { data: Array<{ ply: number; evalCp: number }> }) {
  const { points, whiteFill, blackFill } = useMemo(() => {
    if (!data.length) return { points: '', whiteFill: '', blackFill: '' };
    const W = 400, H = 96, MID = H / 2;
    const maxPly = data[data.length - 1]!.ply || 1;
    const coords = data.map((d) => {
      const x = (d.ply / maxPly) * W;
      const capped = Math.max(-1200, Math.min(1200, d.evalCp));
      const y = MID - (capped / 1200) * (MID - 4);
      return { x: parseFloat(x.toFixed(1)), y: parseFloat(y.toFixed(1)) };
    });
    const line = coords.map((p) => `${p.x},${p.y}`).join(' ');
    const whiteFill = `0,${MID} ${line} ${W},${MID}`;
    const blackFill = `0,0 ${W},0 ${W},${MID} ${line} 0,${MID}`;
    return { points: line, whiteFill, blackFill };
  }, [data]);

  if (!data.length) return (
    <div style={{ height: 96, background: '#161a19', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ fontSize: 11, color: '#fff', opacity: 0.2 }}>No graph data</span>
    </div>
  );

  return (
    <div style={{ height: 96, background: '#161a19', position: 'relative', overflow: 'hidden' }}>
      <svg viewBox="0 0 400 96" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
        {/* Black advantage area (top) */}
        <polygon points={blackFill} fill="#2a2a2a" />
        {/* White advantage area (bottom) */}
        <polygon points={whiteFill} fill="#e8e8e8" />
        {/* Midline */}
        <line x1={0} y1={48} x2={400} y2={48} stroke="#555" strokeWidth={0.8} />
        {/* Eval line */}
        <polyline points={points} fill="none" stroke="#888" strokeWidth={1.2} />
      </svg>
    </div>
  );
}

// ── Full-screen loading ───────────────────────────────────────────────────────

const MSGS = [
  'Connecting to analysis engine…',
  'Evaluating positions with Stockfish…',
  'Classifying your moves…',
  'Computing accuracy score…',
  'Almost done…',
];

function FullLoadingScreen({ status }: { status: string }) {
  const [idx, setIdx] = useState(0);
  const [dots, setDots] = useState(0);
  useEffect(() => {
    const t1 = setInterval(() => setIdx((i) => (i + 1) % MSGS.length), 5000);
    const t2 = setInterval(() => setDots((d) => (d + 1) % 4), 500);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, []);
  return (
    <div style={{
      minHeight: '70vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 32,
    }}>
      {/* Chess board animation */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', width: 80, height: 80, borderRadius: 8, overflow: 'hidden', boxShadow: '0 0 32px rgba(34,197,94,0.3)' }}>
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} style={{
            background: (Math.floor(i/4) + i) % 2 === 0 ? '#4a6741' : '#c8e6b4',
            animation: `sq 2s ease-in-out ${(i % 8) * 0.12}s infinite`,
          }} />
        ))}
      </div>
      <style>{`@keyframes sq{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>

      <div style={{ textAlign: 'center', maxWidth: 320 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: '#ffffff', marginBottom: 10, letterSpacing: '-0.02em' }}>
          Analyzing your game
          {'.'.repeat(dots)}
        </div>
        <div style={{ fontSize: 14, color: '#a0a0a0', lineHeight: 1.6, marginBottom: 16 }}>
          {MSGS[idx]}
        </div>
        <div style={{ fontSize: 12, color: '#606060' }}>
          {status === 'queued' ? 'Job queued — worker starting up…' : 'Stockfish is evaluating every position'}
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ width: 280, height: 3, background: '#2a2a2a', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ height: '100%', background: 'linear-gradient(90deg,#22c55e,#4ade80)', borderRadius: 99, animation: 'progress 3s ease-in-out infinite' }} />
      </div>
      <style>{`@keyframes progress{0%{width:5%}50%{width:80%}100%{width:95%}}`}</style>
    </div>
  );
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function Avatar({ name, size = 52 }: { name: string; size?: number }) {
  const initials = name.slice(0, 2).toUpperCase();
  const hue = [...name].reduce((h, c) => (h + c.charCodeAt(0)) % 360, 0);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: `hsl(${hue},45%,30%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.34, fontWeight: 700, color: '#fff',
      border: '2px solid rgba(255,255,255,0.15)',
      boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
    }}>
      {initials}
    </div>
  );
}

// ── Move quality rows ─────────────────────────────────────────────────────────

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

// ── Phase icon ────────────────────────────────────────────────────────────────

function PhaseIcon({ pct }: { pct: number | null }) {
  if (pct === null) return <span style={{ color: '#555', fontSize: 14 }}>—</span>;
  const { icon, color } =
    pct >= 90 ? { icon: '!!', color: '#22d3ee' } :
    pct >= 80 ? { icon: '★',  color: '#4ade80' } :
    pct >= 68 ? { icon: '!',  color: '#a3e635' } :
    pct >= 52 ? { icon: '·',  color: '#d4d4d4' } :
    pct >= 38 ? { icon: '?!', color: '#facc15' } :
                { icon: '??', color: '#f87171' };
  return (
    <div title={`${pct}% accurate`} style={{
      width: 32, height: 32, borderRadius: '50%',
      background: `${color}18`, border: `2px solid ${color}55`,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 10, fontWeight: 900, color,
    }}>
      {icon}
    </div>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────────

function SummaryCard({ data, gameId }: { data: SummaryData; gameId: string }) {
  const router = useRouter();
  const resultColor = data.game.result === 'win' ? '#4ade80' : data.game.result === 'loss' ? '#f87171' : '#facc15';
  const resultLabel = data.game.result === 'win' ? 'You Won!' : data.game.result === 'loss' ? 'You Lost' : 'Draw';

  return (
    <div style={{ maxWidth: 440, margin: '0 auto' }}>
      {/* Eval graph */}
      <div style={{ borderRadius: '12px 12px 0 0', overflow: 'hidden', cursor: 'pointer' }}
           onClick={() => router.push(`/dashboard/games/${gameId}/review`)}>
        <EvalGraph data={data.graph} />
      </div>

      {/* Stats card */}
      <div style={{ background: '#1a1d1c', border: '1px solid #2a2e2c', borderTop: 'none', borderRadius: '0 0 12px 12px', overflow: 'hidden' }}>

        {/* Players + accuracy */}
        <div style={{ padding: '20px 20px 16px', display: 'grid', gridTemplateColumns: '1fr 60px 1fr', alignItems: 'start', gap: 8 }}>
          {/* Opponent */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <Avatar name={data.game.opponent} />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#e8e8e8', maxWidth: 100, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {data.game.opponent}
            </span>
            <span style={{ fontSize: 11, color: '#888' }}>({data.game.opponent_rating})</span>
          </div>

          {/* Middle: result */}
          <div style={{ textAlign: 'center', paddingTop: 8 }}>
            <div style={{ fontSize: 12, color: '#777', marginBottom: 4 }}>vs</div>
          </div>

          {/* You */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <Avatar name="You" />
            <span style={{ fontSize: 13, fontWeight: 700, color: '#ffffff', textAlign: 'center' }}>You</span>
            <span style={{ fontSize: 11, color: '#888' }}>({data.game.player_rating})</span>
          </div>
        </div>

        {/* Result banner */}
        <div style={{ background: `${resultColor}18`, borderTop: `1px solid ${resultColor}30`, borderBottom: `1px solid ${resultColor}30`, padding: '8px 0', textAlign: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: resultColor, letterSpacing: '0.05em' }}>
            {resultLabel}
          </span>
          <span style={{ fontSize: 12, color: '#888', marginLeft: 8 }}>as {data.game.color}</span>
        </div>

        {/* Accuracy row */}
        <div style={{ padding: '14px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', background: '#161a19' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#666', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>Accuracy</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: '#555' }}>—</div>
          </div>
          <div style={{ width: 1, height: 36, background: '#2a2a2a', margin: '0 16px' }} />
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#666', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>Accuracy</div>
            {data.game.accuracy_like != null ? (
              <div style={{
                fontSize: 26, fontWeight: 900,
                color: data.game.accuracy_like >= 80 ? '#4ade80' : data.game.accuracy_like >= 65 ? '#facc15' : '#f87171',
              }}>
                {data.game.accuracy_like.toFixed(1)}
              </div>
            ) : <div style={{ fontSize: 26, fontWeight: 900, color: '#555' }}>—</div>}
          </div>
        </div>

        {/* Classifications */}
        <div style={{ borderTop: '1px solid #252525' }}>
          {CLS.map(({ key, icon, color, label }) => {
            const p = data.classifications?.player[key]  ?? 0;
            const o = data.classifications?.opponent[key] ?? 0;
            if (p === 0 && o === 0) return null;
            return (
              <div key={key} style={{ display: 'grid', gridTemplateColumns: '52px 1fr 52px', alignItems: 'center', padding: '7px 20px', borderBottom: '1px solid #1e1e1e' }}>
                {/* Opponent count */}
                <span style={{ fontSize: 16, fontWeight: 700, color: o > 0 ? color : '#333', textAlign: 'center' }}>{o}</span>
                {/* Icon + label */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <span style={{
                    width: 26, height: 26, borderRadius: '50%',
                    background: `${color}15`, border: `1.5px solid ${color}45`,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 9, fontWeight: 900, color,
                  }}>
                    {icon}
                  </span>
                  <span style={{ fontSize: 13, color: '#888' }}>{label}</span>
                </div>
                {/* Player count */}
                <span style={{ fontSize: 16, fontWeight: 700, color: p > 0 ? color : '#333', textAlign: 'center' }}>{p}</span>
              </div>
            );
          })}
        </div>

        {/* Phase grades */}
        {data.phaseAccuracy && (
          <div style={{ borderTop: '1px solid #252525', padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(['opening', 'middlegame', 'endgame'] as const).map((phase) => (
              <div key={phase} style={{ display: 'grid', gridTemplateColumns: '52px 1fr 52px', alignItems: 'center' }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <PhaseIcon pct={data.phaseAccuracy!.opponent[phase]} />
                </div>
                <div style={{ textAlign: 'center', fontSize: 12, color: '#666', textTransform: 'capitalize' }}>
                  {phase === 'middlegame' ? 'Middlegame' : phase}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <PhaseIcon pct={data.phaseAccuracy!.player[phase]} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Opening name */}
        {data.game.opening_name && (
          <div style={{ borderTop: '1px solid #252525', padding: '10px 20px', textAlign: 'center', fontSize: 12, color: '#666', fontStyle: 'italic' }}>
            {data.game.opening_name}
          </div>
        )}

        {/* CTA */}
        <div style={{ padding: '16px 20px 20px' }}>
          <button
            type="button"
            onClick={() => router.push(`/dashboard/games/${gameId}/review`)}
            style={{
              width: '100%', padding: '14px 0', borderRadius: 8, fontSize: 16, fontWeight: 800,
              background: '#4caf50', color: '#fff', border: 'none', cursor: 'pointer',
              fontFamily: 'inherit', letterSpacing: '0.02em',
              boxShadow: '0 2px 16px rgba(76,175,80,0.4)',
            }}
          >
            Start Review
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GameSummaryPage() {
  const params = useParams();
  const router  = useRouter();
  const gameId  = params.id as string;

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

  // On mount: fetch status, trigger analysis if needed
  useEffect(() => {
    fetchSummary().then((d) => {
      if (d && (d.analysisStatus === 'none')) triggerAnalysis();
    });
  }, [fetchSummary, triggerAnalysis]);

  // Poll every 3s while not complete
  useEffect(() => {
    if (!data) return;
    if (data.analysisStatus === 'completed' || data.analysisStatus === 'failed') return;
    const t = setInterval(fetchSummary, 3000);
    return () => clearInterval(t);
  }, [data?.analysisStatus, fetchSummary]);

  // ── Render ──────────────────────────────────────────────────────────────────

  if (error) return (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <div style={{ color: '#fff', marginBottom: 12 }}>{error}</div>
      <Link href="/dashboard/games" style={{ color: '#4ade80', fontSize: 13 }}>← Back to Games</Link>
    </div>
  );

  // Still loading initial data OR analysis in progress → show full loading screen
  const isAnalyzing = !data || (data.analysisStatus !== 'completed' && data.analysisStatus !== 'failed');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 480, margin: '0 auto' }}>

      {/* Back */}
      <Link href="/dashboard/games" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#888', fontSize: 12, textDecoration: 'none' }}>
        <ChevronLeft size={13} /> Back to Games
      </Link>

      {/* Loading OR summary */}
      {isAnalyzing ? (
        <FullLoadingScreen status={data?.analysisStatus ?? 'none'} />
      ) : data.analysisStatus === 'failed' ? (
        <div style={{ padding: '32px 20px', textAlign: 'center', background: '#1a1d1c', borderRadius: 12, border: '1px solid #f87171' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#f87171', marginBottom: 8 }}>Analysis failed</div>
          <div style={{ fontSize: 13, color: '#888', marginBottom: 16 }}>{data.analysisError ?? 'Unknown error'}</div>
          <button type="button" onClick={() => { triggerAnalysis(); fetchSummary(); }}
            style={{ padding: '8px 20px', borderRadius: 8, background: '#f87171', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
            Retry Analysis
          </button>
        </div>
      ) : (
        <SummaryCard data={data} gameId={gameId} />
      )}
    </div>
  );
}
