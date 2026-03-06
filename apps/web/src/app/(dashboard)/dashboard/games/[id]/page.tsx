'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';

interface TurningPoint {
  ply: number;
  fen: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  swingCp: number;
  playedMoveUci: string;
  bestMoveUci: string;
  bestLinePv: string | null;
  category: string | null;
}

interface RecapData {
  gameId: string;
  openingName: string | null;
  result: string;
  color: string;
  playedAt: string;
  opponentUsername: string | null;
  opponentRating: number | null;
  playerRating: number | null;
  turningPoints: TurningPoint[];
  summary: {
    accuracyLike: number | null;
    keyLessons: string[];
    openingNote: string | null;
    endgameNote: string | null;
  } | null;
  analyzed: boolean;
}

type AnalysisState = 'idle' | 'triggering' | 'waiting' | 'done' | 'error';

const CATEGORY_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  blunder: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400', label: 'Blunder' },
  mistake: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-400', label: 'Mistake' },
  inaccuracy: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-700 dark:text-yellow-400', label: 'Inaccuracy' },
  miss: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', label: 'Miss' },
};

function cpToDisplay(cp: number): string {
  if (Math.abs(cp) >= 29000) return cp > 0 ? '+M' : '-M';
  const pawns = cp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

function moveNumFromPly(ply: number): string {
  const fullMove = Math.ceil(ply / 2);
  const side = ply % 2 === 1 ? 'W' : 'B';
  return `Move ${fullMove} (${side})`;
}

function EvalChart({ turningPoints }: { turningPoints: TurningPoint[] }) {
  if (!turningPoints.length) return null;
  const data = turningPoints.map((tp) => ({
    ply: tp.ply,
    before: Math.max(-1000, Math.min(1000, tp.evalBeforeCp)),
    after: Math.max(-1000, Math.min(1000, tp.evalAfterCp)),
  }));
  return (
    <div className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
          <XAxis dataKey="ply" hide />
          <YAxis domain={[-1000, 1000]} tickFormatter={(v) => cpToDisplay(v)} tick={{ fontSize: 10 }} />
          <Tooltip formatter={(v: number) => cpToDisplay(v)} labelFormatter={(l) => `Ply ${l}`} />
          <ReferenceLine y={0} stroke="#6b7280" strokeDasharray="3 3" />
          <Line type="monotone" dataKey="before" stroke="#6366f1" dot={false} strokeWidth={2} name="Before" />
          <Line type="monotone" dataKey="after" stroke="#f59e0b" dot={false} strokeWidth={2} name="After" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TurningPointCard({ tp, index }: { tp: TurningPoint; index: number }) {
  const style = CATEGORY_STYLES[tp.category ?? 'miss'] ?? CATEGORY_STYLES.miss;
  return (
    <div className={`rounded-lg border p-4 ${style.bg}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
          #{index + 1} — {moveNumFromPly(tp.ply)}
        </span>
        <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${style.text}`}>
          {style.label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm mb-3">
        <div>
          <span className="text-gray-500 dark:text-gray-400 text-xs">Eval before</span>
          <p className="font-mono font-semibold">{cpToDisplay(tp.evalBeforeCp)}</p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400 text-xs">Eval after</span>
          <p className={`font-mono font-semibold ${tp.swingCp > 0 ? 'text-red-600' : 'text-green-600'}`}>
            {cpToDisplay(tp.evalAfterCp)}
          </p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400 text-xs">You played</span>
          <p className="font-mono font-semibold">{tp.playedMoveUci}</p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400 text-xs">Best was</span>
          <p className="font-mono font-semibold text-green-700 dark:text-green-400">{tp.bestMoveUci}</p>
        </div>
      </div>
      {tp.bestLinePv && (
        <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">Best line: {tp.bestLinePv}</p>
      )}
      <p className="text-xs mt-1 font-semibold">
        Swing: <span className="text-red-600">{tp.swingCp > 0 ? '+' : ''}{tp.swingCp} cp</span>
      </p>
    </div>
  );
}

function AnalysisProgress({ state, error }: { state: AnalysisState; error: string | null }) {
  if (state === 'done') return null;

  const steps = [
    { key: 'triggering', label: 'Sending game to Stockfish...' },
    { key: 'waiting', label: 'Analysing positions (this takes ~5–15s)...' },
  ];

  return (
    <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-700 rounded-xl p-5">
      {state === 'error' ? (
        <div>
          <p className="text-red-600 dark:text-red-400 font-medium">Analysis failed</p>
          <p className="text-sm text-red-500 dark:text-red-400 mt-1">{error}</p>
          <p className="text-xs text-gray-500 mt-2">Make sure the analysis service is running on port 8000.</p>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <div className="mt-0.5">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-indigo-600 border-t-transparent" />
          </div>
          <div>
            <p className="text-indigo-700 dark:text-indigo-300 font-medium">
              {state === 'triggering' ? steps[0].label : steps[1].label}
            </p>
            <div className="flex gap-2 mt-2">
              {steps.map((s, i) => (
                <div
                  key={s.key}
                  className={`h-1.5 w-16 rounded-full transition-colors ${
                    (state === 'triggering' && i === 0) || (state === 'waiting' && i <= 1)
                      ? 'bg-indigo-500'
                      : 'bg-indigo-200 dark:bg-indigo-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GameRecapPage() {
  const params = useParams();
  const gameId = params.id as string;

  const [data, setData] = useState<RecapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [analysisState, setAnalysisState] = useState<AnalysisState>('idle');
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasTriggered = useRef(false);

  const fetchRecap = useCallback(async (): Promise<RecapData | null> => {
    const r = await fetch(`/api/games/${gameId}/recap`);
    if (!r.ok) return null;
    return r.json();
  }, [gameId]);

  const triggerAnalysis = useCallback(async () => {
    if (hasTriggered.current) return;
    hasTriggered.current = true;
    setAnalysisState('triggering');

    try {
      const r = await fetch(`/api/games/${gameId}/analyze`, { method: 'POST' });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${r.status}`);
      }
      // Analysis complete — fetch fresh recap data
      const fresh = await fetchRecap();
      if (fresh) setData(fresh);
      setAnalysisState('done');
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : String(err));
      setAnalysisState('error');
    }
  }, [gameId, fetchRecap]);

  // Initial load
  useEffect(() => {
    fetchRecap().then((d) => {
      if (!d) {
        setFetchError('Failed to load recap.');
        setLoading(false);
        return;
      }
      setData(d);
      setLoading(false);

      if (!d.analyzed) {
        // Auto-trigger analysis immediately
        setAnalysisState('triggering');
        triggerAnalysis();
      }
    });
  }, [fetchRecap, triggerAnalysis]);

  // While analysis is running, show "waiting" state after a short delay
  useEffect(() => {
    if (analysisState === 'triggering') {
      const t = setTimeout(() => setAnalysisState('waiting'), 1500);
      return () => clearTimeout(t);
    }
  }, [analysisState]);

  // Cleanup poll on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (fetchError || !data) {
    return (
      <div className="p-8 text-center">
        <p className="text-red-600">{fetchError ?? 'Game not found.'}</p>
        <Link href="/dashboard/games" className="text-indigo-600 hover:underline text-sm mt-2 block">
          ← Back to games
        </Link>
      </div>
    );
  }

  const isAnalyzed = data.analyzed || analysisState === 'done';
  const resultColor = data.result === 'win' ? 'text-green-600' : data.result === 'loss' ? 'text-red-600' : 'text-yellow-600';

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <Link href="/dashboard/games" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
        ← Back to games
      </Link>

      {/* Game header */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Game Recap</h1>
            {data.openingName && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{data.openingName}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-2xl font-bold capitalize ${resultColor}`}>{data.result}</span>
            <span className="text-sm text-gray-500 dark:text-gray-400 capitalize">as {data.color}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400">
          {data.opponentUsername && (
            <span>vs <strong>{data.opponentUsername}</strong>{data.opponentRating ? ` (${data.opponentRating})` : ''}</span>
          )}
          {data.playerRating && <span>Your rating: <strong>{data.playerRating}</strong></span>}
          <span>{new Date(data.playedAt).toLocaleDateString()}</span>
        </div>
      </div>

      {/* Analysis in progress */}
      {!isAnalyzed && (
        <AnalysisProgress state={analysisState} error={analysisError} />
      )}

      {/* Results */}
      {isAnalyzed && (
        <>
          {data.summary && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">Summary</h2>
              {data.summary.accuracyLike !== null && (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-600 dark:text-gray-400">Accuracy Score</span>
                    <span className="text-lg font-bold text-indigo-600">{data.summary.accuracyLike}%</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="bg-indigo-500 h-2 rounded-full transition-all"
                      style={{ width: `${data.summary.accuracyLike}%` }}
                    />
                  </div>
                </div>
              )}
              {data.summary.keyLessons.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">Key Lessons</p>
                  <ul className="space-y-1">
                    {data.summary.keyLessons.map((lesson, i) => (
                      <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <span className="text-indigo-500 mt-0.5">•</span>
                        {lesson}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.summary.openingNote && (
                <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 italic">{data.summary.openingNote}</p>
              )}
            </div>
          )}

          {data.turningPoints.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">Evaluation Swings</h2>
              <EvalChart turningPoints={data.turningPoints} />
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                Purple = eval before move · Orange = eval after move · Range capped at ±10.0
              </p>
            </div>
          )}

          {data.turningPoints.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">
                Critical Moments ({data.turningPoints.length})
              </h2>
              <div className="space-y-3">
                {data.turningPoints.map((tp, i) => (
                  <TurningPointCard key={tp.ply} tp={tp} index={i} />
                ))}
              </div>
            </div>
          )}

          {data.turningPoints.length === 0 && (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-700 rounded-xl p-5 text-center">
              <p className="text-green-700 dark:text-green-300 font-medium">No major turning points detected</p>
              <p className="text-sm text-green-600 dark:text-green-400 mt-1">
                You played a solid game with no significant evaluation drops.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
