'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReviewPosition } from '@/components/ui/game-review-board';
import {
  extractKeyMoments,
  narrateMoment,
  hintForMove,
  adjustedAccuracy,
  moveNumber,
  type Hint,
  type KeyMoment,
} from '@/lib/review-tour';

export interface GuessResult {
  ply: number;
  status: 'correct' | 'wrong' | 'sameMove' | 'revealed' | 'exited';
  attempts: number;
}

interface KeyMomentsTourProps {
  positions: ReviewPosition[];
  playerColor: 'white' | 'black';
  openingName?: string | null;
  originalAccuracy: number | null;
  /** Last guess outcome reported by GameReviewBoard (page relays it here). */
  guessResult: GuessResult | null;
  onGotoPly: (ply: number) => void;
  onRequestGuess: (ply: number) => void;
  onHighlight: (squares: string[]) => void;
  /** Send a question to the AI coach chat ("Explain more"). */
  onExplain: (question: string) => void;
  onExit: () => void;
}

type Resolution = 'found' | 'revealed' | 'skipped';

const KIND_BADGE: Record<KeyMoment['kind'], { label: string; cls: string }> = {
  blunder:   { label: '?? Blunder',   cls: 'bg-red-500/15 text-red-500' },
  mistake:   { label: '? Mistake',    cls: 'bg-orange-500/15 text-orange-500' },
  brilliant: { label: '!! Brilliant', cls: 'bg-cyan-500/15 text-cyan-500' },
};

