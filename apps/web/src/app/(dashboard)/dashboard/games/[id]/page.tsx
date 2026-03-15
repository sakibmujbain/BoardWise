'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { ReviewPosition, ChatArrow } from '@/components/ui/game-review-board';
import { CoachChat, type CoachPersona } from '@/components/ui/coach-chat';
import { resolveOpeningName } from '@/lib/eco-names';

const AUTO_OPENER: Record<CoachPersona, string> = {
  full: "Give me a coach's opening assessment of this game. Identify the 2-3 most important moments, navigate to the first one with [[GOTO:N]], and tell me what I should have done differently. Keep it to 4-5 sentences per moment. End with one clear takeaway lesson.",
  tactical: "Focus on tactical moments. Identify 2-3 positions where a tactic was missed or miscalculated. Use [[GOTO:N]] to show each position and [[ARROW:from-to:cyan]] to show the correct idea. Keep it concise.",
  opening: "Review the opening phase (moves 1-15). Point out any theory deviations and name the variations. Use [[GOTO:N]] to show key positions. Give one clear recommendation.",
  positional: "Assess the positional aspects of this game — pawn structure, piece activity, and key squares. Use [[GOTO:N]] to show 2-3 critical moments. Avoid tactical lines; focus on the strategic picture.",
};

const GameReviewBoard = dynamic(
  () => import('@/components/ui/game-review-board').then((m) => m.GameReviewBoard),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-xl animate-pulse" />
    ),
  }
);

// ─── Types ────────────────────────────────────────────────────────────────────

interface ReviewData {
  gameId: string;
  playerColor: 'white' | 'black';
  result: string;
  opponent: string;
  playerRating: number;
  opponentRating: number;
  openingName: string | null;
  eco: string | null;
  playedAt: string;
  summary: {
    accuracyLike: number | null;
    keyLessons: string[];
    openingNote: string | null;
  } | null;
  positions: ReviewPosition[];
  analyzed: boolean;
}

type AnalysisState = 'idle' | 'triggering' | 'analyzing' | 'done' | 'error';
type DeepState = 'idle' | 'running' | 'done' | 'error';

// ─── Analysis progress ────────────────────────────────────────────────────────

