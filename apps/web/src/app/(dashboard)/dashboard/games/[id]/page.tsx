'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ChevronLeft, Loader2 } from 'lucide-react';

const GameGraph = dynamic(
  () => import('@/components/game-review/game-graph').then((m) => ({ default: m.GameGraph })),
  { ssr: false, loading: () => <div style={{ height: 100, background: 'rgba(255,255,255,0.03)' }} /> },
);

const Chessboard = dynamic(
  () => import('react-chessboard').then((m) => m.Chessboard),
  { ssr: false, loading: () => <div style={{ width: '100%', aspectRatio: '1', background: 'rgba(255,255,255,0.04)', borderRadius: 8 }} /> },
);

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

// ── Loading animation ─────────────────────────────────────────────────────────

const MSGS = [
  'Connecting to analysis engine…',
  'Evaluating positions…',
  'Classifying moves…',
  'Computing accuracy…',
  'Building your summary…',
];

function LoadingOverlay({ status }: { status: string }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % MSGS.length), 4000);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 10,
      background: 'rgba(6,10,8,0.88)', backdropFilter: 'blur(4px)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, borderRadius: 16,
    }}>
      <div style={{ fontSize: 52, animation: 'pulse 1.5s ease-in-out infinite' }}>♟</div>
      <style>{`@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.6;transform:scale(0.9)}}`}</style>
      <div style={{ display: 'flex', gap: 8 }}>
        {[0,1,2].map((i) => (
          <div key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', animation: `bdot 1.2s ease-in-out ${i * 0.2}s infinite` }} />
        ))}
      </div>
      <style>{`@keyframes bdot{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-9px)}}`}</style>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#f0fdf4', marginBottom: 5 }}>Analyzing your game</div>
        <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6 }}>{MSGS[idx]}</div>
        <div style={{ fontSize: 11, color: '#86efac', opacity: 0.3, marginTop: 6 }}>
          {status === 'queued' ? 'Waiting in queue…' : '30–60 seconds'}
        </div>
      </div>
    </div>
  );
}

// ── Avatar (initials fallback) ─────────────────────────────────────────────────

