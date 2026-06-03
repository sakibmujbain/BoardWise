'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Loader2, AlertTriangle } from 'lucide-react';
import { GameGraph } from '@/components/game-review/game-graph';
import { ClassificationTable } from '@/components/game-review/classification-table';
import { PhaseGrades } from '@/components/game-review/phase-grades';

// ── Types ─────────────────────────────────────────────────────────────────────

interface SummaryData {
  game: {
    id: string;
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

// ── Loading screen ─────────────────────────────────────────────────────────────

const MSGS = [
  'Connecting to analysis engine…',
  'Evaluating positions…',
  'Classifying moves…',
  'Computing accuracy…',
  'Building your summary…',
];

function LoadingScreen({ status }: { status: string }) {
  const [msgIdx, setMsgIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setMsgIdx((i) => (i + 1) % MSGS.length), 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{ minHeight: 400, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
      <div style={{ fontSize: 52, animation: 'pulse 1.5s ease-in-out infinite' }}>♟</div>
      <style>{`@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.6;transform:scale(0.9)}}`}</style>
      <div style={{ display: 'flex', gap: 8 }}>
        {[0,1,2].map((i) => (
          <div key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', animation: `bdot 1.2s ease-in-out ${i * 0.2}s infinite` }} />
        ))}
      </div>
      <style>{`@keyframes bdot{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-10px)}}`}</style>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#f0fdf4', marginBottom: 6 }}>Analyzing your game</div>
        <div style={{ fontSize: 13, color: '#86efac', opacity: 0.65 }}>{MSGS[msgIdx]}</div>
        <div style={{ fontSize: 11, color: '#86efac', opacity: 0.35, marginTop: 8 }}>
          {status === 'queued' ? 'Waiting in queue…' : 'Takes 30–60 seconds'}
        </div>
      </div>
    </div>
  );
}

// ── Accuracy badge ─────────────────────────────────────────────────────────────

function AccuracyBadge({ value, label }: { value: number | null; label: string }) {
  const color = value == null ? '#6b7280' : value >= 90 ? '#22c55e' : value >= 75 ? '#84cc16' : value >= 60 ? '#eab308' : '#ef4444';
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 10, color: '#86efac', opacity: 0.45, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{label}</div>
      <div style={{ fontSize: 34, fontWeight: 900, color, fontFamily: 'Georgia,serif', lineHeight: 1 }}>
        {value != null ? value.toFixed(1) : '—'}
      </div>
      <div style={{ fontSize: 10, color: '#86efac', opacity: 0.35, marginTop: 3 }}>accuracy</div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GameSummaryPage() {
  const params  = useParams();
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

  // Initial load — trigger analysis if none exists
  useEffect(() => {
    fetchSummary().then((d) => {
      if (d?.analysisStatus === 'none') triggerAnalysis();
    });
  }, [fetchSummary, triggerAnalysis]);

  // Poll while queued or running
  useEffect(() => {
    if (!data || data.analysisStatus === 'completed' || data.analysisStatus === 'failed') return;
    const t = setInterval(fetchSummary, 3000);
    return () => clearInterval(t);
  }, [data?.analysisStatus, fetchSummary]);

  if (error) return (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <AlertTriangle size={28} style={{ color: '#ef4444', margin: '0 auto 12px' }} />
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
  const resultColor = data.game.result === 'win' ? '#22c55e' : data.game.result === 'loss' ? '#ef4444' : '#eab308';
  const resultLabel = data.game.result === 'win' ? 'Victory' : data.game.result === 'loss' ? 'Defeat' : 'Draw';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 860, margin: '0 auto' }}>

      {/* Back */}
      <Link href="/dashboard/games" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#86efac', opacity: 0.5, fontSize: 13, textDecoration: 'none' }}>
        <ChevronLeft size={14} /> Games
      </Link>

      {/* Header */}
      <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 18, padding: '20px 24px', display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 22, fontWeight: 900, color: resultColor }}>{resultLabel}</span>
            <span style={{ fontSize: 12, color: '#86efac', opacity: 0.45, textTransform: 'capitalize' }}>as {data.game.color}</span>
          </div>
          <div style={{ fontSize: 15, color: '#f0fdf4', fontWeight: 600 }}>
            vs {data.game.opponent}
            <span style={{ fontWeight: 400, color: '#86efac', opacity: 0.5, marginLeft: 8, fontSize: 13 }}>
              ({data.game.player_rating} — {data.game.opponent_rating})
            </span>
          </div>
          {data.game.opening_name && (
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.4, marginTop: 4, fontStyle: 'italic' }}>{data.game.opening_name}</div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
          <AccuracyBadge value={data.game.accuracy_like} label="You" />
          <div style={{ fontSize: 20, color: '#86efac', opacity: 0.15 }}>vs</div>
          <AccuracyBadge value={null} label={data.game.opponent} />
        </div>
      </div>

      {/* Loading */}
      {isAnalyzing && <LoadingScreen status={data.analysisStatus} />}

      {/* Failed */}
      {data.analysisStatus === 'failed' && (
        <div style={{ padding: '18px 22px', borderRadius: 14, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <AlertTriangle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#fca5a5' }}>Analysis failed</div>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.55, marginTop: 2 }}>{data.analysisError ?? 'Unknown error'}</div>
          </div>
          <button type="button" onClick={() => { triggerAnalysis(); fetchSummary(); }}
            style={{ marginLeft: 'auto', padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)', cursor: 'pointer', fontFamily: 'inherit' }}>
            Retry
          </button>
        </div>
      )}

      {/* Summary content */}
      {data.analysisStatus === 'completed' && (
        <>
          {data.graph.length > 0 && (
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 18, padding: '20px 24px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>Game Graph</div>
              <GameGraph data={data.graph} />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.classifications && (
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 18, padding: '20px 24px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>Move Quality</div>
                <ClassificationTable player={data.classifications.player} opponent={data.classifications.opponent} playerName="You" opponentName={data.game.opponent} />
              </div>
            )}
            {data.phaseAccuracy && (
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 18, padding: '20px 24px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>Phase Performance</div>
                <PhaseGrades player={data.phaseAccuracy.player} opponent={data.phaseAccuracy.opponent} playerName="You" opponentName={data.game.opponent} />
              </div>
            )}
          </div>

          <div style={{ textAlign: 'center', paddingBottom: 12 }}>
            <button type="button" onClick={() => router.push(`/dashboard/games/${gameId}/review`)}
              style={{ padding: '15px 52px', borderRadius: 14, fontSize: 16, fontWeight: 800, background: 'linear-gradient(135deg,#22c55e,#16a34a)', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 0 32px rgba(34,197,94,0.35)', letterSpacing: '0.02em' }}>
              Start Review →
            </button>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.35, marginTop: 8 }}>Move-by-move analysis with AI coach</div>
          </div>
        </>
      )}
    </div>
  );
}
