'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { ReviewPosition, ChatArrow } from '@/components/ui/game-review-board';
import { CoachChat, type CoachPersona } from '@/components/ui/coach-chat';
import { KeyMomentsTour, type GuessResult } from '@/components/game-review/key-moments-tour';
import { resolveOpeningName } from '@/lib/eco-names';

// localStorage key for the "Show best moves" spoiler setting (Chess.com-style)
const SHOW_BEST_KEY = 'boardwise_show_best_moves';

const AUTO_OPENER: Record<CoachPersona, string> = {
  full: "Give me a coach's opening assessment of this game. Identify the 2-3 most important moments, navigate to the first key position, and tell me what I should have done differently. Keep it to 4-5 sentences per moment. End with one clear takeaway lesson.",
  tactical: "Focus on tactical moments. Identify 2-3 positions where a tactic was missed or miscalculated. Show each position and the correct idea with arrows. Keep it concise.",
  opening: "Review the opening phase (moves 1-15). Point out any theory deviations and name the variations. Show key positions. Give one clear recommendation.",
  positional: "Assess the positional aspects of this game — pawn structure, piece activity, and key squares. Show 2-3 critical moments. Avoid tactical lines; focus on the strategic picture.",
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
      // Deep analysis runs async on the worker (~1-2 min). The current board stays
      // visible (it's in React state) while we poll for the refined results — only
      // swap it in via onDone() once positions are re-populated.
      const deadline = Date.now() + 5 * 60 * 1000;
      while (Date.now() < deadline) {
        await new Promise((res) => setTimeout(res, 4000));
        const rev = await fetch(`/api/games/${gameId}/review`)
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null) as { analyzed?: boolean } | null;
        if (rev?.analyzed) {
          setState('done');
          onDone();
          return;
        }
      }
      throw new Error('Deep analysis is taking longer than usual — refresh to view results.');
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
  const [analysisState] = useState<AnalysisState>('done');
  const [analysisError] = useState<string | null>(null);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [currentPly, setCurrentPly] = useState(0);
  const [chatArrows, setChatArrows] = useState<ChatArrow[]>([]);
  const [highlightSquares, setHighlightSquares] = useState<string[]>([]);
  const [coachPersona, setCoachPersona] = useState<CoachPersona>('full');
  const [coachVisible, setCoachVisible] = useState(true);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [whatIfQuestion, setWhatIfQuestion] = useState('');

  // ── Key Moments tour state ──────────────────────────────────────────────────
  const [tourActive, setTourActive] = useState(false);
  const [guessRequest, setGuessRequest] = useState<{ ply: number; token: number } | null>(null);
  const [guessResult, setGuessResult] = useState<GuessResult | null>(null);
  const guessToken = useRef(0);
  // "Show best moves" user setting (spoiler control outside the tour)
  const [showBest, setShowBest] = useState(true);

  useEffect(() => {
    // Client-only page: read ?tour=1 and the persisted spoiler setting directly.
    setTourActive(new URLSearchParams(window.location.search).get('tour') === '1');
    setShowBest(localStorage.getItem(SHOW_BEST_KEY) !== 'false');
  }, []);

  const toggleShowBest = () => {
    setShowBest((v) => {
      localStorage.setItem(SHOW_BEST_KEY, String(!v));
      return !v;
    });
  };

  useEffect(() => {
    if (data?.playerColor) setBoardOrientation(data.playerColor);
  }, [data?.gameId, data?.playerColor]);

  const fetchReview = useCallback(async (): Promise<ReviewData | null> => {
    const r = await fetch(`/api/games/${gameId}/review`);
    if (!r.ok) return null;
    return r.json();
  }, [gameId]);

  useEffect(() => {
    fetchReview().then((d) => {
      if (!d) { setFetchError('Failed to load game.'); setLoading(false); return; }
      setData(d);
      setLoading(false);
      if (!d.analyzed) {
        // Analysis not ready — send back to summary page which owns the loading flow
        window.location.replace(`/dashboard/games/${gameId}`);
        return;
      }
      // analysisState is fixed to 'done' — board renders when d.analyzed is true
    });
  }, [fetchReview, gameId]);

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
        <Link href={`/dashboard/games/${gameId}`} className="text-indigo-600 hover:underline text-sm mt-2 block">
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
    <div
      className={
        reviewExpanded
          ? 'fixed inset-0 z-50 flex flex-col bg-background pt-14 md:pt-0'
          : 'bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5'
      }
    >
      {/* Header — sticky so Exit button is always reachable on mobile */}
      <div className={`flex items-center justify-between flex-wrap gap-2 shrink-0 ${reviewExpanded ? 'px-3 py-2 border-b border-gray-200 dark:border-gray-700 bg-background' : 'mb-4'}`}>
        {reviewExpanded ? (
          /* In full-screen: show Exit button prominently on the left for easy tap */
          <button
            type="button"
            onClick={() => setReviewExpanded(false)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            ◻ Exit full screen
          </button>
        ) : (
          <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">
            Move-by-Move Review
          </h2>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          {!tourActive && (
            <button
              type="button"
              onClick={() => setTourActive(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
              title="Guided walkthrough of this game's key moments"
            >
              🎓 Key Moments
            </button>
          )}
          {!tourActive && (
            <button
              type="button"
              onClick={toggleShowBest}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title="Toggle best-move arrows and lines (hide them to test yourself)"
            >
              {showBest ? '👁 Hide best moves' : '🙈 Show best moves'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCoachVisible((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {coachVisible ? '💬 Hide Coach' : '💬 Show Coach'}
          </button>
          {!reviewExpanded && (
            <button
              type="button"
              onClick={() => setReviewExpanded(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              ⛶ Full screen
            </button>
          )}
          <DeepAnalysisButton
            gameId={gameId}
            onDone={async () => {
              const fresh = await fetchReview();
              if (fresh) setData(fresh);
            }}
          />
        </div>
      </div>

      {/* Key Moments tour — coach card pinned above the board (Chess.com style) */}
      {tourActive && (
        <div className={reviewExpanded ? 'shrink-0 px-3 pt-3' : 'mb-4'}>
          <KeyMomentsTour
            positions={data.positions}
            playerColor={data.playerColor}
            openingName={displayOpeningName}
            originalAccuracy={data.summary?.accuracyLike ?? null}
            guessResult={guessResult}
            onGotoPly={(ply) => {
              setCurrentPly(Math.max(0, Math.min(totalPlies, ply)));
              setChatArrows([]);
              setHighlightSquares([]);
            }}
            onRequestGuess={(ply) => {
              guessToken.current += 1;
              setGuessRequest({ ply, token: guessToken.current });
            }}
            onHighlight={setHighlightSquares}
            onExplain={(question) => {
              setCoachVisible(true);
              setWhatIfQuestion(question);
            }}
            onExit={() => {
              setTourActive(false);
              setGuessRequest(null);
              setHighlightSquares([]);
            }}
          />
        </div>
      )}

      <div
        className={
          reviewExpanded
            ? 'flex-1 min-h-0 flex flex-col lg:flex-row gap-4 p-3 overflow-y-auto lg:overflow-hidden'
            : 'grid grid-cols-1 lg:grid-cols-[55%_45%] gap-4 items-stretch min-h-[420px]'
        }
      >
        <div className={reviewExpanded ? 'shrink-0 lg:flex-1 lg:min-h-0 flex flex-col items-center lg:items-stretch' : 'min-w-0 flex flex-col'}>
          <GameReviewBoard
            positions={data.positions}
            playerColor={data.playerColor}
            openingName={displayOpeningName}
            size={reviewExpanded ? 'large' : 'normal'}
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
            hideBestHints={tourActive || !showBest}
            hideRetryPrompt={tourActive}
            guessRequest={tourActive ? guessRequest : null}
            onGuessResult={setGuessResult}
          />
        </div>
        <div
          className={
            reviewExpanded
              ? 'w-full lg:w-[380px] xl:w-[420px] shrink-0 min-h-[320px] lg:min-h-0 flex flex-col'
              : 'min-h-[320px] lg:min-h-[420px] flex flex-col'
          }
          style={coachVisible ? undefined : { display: 'none' }}
        >
          <CoachChat
            key={coachPersona}
            gameId={gameId}
            autoOpenerPrompt={tourActive ? undefined : AUTO_OPENER[coachPersona]}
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
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {/* Back link */}
      <Link href={`/dashboard/games/${gameId}`} className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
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