function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.slice(0, 2).toUpperCase();
  const hue = [...name].reduce((h, c) => (h + c.charCodeAt(0)) % 360, 0);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: `hsl(${hue},55%,35%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.36, fontWeight: 700, color: '#fff', border: '2px solid rgba(255,255,255,0.15)',
    }}>
      {initials}
    </div>
  );
}

// ── Classification rows ───────────────────────────────────────────────────────

const CLS_ROWS: Array<{ key: string; label: string; icon: string; color: string }> = [
  { key: 'brilliant',  label: 'Brilliant',  icon: '!!', color: '#06b6d4' },
  { key: 'great',      label: 'Great',      icon: '!',  color: '#3b82f6' },
  { key: 'best',       label: 'Best',       icon: '★',  color: '#22c55e' },
  { key: 'excellent',  label: 'Excellent',  icon: '✓',  color: '#84cc16' },
  { key: 'good',       label: 'Good',       icon: '·',  color: '#a3e635' },
  { key: 'inaccuracy', label: 'Inaccuracy', icon: '?!', color: '#eab308' },
  { key: 'mistake',    label: 'Mistake',    icon: '?',  color: '#f97316' },
  { key: 'blunder',    label: 'Blunder',    icon: '??', color: '#ef4444' },
];

function ClassificationRows({ player, opponent }: { player: Record<string,number>; opponent: Record<string,number> }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {CLS_ROWS.map(({ key, label, icon, color }) => {
        const p = player[key] ?? 0;
        const o = opponent[key] ?? 0;
        if (p === 0 && o === 0) return null;
        return (
          <div key={key} style={{ display: 'grid', gridTemplateColumns: '1fr 32px 1fr', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
            {/* Player count */}
            <span style={{ fontSize: 14, fontWeight: 700, color: p > 0 ? color : '#86efac', opacity: p > 0 ? 1 : 0.2, textAlign: 'right', paddingRight: 12 }}>
              {p}
            </span>
            {/* Icon badge */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                width: 26, height: 26, borderRadius: '50%',
                background: `${color}20`, border: `1.5px solid ${color}60`,
                fontSize: 9, fontWeight: 900, color,
              }} title={label}>
                {icon}
              </span>
            </div>
            {/* Opponent count */}
            <span style={{ fontSize: 14, color: '#86efac', opacity: o > 0 ? 0.55 : 0.2, paddingLeft: 12 }}>
              {o}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Phase grade icon ──────────────────────────────────────────────────────────

function PhaseIcon({ pct }: { pct: number | null }) {
  if (pct === null) return <span style={{ color: '#86efac', opacity: 0.3, fontSize: 13 }}>—</span>;
  const { icon, color } = pct >= 90 ? { icon: '!!', color: '#06b6d4' }
    : pct >= 80 ? { icon: '★',  color: '#22c55e' }
    : pct >= 68 ? { icon: '!',  color: '#84cc16' }
    : pct >= 52 ? { icon: '·',  color: '#eab308' }
    : pct >= 38 ? { icon: '?!', color: '#f97316' }
    : { icon: '??', color: '#ef4444' };
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 28, height: 28, borderRadius: '50%',
      background: `${color}20`, border: `1.5px solid ${color}55`,
      fontSize: 9, fontWeight: 900, color, cursor: 'default',
    }} title={`${pct}% accuracy`}>
      {icon}
    </div>
  );
}

// ── Eval bar (vertical, matches board height) ──────────────────────────────────

function EvalBar({ lastEval }: { lastEval: number }) {
  const whitePct = Math.max(5, Math.min(95, 50 + (Math.max(-1500, Math.min(1500, lastEval)) / 1500) * 45));
  return (
    <div style={{ width: 14, display: 'flex', flexDirection: 'column', borderRadius: 4, overflow: 'hidden', flexShrink: 0, alignSelf: 'stretch' }}>
      <div style={{ flex: 1, background: '#1e293b', transition: 'flex 0.4s ease', flexBasis: `${100 - whitePct}%` }} />
      <div style={{ flex: 1, background: '#f1f5f9', transition: 'flex 0.4s ease', flexBasis: `${whitePct}%` }} />
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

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
  const lastEval    = data.graph.at(-1)?.evalCp ?? 0;
  const playerName  = 'You';
  const oppName     = data.game.opponent;
  const resultColor = data.game.result === 'win' ? '#22c55e' : data.game.result === 'loss' ? '#ef4444' : '#eab308';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 1100, margin: '0 auto' }}>

      {/* Back */}
      <Link href="/dashboard/games" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#86efac', opacity: 0.5, fontSize: 12, textDecoration: 'none' }}>
        <ChevronLeft size={13} /> Games
      </Link>

      {/* Main two-column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 12, alignItems: 'start' }}
           className="grid-cols-1 md:grid-cols-[1fr_340px]">

        {/* ── LEFT: Board ── */}
        <div style={{ position: 'relative' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            {/* Eval bar */}
            {data.analysisStatus === 'completed' && (
              <EvalBar lastEval={lastEval} />
            )}
            {/* Board */}
            <div style={{ flex: 1, position: 'relative' }}>
              {isAnalyzing && <LoadingOverlay status={data.analysisStatus} />}
              <Chessboard
                options={{
                  position: 'start',
                  boardOrientation: data.game.color === 'black' ? 'black' : 'white',
                  allowDragging: false,
                  darkSquareStyle: { backgroundColor: '#4a6741' },
                  lightSquareStyle: { backgroundColor: '#c8e6b4' },
                  boardStyle: { borderRadius: 6, width: '100%' },
                }}
              />
            </div>
          </div>
          {/* Opening label below board */}
          {data.game.opening_name && (
            <div style={{ marginTop: 8, fontSize: 12, color: '#86efac', opacity: 0.45, fontStyle: 'italic', textAlign: 'center' }}>
              {data.game.opening_name}
            </div>
          )}
        </div>

        {/* ── RIGHT: Stats panel ── */}
        <div style={{
          background: 'rgba(6,10,8,0.7)', border: '1px solid rgba(34,197,94,0.15)',
          borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column',
        }}>
          {/* Mini game graph */}
          {data.analysisStatus === 'completed' && data.graph.length > 0 ? (
            <div style={{ background: 'rgba(0,0,0,0.4)', padding: '10px 10px 2px', cursor: 'pointer', height: 120 }}
                 onClick={() => router.push(`/dashboard/games/${gameId}/review`)}>
              <GameGraph data={data.graph} />
            </div>
          ) : (
            <div style={{ height: 120, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ fontSize: 11, color: '#86efac', opacity: 0.3 }}>Graph available after analysis</div>
            </div>
          )}

          <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 0 }}>

            {/* Players row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 32px 1fr', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Avatar name={oppName} size={44} />
                <span style={{ fontSize: 11, color: '#f0fdf4', fontWeight: 600, maxWidth: 80, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {oppName}
                </span>
                <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4 }}>({data.game.opponent_rating})</span>
              </div>
              <div style={{ textAlign: 'center', fontSize: 11, color: '#86efac', opacity: 0.3 }}>vs</div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Avatar name={playerName} size={44} />
                <span style={{ fontSize: 11, color: '#f0fdf4', fontWeight: 700, maxWidth: 80, textAlign: 'center' }}>You</span>
                <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4 }}>({data.game.player_rating})</span>
              </div>
            </div>

            {/* Result badge */}
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: resultColor, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                {data.game.result === 'win' ? 'Victory' : data.game.result === 'loss' ? 'Defeat' : 'Draw'} · as {data.game.color}
              </span>
            </div>

            {/* Divider */}
            <div style={{ height: 1, background: 'rgba(134,239,172,0.08)', marginBottom: 14 }} />

            {/* Accuracy row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 32px 1fr', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ textAlign: 'right', paddingRight: 10 }}>
                <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, marginBottom: 3 }}>Accuracy</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#86efac', opacity: 0.4 }}>—</div>
              </div>
              <div style={{ textAlign: 'center', fontSize: 10, color: '#86efac', opacity: 0.25 }}>A</div>
              <div style={{ paddingLeft: 10 }}>
                <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, marginBottom: 3 }}>Accuracy</div>
                {data.game.accuracy_like != null ? (
                  <div style={{
                    display: 'inline-block', padding: '2px 10px', borderRadius: 6,
                    background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)',
                    fontSize: 18, fontWeight: 900, color: '#22c55e',
                  }}>
                    {data.game.accuracy_like.toFixed(1)}
                  </div>
                ) : (
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#86efac', opacity: 0.3 }}>—</div>
                )}
              </div>
            </div>

            {/* Classification rows */}
            {data.classifications && (
              <ClassificationRows player={data.classifications.player} opponent={data.classifications.opponent} />
            )}

            {!data.classifications && isAnalyzing && (
              <div style={{ padding: '20px 0', textAlign: 'center', color: '#86efac', opacity: 0.3, fontSize: 12 }}>
                Analyzing…
              </div>
            )}

            {/* Divider */}
            <div style={{ height: 1, background: 'rgba(134,239,172,0.08)', margin: '14px 0' }} />

            {/* Phase grades */}
            {data.phaseAccuracy && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(['opening', 'middlegame', 'endgame'] as const).map((phase) => (
                  <div key={phase} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', alignItems: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingRight: 10 }}>
                      <PhaseIcon pct={data.phaseAccuracy!.opponent[phase]} />
                    </div>
                    <div style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, textTransform: 'capitalize' }}>
                      {phase}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-start', paddingLeft: 10 }}>
                      <PhaseIcon pct={data.phaseAccuracy!.player[phase]} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Divider */}
            <div style={{ height: 1, background: 'rgba(134,239,172,0.08)', margin: '16px 0' }} />

            {/* Start Review CTA */}
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => router.push(`/dashboard/games/${gameId}/review`)}
              style={{
                width: '100%', padding: '13px 0', borderRadius: 10, fontSize: 15, fontWeight: 800,
                background: isAnalyzing ? 'rgba(34,197,94,0.15)' : 'linear-gradient(135deg,#22c55e,#16a34a)',
                color: isAnalyzing ? 'rgba(134,239,172,0.4)' : '#fff',
                border: 'none', cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit', letterSpacing: '0.02em',
                boxShadow: isAnalyzing ? 'none' : '0 0 24px rgba(34,197,94,0.3)',
                transition: 'all 0.2s',
              }}
            >
              {isAnalyzing ? 'Analyzing…' : 'Start Review →'}
            </button>

          </div>
        </div>
      </div>
    </div>
  );
}