function AnalysisProgress({ state, error }: { state: AnalysisState; error: string | null }) {
  if (state === 'done' || state === 'idle') return null;

  if (state === 'error') {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-xl p-5">
        <p className="text-red-600 dark:text-red-400 font-medium">Analysis failed</p>
        {error && <p className="text-sm text-red-500 dark:text-red-400 mt-1">{error}</p>}
        <p className="text-xs text-gray-500 mt-2">Make sure the analysis service is running on port 8000.</p>
      </div>
    );
  }

  const steps = ['Sending to Stockfish…', 'Analysing every move…'];
  const stepIdx = state === 'triggering' ? 0 : 1;

  return (
    <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-700 rounded-xl p-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-indigo-600 border-t-transparent" />
        </div>
        <div className="flex-1">
          <p className="text-indigo-700 dark:text-indigo-300 font-medium">{steps[stepIdx]}</p>
          <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-1">
            Stockfish is evaluating every position in this game. This takes 20–60 s…
          </p>
          <div className="flex gap-2 mt-3">
            {steps.map((s, i) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= stepIdx ? 'bg-indigo-500' : 'bg-indigo-200 dark:bg-indigo-800'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DeepAnalysisButton({ gameId, onDone }: { gameId: string; onDone: () => void }) {
  const [state, setState] = useState<DeepState>('idle');
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setState('running');
    setError(null);
    try {
      const r = await fetch(`/api/games/${gameId}/analyze?mode=deep`, { method: 'POST' });
      if (!r.ok) {
        const b = await r.json().catch(() => ({})) as { error?: string };
        throw new Error(b.error ?? `HTTP ${r.status}`);
      }
      setState('done');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState('error');
    }
  };

  if (state === 'done') {
    return (
      <span className="text-xs text-green-600 dark:text-green-400 font-medium flex items-center gap-1">
        ✓ Deep analysis applied (depth 20)
      </span>
    );
  }

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <button
        onClick={run}
        disabled={state === 'running'}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700 disabled:opacity-50 transition-colors"
      >
        {state === 'running' ? (
          <>
            <span className="animate-spin inline-block w-3 h-3 border border-white border-t-transparent rounded-full" />
            Running deep analysis…
          </>
        ) : (
          '🔬 Deep Analysis (depth 20)'
        )}
      </button>
      {error && <span className="text-xs text-red-500">{error}</span>}
      {state === 'idle' && (
        <span className="text-xs text-gray-400">Up to 10/day · takes ~2 min</span>
      )}
    </div>
  );
}

// ─── Summary card ─────────────────────────────────────────────────────────────

function SummaryCard({ summary }: { summary: NonNullable<ReviewData['summary']> }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
      <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">Game Summary</h2>

      {summary.accuracyLike !== null && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-gray-600 dark:text-gray-400">Your Accuracy</span>
            <span className="text-xl font-bold text-indigo-600">{summary.accuracyLike}%</span>
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
            <div
              className="h-2.5 rounded-full transition-all"
              style={{
                width: `${summary.accuracyLike}%`,
                backgroundColor:
                  summary.accuracyLike >= 80 ? '#22c55e'
                  : summary.accuracyLike >= 60 ? '#6366f1'
                  : summary.accuracyLike >= 40 ? '#f59e0b'
                  : '#ef4444',
              }}
            />
          </div>
        </div>
      )}

      {summary.keyLessons.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-2">
            Key Lessons
          </p>
          <ul className="space-y-1.5">
            {summary.keyLessons.map((lesson, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                <span className="text-indigo-400 mt-0.5 shrink-0">•</span>
                {lesson}
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.openingNote && (
        <p className="text-sm text-gray-400 dark:text-gray-500 italic">{summary.openingNote}</p>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GameReviewPage() {
  const params = useParams();
  const gameId = params.id as string;

  const [data, setData] = useState<ReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [analysisState, setAnalysisState] = useState<AnalysisState>('idle');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [currentPly, setCurrentPly] = useState(0);
  const [chatArrows, setChatArrows] = useState<ChatArrow[]>([]);
  const [highlightSquares, setHighlightSquares] = useState<string[]>([]);
  const [coachPersona, setCoachPersona] = useState<CoachPersona>('full');
  const [coachVisible, setCoachVisible] = useState(true);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [whatIfQuestion, setWhatIfQuestion] = useState('');

  const hasTriggered = useRef(false);

  useEffect(() => {
    if (data?.playerColor) setBoardOrientation(data.playerColor);
  }, [data?.gameId, data?.playerColor]);

  const fetchReview = useCallback(async (): Promise<ReviewData | null> => {
    const r = await fetch(`/api/games/${gameId}/review`);
    if (!r.ok) return null;
    return r.json();
  }, [gameId]);

  const triggerAnalysis = useCallback(async () => {
    if (hasTriggered.current) return;
    hasTriggered.current = true;
    setAnalysisState('triggering');

    const tDelay = setTimeout(() => setAnalysisState('analyzing'), 1500);
    try {
      const r = await fetch(`/api/games/${gameId}/analyze`, { method: 'POST' });
      clearTimeout(tDelay);
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `HTTP ${r.status}`);
      }
      // Re-fetch fresh review data
      const fresh = await fetchReview();
      if (fresh) setData(fresh);
      setAnalysisState('done');
    } catch (err) {
      clearTimeout(tDelay);
      setAnalysisError(err instanceof Error ? err.message : String(err));
      setAnalysisState('error');
    }
  }, [gameId, fetchReview]);

  useEffect(() => {
    fetchReview().then((d) => {
      if (!d) { setFetchError('Failed to load game.'); setLoading(false); return; }
      setData(d);
      setLoading(false);
      if (!d.analyzed) triggerAnalysis();
      else setAnalysisState('done');
    });
  }, [fetchReview, triggerAnalysis]);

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

  const isAnalyzed = data.analyzed && analysisState !== 'triggering' && analysisState !== 'analyzing';
  const resultColor = data.result === 'win'
    ? 'text-green-600' : data.result === 'loss'
    ? 'text-red-600' : 'text-yellow-600';

  const displayOpeningName = resolveOpeningName(data.eco, data.openingName);

  const totalPlies = data.positions.length - 1;
  const reviewSection = isAnalyzed && data.positions.length > 0 && (
    <div className={reviewExpanded ? '' : 'bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5'}>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">
          Move-by-Move Review
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          {!reviewExpanded && (
            <button
              type="button"
              onClick={() => setCoachVisible((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title={coachVisible ? 'Hide AI Coach' : 'Show AI Coach'}
            >
              {coachVisible ? '💬 Hide Coach' : '💬 Show Coach'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setReviewExpanded((e) => !e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title={reviewExpanded ? 'Exit full screen' : 'Expand to full screen'}
          >
            {reviewExpanded ? (
              <>◻ Exit full screen</>
            ) : (
              <>⛶ Full screen</>
            )}
          </button>
          <DeepAnalysisButton
            gameId={gameId}
            onDone={async () => {
              const fresh = await fetchReview();
              if (fresh) setData(fresh);
            }}
          />
        </div>
      </div>

      {reviewExpanded ? (
        <GameReviewBoard
          positions={data.positions}
          playerColor={data.playerColor}
          openingName={displayOpeningName}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[55%_45%] gap-4 items-stretch min-h-[420px]">
          <div className="min-w-0 flex flex-col">
            <GameReviewBoard
              positions={data.positions}
              playerColor={data.playerColor}
              openingName={displayOpeningName}
              externalCurrentPly={currentPly}
              onPlyChange={(ply) => {
                setCurrentPly(ply);
                setChatArrows([]);
                setHighlightSquares([]);
              }}
              chatArrows={chatArrows}
              highlightSquares={highlightSquares}
              externalBoardOrientation={boardOrientation}
              onBoardOrientationChange={setBoardOrientation}
              onWhatIf={(ply, bestMoveSan) => {
                setCurrentPly(ply);
                setChatArrows([]);
                setHighlightSquares([]);
                setWhatIfQuestion(`What if I had played ${bestMoveSan} instead?`);
              }}
            />
          </div>
          <div className="min-h-[320px] lg:min-h-[420px] flex flex-col">
            <CoachChat
              key={coachPersona}
              gameId={gameId}
              autoOpenerPrompt={AUTO_OPENER[coachPersona]}
              currentPly={currentPly}
              persona={coachPersona}
              onPersonaChange={setCoachPersona}
              onGoto={(ply) => setCurrentPly(Math.max(0, Math.min(totalPlies, ply)))}
              onArrow={(a) => setChatArrows((prev) => [...prev, { startSquare: a.from, endSquare: a.to, color: a.color || '#06b6d4' }])}
              onHighlight={setHighlightSquares}
              onFlip={() => setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              onStreamStart={() => {
                setChatArrows([]);
                setHighlightSquares([]);
              }}
              prefilledQuestion={whatIfQuestion}
              onPrefilledConsumed={() => setWhatIfQuestion('')}
              visible={coachVisible}
            />
          </div>
        </div>
      )}
    </div>
  );

  if (reviewExpanded && isAnalyzed && data.positions.length > 0) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 px-3 sm:px-4 py-3 border-b border-border bg-card">
          <h2 className="text-base sm:text-lg font-semibold text-foreground truncate">Move-by-Move Review</h2>
          <div className="flex items-center gap-2 flex-wrap">
            <DeepAnalysisButton
              gameId={gameId}
              onDone={async () => {
                const fresh = await fetchReview();
                if (fresh) setData(fresh);
              }}
            />
            <button
              type="button"
              onClick={() => setReviewExpanded(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              ◻ Exit full screen
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-auto p-4">
          <div className="max-w-6xl mx-auto">
            <GameReviewBoard
              positions={data.positions}
              playerColor={data.playerColor}
              openingName={displayOpeningName}
              size="large"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {/* Back link */}
      <Link href="/dashboard/games" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
        ← Back to games
      </Link>

      {/* Game header */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-gray-100 truncate">Game Review</h1>
            {displayOpeningName && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{displayOpeningName}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-2xl font-bold capitalize ${resultColor}`}>{data.result}</span>
            <span className="text-sm text-gray-500 dark:text-gray-400 capitalize">as {data.playerColor}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400">
          <span>
            vs <strong>{data.opponent}</strong>
            {data.opponentRating ? ` (${data.opponentRating})` : ''}
          </span>
          {data.playerRating && (
            <span>Your rating: <strong>{data.playerRating}</strong></span>
          )}
          <span>{new Date(data.playedAt).toLocaleDateString()}</span>
        </div>
      </div>

      {/* Analysis progress */}
      {(analysisState === 'triggering' || analysisState === 'analyzing' || analysisState === 'error') && (
        <AnalysisProgress state={analysisState} error={analysisError} />
      )}

      {/* Review board */}
      {reviewSection}

      {/* Summary */}
      {isAnalyzed && data.summary && <SummaryCard summary={data.summary} />}
    </div>
  );
}