export function KeyMomentsTour({
  positions,
  playerColor,
  openingName,
  originalAccuracy,
  guessResult,
  onGotoPly,
  onRequestGuess,
  onHighlight,
  onExplain,
  onExit,
}: KeyMomentsTourProps) {
  const moments = useMemo(
    () => extractKeyMoments(positions, playerColor),
    [positions, playerColor],
  );

  const [idx, setIdx] = useState(0);
  const [resolved, setResolved] = useState<Record<number, Resolution>>({});
  const [finished, setFinished] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);

  const moment = moments[idx] ?? null;

  // On moment entry: jump the board there and (if unsolved) start the guess.
  const enteredPly = useRef<number | null>(null);
  useEffect(() => {
    if (finished || !moment) return;
    if (enteredPly.current === moment.ply) return;
    enteredPly.current = moment.ply;
    setHint(null);
    onHighlight([]);
    if (moment.retryable && !resolved[moment.ply]) {
      // Solve from the position BEFORE the bad move.
      onGotoPly(moment.ply);
      onRequestGuess(moment.ply);
    } else {
      onGotoPly(moment.ply);
    }
  }, [idx, finished, moment?.ply]);

  // React to guess outcomes from the board.
  const lastResult = useRef<GuessResult | null>(null);
  useEffect(() => {
    if (!guessResult || guessResult === lastResult.current) return;
    lastResult.current = guessResult;
    if (!moment || guessResult.ply !== moment.ply) return;

    if (guessResult.status === 'correct') {
      setResolved((r) => ({ ...r, [moment.ply]: 'found' }));
      setHint(null);
      onHighlight([]);
    } else if (guessResult.status === 'revealed') {
      setResolved((r) => ({ ...r, [moment.ply]: 'revealed' }));
      setHint(null);
      onHighlight([]);
    } else if (guessResult.status === 'wrong' || guessResult.status === 'sameMove') {
      if (moment.bestMoveUci) {
        const h = hintForMove(moment.fenBefore, moment.bestMoveUci, guessResult.attempts);
        setHint(h);
        onHighlight(h.highlightSquares ?? []);
      }
    } else if (guessResult.status === 'exited' && !resolved[moment.ply]) {
      setResolved((r) => ({ ...r, [moment.ply]: 'skipped' }));
      setHint(null);
      onHighlight([]);
    }
  }, [guessResult]);

  const goToMoment = (next: number) => {
    setResolved((r) => {
      const out = { ...r };
      // Leaving an unanswered guess marks it skipped…
      if (moment && moment.retryable && !out[moment.ply]) out[moment.ply] = 'skipped';
      // …and revisiting a skipped moment re-arms the guess.
      const target = moments[next];
      if (target && out[target.ply] === 'skipped') delete out[target.ply];
      return out;
    });
    onHighlight([]);
    setHint(null);
    enteredPly.current = null;
    if (next >= moments.length) setFinished(true);
    else setIdx(Math.max(0, next));
  };

  const restart = () => {
    setResolved({});
    setFinished(false);
    setHint(null);
    enteredPly.current = null;
    lastResult.current = null;
    setIdx(0);
  };

  // ── Empty / finish states ────────────────────────────────────────────────────

  if (moments.length === 0) {
    return (
      <div className="rounded-xl border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 px-4 py-3 flex items-center justify-between gap-3">
        <p className="text-sm text-green-800 dark:text-green-300">
          🎉 No blunders or mistakes worth drilling — clean game! Browse the moves freely.
        </p>
        <button type="button" onClick={onExit} className="shrink-0 text-xs px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700">
          Browse game
        </button>
      </div>
    );
  }

  if (finished) {
    const foundPlies = new Set(
      Object.entries(resolved).filter(([, v]) => v === 'found').map(([k]) => Number(k)),
    );
    const retryableCount = moments.filter((m) => m.retryable).length;
    const adjusted = adjustedAccuracy(positions, playerColor, foundPlies);
    const improved = adjusted !== null && originalAccuracy !== null && adjusted > originalAccuracy;

    return (
      <div className="rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/20 px-4 py-4">
        <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200 mb-1">
          🏁 Tour complete — you found {foundPlies.size} of {retryableCount} best moves
        </p>
        {originalAccuracy !== null && adjusted !== null && (
          <p className="text-sm text-indigo-800 dark:text-indigo-300 mb-3">
            Accuracy: <strong>{originalAccuracy.toFixed(1)}%</strong>
            {improved && (
              <>
                {' '}→ <strong className="text-green-600 dark:text-green-400">{adjusted.toFixed(1)}%</strong>{' '}
                if you had played those moves in the game.
              </>
            )}
            {!improved && foundPlies.size === 0 && ' — reveal fewer, guess more next time!'}
          </p>
        )}
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={onExit} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
            Browse the game
          </button>
          <button type="button" onClick={restart} className="text-xs px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40">
            Restart tour
          </button>
          <button
            type="button"
            onClick={() => onExplain('What is the single most important lesson from this game?')}
            className="text-xs px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"
          >
            ✦ Ask the coach
          </button>
        </div>
      </div>
    );
  }

  // ── Active moment card ──────────────────────────────────────────────────────

  const m = moment!;
  const res = resolved[m.ply];
  const badge = KIND_BADGE[m.kind];
  const solvedLine =
    res === 'found' ? (
      <p className="text-sm text-green-700 dark:text-green-400 font-medium">
        ✓ You found {m.bestSan ?? 'the best move'}
        {m.swingCp >= 50 && <> — saving {(m.swingCp / 100).toFixed(1)} pawns</>}.
      </p>
    ) : res === 'revealed' ? (
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Best was <strong className="font-mono text-green-600 dark:text-green-400">{m.bestSan ?? m.bestMoveUci}</strong>
        {m.bestLinePv && <> · line: <span className="font-mono text-xs">{m.bestLinePv}</span></>}
      </p>
    ) : res === 'skipped' ? (
      <p className="text-sm text-slate-500 dark:text-slate-400">Skipped — revisit any time with ‹ Prev.</p>
    ) : null;

  const explainQuestion =
    m.kind === 'brilliant'
      ? `Why was my move ${m.san ?? ''} on move ${moveNumber(m.ply)} so strong?`
      : `Why was ${m.san ?? 'my move'} a ${m.kind} on move ${moveNumber(m.ply)}, and what was the idea behind ${m.bestSan ?? 'the best move'}?`;

  return (
    <div className="rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/20 px-4 py-3">
      {/* Header: progress + skip */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 shrink-0">
            🎓 Key moments
          </span>
          <span className="text-xs text-indigo-600/70 dark:text-indigo-400/70 shrink-0">
            {idx + 1} of {moments.length}
          </span>
          <div className="flex gap-1 ml-1">
            {moments.map((mm, i) => (
              <span
                key={mm.ply}
                className={`w-1.5 h-1.5 rounded-full ${
                  i === idx
                    ? 'bg-indigo-600 dark:bg-indigo-400'
                    : resolved[mm.ply] === 'found'
                      ? 'bg-green-500'
                      : resolved[mm.ply]
                        ? 'bg-slate-400'
                        : 'bg-indigo-300/50 dark:bg-indigo-700/50'
                }`}
              />
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="text-xs text-indigo-600/70 dark:text-indigo-400/70 hover:text-indigo-700 dark:hover:text-indigo-300 shrink-0"
        >
          Skip tour ✕
        </button>
      </div>

      {/* Narration */}
      <div className="flex items-start gap-2 mb-2">
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 mt-0.5 ${badge.cls}`}>
          {badge.label}
        </span>
        <p className="text-sm text-indigo-950 dark:text-indigo-100">
          {narrateMoment(m, openingName)}
        </p>
      </div>

      {/* Hint / solved status */}
      {hint && !res && (
        <p className="text-sm text-amber-700 dark:text-amber-400 mb-2">💡 {hint.text}</p>
      )}
      {solvedLine && <div className="mb-2">{solvedLine}</div>}

      {/* Controls */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => goToMoment(idx - 1)}
          disabled={idx === 0}
          className="text-xs px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-30"
        >
          ‹ Prev
        </button>
        <button
          type="button"
          onClick={() => goToMoment(idx + 1)}
          className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 font-semibold"
        >
          {idx + 1 >= moments.length ? 'Finish 🏁' : res || !m.retryable ? 'Next moment ›' : 'Skip moment ›'}
        </button>
        <button
          type="button"
          onClick={() => onExplain(explainQuestion)}
          className="text-xs px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"
        >
          ✦ Explain more
        </button>
      </div>
    </div>
  );
}
