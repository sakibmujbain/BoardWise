'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import { cn } from '@/lib/utils';
type Arrow = { startSquare: string; endSquare: string; color: string };

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ReviewPosition {
  ply: number;
  fen: string;
  movePlayed: string | null;
  evalCp: number;
  isMate: boolean;
  mateIn: number | null;
  bestMoveUci: string | null;
  bestLinePv: string | null;
  classification: string | null;
}

export type ChatArrow = { startSquare: string; endSquare: string; color: string };

interface GameReviewBoardProps {
  positions: ReviewPosition[];
  playerColor: 'white' | 'black';
  openingName?: string | null;
  /** When true (e.g. full-screen mode), board and layout use larger dimensions */
  size?: 'normal' | 'large';
  /** When set, board is controlled: ply and flip are owned by parent */
  externalCurrentPly?: number;
  onPlyChange?: (ply: number) => void;
  /** Arrows from AI coach (e.g. cyan); merged with Stockfish arrows */
  chatArrows?: ChatArrow[];
  /** Squares to pulse-highlight from coach */
  highlightSquares?: string[];
  /** When set with onBoardOrientationChange, board orientation is controlled by parent */
  externalBoardOrientation?: 'white' | 'black';
  onBoardOrientationChange?: (orientation: 'white' | 'black') => void;
  /** When provided, blunder/mistake badges show a "What if?" button that calls this with (ply, bestMoveSan) */
  onWhatIf?: (ply: number, bestMoveSan: string) => void;
  /** Hide all best-move spoilers (green arrow, "Best (that turn)" footer, best-line block).
   *  Used by the Key Moments tour and the "Show best moves" user setting. */
  hideBestHints?: boolean;
  /** Hide the standalone "Try to find the best move" pill (tour drives guessing itself). */
  hideRetryPrompt?: boolean;
  /** Programmatic guess control: when token changes, start retry mode at `ply`
   *  (the parent must also navigate externalCurrentPly to that ply). */
  guessRequest?: { ply: number; token: number } | null;
  /** Reports guess outcomes back to the parent (drives the tour's hint ladder). */
  onGuessResult?: (result: {
    ply: number;
    status: 'correct' | 'wrong' | 'sameMove' | 'revealed' | 'exited';
    attempts: number;
  }) => void;
}

// ─── Classification config ────────────────────────────────────────────────────

const CLASS_CONFIG: Record<string, { label: string; badge: string; color: string; bg: string }> = {
  brilliant: { label: '!!', badge: 'Brilliant', color: '#06b6d4', bg: 'bg-cyan-500' },
  best:      { label: '✓',  badge: 'Best',      color: '#22c55e', bg: 'bg-green-500' },
  excellent: { label: '✓',  badge: 'Excellent', color: '#86efac', bg: 'bg-green-400' },
  good:      { label: '·',  badge: 'Good',      color: '#94a3b8', bg: 'bg-slate-400' },
  inaccuracy:{ label: '?!', badge: 'Inaccuracy',color: '#facc15', bg: 'bg-yellow-400' },
  mistake:   { label: '?',  badge: 'Mistake',   color: '#f97316', bg: 'bg-orange-500' },
  blunder:   { label: '??', badge: 'Blunder',   color: '#ef4444', bg: 'bg-red-500'   },
};

// ─── Eval bar ─────────────────────────────────────────────────────────────────

function evalToWhitePercent(evalCp: number, isMate: boolean, mateIn: number | null): number {
  if (isMate) return mateIn !== null && mateIn > 0 ? 98 : 2;
  const pawns = evalCp / 100;
  const t = Math.tanh(pawns / 4);
  return Math.round(50 + 50 * t);
}

function formatEval(evalCp: number, isMate: boolean, mateIn: number | null): string {
  if (isMate && mateIn !== null) return `M${Math.abs(mateIn)}`;
  const pawns = evalCp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

function EvalBar({ evalCp, isMate, mateIn }: { evalCp: number; isMate: boolean; mateIn: number | null }) {
  const whitePct = evalToWhitePercent(evalCp, isMate, mateIn);
  const blackPct = 100 - whitePct;
  const label = formatEval(evalCp, isMate, mateIn);
  const isWhiteUp = evalCp >= 0 && !(isMate && mateIn !== null && mateIn < 0);

  return (
    <div className="flex flex-col items-center w-7 select-none" style={{ height: '100%' }}>
      <span className="text-[10px] font-bold text-white mb-0.5 min-h-[14px]">
        {!isWhiteUp ? label : ''}
      </span>
      <div className="flex-1 w-full rounded overflow-hidden flex flex-col" style={{ minHeight: 0 }}>
        <div className="w-full bg-gray-900 transition-all duration-300" style={{ height: `${blackPct}%` }} />
        <div className="w-full bg-gray-100 transition-all duration-300" style={{ height: `${whitePct}%` }} />
      </div>
      <span className="text-[10px] font-bold text-gray-900 dark:text-gray-100 mt-0.5 min-h-[14px]">
        {isWhiteUp ? label : ''}
      </span>
    </div>
  );
}

function HorizontalEvalBar({ evalCp, isMate, mateIn }: { evalCp: number; isMate: boolean; mateIn: number | null }) {
  const whitePct = evalToWhitePercent(evalCp, isMate, mateIn);
  const label = formatEval(evalCp, isMate, mateIn);
  const isWhiteUp = evalCp >= 0 && !(isMate && mateIn !== null && mateIn < 0);

  return (
    <div className="w-full select-none">
      {/* Bar */}
      <div className="w-full h-2.5 rounded overflow-hidden flex flex-row">
        {/* Black side — left */}
        <div
          className="h-full bg-gray-900 transition-all duration-300"
          style={{ width: `${100 - whitePct}%` }}
        />
        {/* White side — right */}
        <div
          className="h-full bg-gray-100 transition-all duration-300"
          style={{ width: `${whitePct}%` }}
        />
      </div>
      {/* Labels */}
      <div className="flex justify-between mt-0.5 px-0.5">
        <span className="text-[10px] font-bold text-white leading-none">
          {!isWhiteUp ? label : ''}
        </span>
        <span className="text-[10px] font-bold text-gray-300 leading-none">
          {isWhiteUp ? label : ''}
        </span>
      </div>
    </div>
  );
}

// ─── Move list ────────────────────────────────────────────────────────────────

function getMovesSan(positions: ReviewPosition[]): string[] {
  const sans: string[] = [];
  if (positions.length < 2) return sans;

  // Reconstruct SANs by replaying moves
  const startFen = positions[0]!.fen;
  const chess = new Chess(startFen);
  for (let i = 1; i < positions.length; i++) {
    const uci = positions[i]!.movePlayed;
    if (!uci) { sans.push(''); continue; }
    try {
      const result = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      sans.push(result?.san ?? uci);
    } catch {
      sans.push(uci);
    }
  }
  return sans;
}

function uciToSan(fen: string, uci: string): string | null {
  if (!uci || uci.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : undefined,
    });
    return move?.san ?? null;
  } catch {
    return null;
  }
}

interface MoveListProps {
  positions: ReviewPosition[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  moveListRef: React.RefObject<HTMLDivElement | null>;
  onWhatIf?: (ply: number, bestMoveSan: string) => void;
}

function MoveList({ positions, currentPly, onSelectPly, moveListRef, onWhatIf }: MoveListProps) {
  const sans = getMovesSan(positions);
  // Group into pairs: [white_idx, black_idx] per move number
  const movePairs: Array<[number, number | null]> = [];
  for (let i = 1; i < positions.length; i += 2) {
    movePairs.push([i, i + 1 < positions.length ? i + 1 : null]);
  }

  return (
    <div
      ref={moveListRef as React.RefObject<HTMLDivElement>}
      className="overflow-y-auto flex-1 text-sm font-mono"
      style={{ minHeight: 0 }}
    >
      <table className="w-full border-collapse">
        <tbody>
          {movePairs.map(([wi, bi], pairIdx) => {
            const wCls = positions[wi]?.classification;
            const bCls = bi !== null ? positions[bi]?.classification : null;
            const wConf = wCls ? CLASS_CONFIG[wCls] : null;
            const bConf = bCls ? CLASS_CONFIG[bCls] : null;
            return (
              <tr
                key={pairIdx}
                className="border-b border-gray-100 dark:border-gray-800"
              >
                {/* Move number */}
                <td className="px-2 py-1 text-gray-400 text-xs w-8 text-right select-none">
                  {pairIdx + 1}.
                </td>
                {/* White move */}
                <td className="px-1 py-1 w-[45%]">
                  <div className="flex items-center gap-1 w-full min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectPly(wi)}
                      className={`flex-1 min-w-0 text-left px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
                        currentPly === wi
                          ? 'bg-indigo-600 text-white'
                          : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200'
                      }`}
                    >
                      <span>{sans[wi - 1]}</span>
                      {wConf && (
                        <span
                          className="text-[10px] font-bold ml-auto shrink-0"
                          style={{ color: currentPly === wi ? 'white' : wConf.color }}
                        >
                          {wConf.label}
                        </span>
                      )}
                    </button>
                    {onWhatIf && (wConf?.badge === 'Blunder' || wConf?.badge === 'Mistake') && (() => {
                      const prevPos = positions[wi - 1];
                      const bestUci = prevPos?.bestMoveUci;
                      const bestSan = bestUci && prevPos ? uciToSan(prevPos.fen, bestUci) : null;
                      return bestSan ? (
                        <button
                          type="button"
                          onClick={() => onWhatIf(wi, bestSan)}
                          className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/30"
                          title={`What if I had played ${bestSan}?`}
                        >
                          What if?
                        </button>
                      ) : null;
                    })()}
                  </div>
                </td>
                {/* Black move */}
                <td className="px-1 py-1 w-[45%]">
                  {bi !== null ? (
                    <div className="flex items-center gap-1 w-full min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectPly(bi)}
                        className={`flex-1 min-w-0 text-left px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
                          currentPly === bi
                            ? 'bg-indigo-600 text-white'
                            : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200'
                        }`}
                      >
                        <span>{sans[bi - 1]}</span>
                        {bConf && (
                          <span
                            className="text-[10px] font-bold ml-auto shrink-0"
                            style={{ color: currentPly === bi ? 'white' : bConf.color }}
                          >
                            {bConf.label}
                          </span>
                        )}
                      </button>
                      {onWhatIf && (bConf?.badge === 'Blunder' || bConf?.badge === 'Mistake') && (() => {
                        const prevPos = positions[bi - 1];
                        const bestUci = prevPos?.bestMoveUci;
                        const bestSan = bestUci && prevPos ? uciToSan(prevPos.fen, bestUci) : null;
                        return bestSan ? (
                          <button
                            type="button"
                            onClick={() => onWhatIf(bi, bestSan)}
                            className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/30"
                            title={`What if I had played ${bestSan}?`}
                          >
                            What if?
                          </button>
                        ) : null;
                      })()}
                    </div>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Retry Mistakes banner ──────────────────────────────────────────────────

function RetryBanner({
  status, attempts, bestSan, swingPawns, onReveal, onExit,
}: {
  status: 'active' | 'wrong' | 'sameMove' | 'correct' | 'revealed';
  attempts: number;
  bestSan: string | null;
  swingPawns: number;
  onReveal: () => void;
  onExit: () => void;
}) {
  const base = 'flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg w-full justify-center flex-wrap';

  if (status === 'correct') {
    return (
      <div className={cn(base, 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300')}>
        <span className="font-bold">🎯 Best move!</span>
        {swingPawns >= 0.5 && <span>Saves {swingPawns.toFixed(1)} vs what you played.</span>}
        <button type="button" onClick={onExit} className="ml-1 px-2 py-0.5 rounded bg-green-600 text-white hover:bg-green-700">
          Continue review →
        </button>
      </div>
    );
  }
  if (status === 'revealed') {
    return (
      <div className={cn(base, 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300')}>
        <span>The best move was <strong className="font-mono text-green-600 dark:text-green-400">{bestSan ?? '—'}</strong>.</span>
        <button type="button" onClick={onExit} className="ml-1 px-2 py-0.5 rounded bg-slate-600 text-white hover:bg-slate-700">
          Continue review →
        </button>
      </div>
    );
  }

  // active / wrong / sameMove
  const tone =
    status === 'wrong' || status === 'sameMove'
      ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
      : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300';
  const message =
    status === 'sameMove' ? "That's the move you played — it's why you lost the thread. Try a different one."
    : status === 'wrong'  ? 'Not the engine\'s choice. Try again, or reveal it.'
    : '🎯 Your move — find the best continuation.';

  return (
    <div className={cn(base, tone)}>
      <span>{message}</span>
      {attempts > 0 && <span className="opacity-60">· {attempts} {attempts === 1 ? 'try' : 'tries'}</span>}
      <button type="button" onClick={onReveal} className="ml-1 px-2 py-0.5 rounded bg-white/70 dark:bg-black/30 hover:bg-white dark:hover:bg-black/50">
        Reveal
      </button>
      <button type="button" onClick={onExit} className="px-2 py-0.5 rounded hover:bg-white/50 dark:hover:bg-black/20 opacity-70">
        Exit
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function GameReviewBoard({
  positions,
  playerColor,
  openingName,
  size = 'normal',
  externalCurrentPly,
  onPlyChange,
  chatArrows = [],
  highlightSquares = [],
  externalBoardOrientation,
  onBoardOrientationChange,
  onWhatIf,
  hideBestHints = false,
  hideRetryPrompt = false,
  guessRequest = null,
  onGuessResult,
}: GameReviewBoardProps) {
  const [internalPly, setInternalPly] = useState(0);
  const [internalOrientation, setInternalOrientation] = useState<'white' | 'black'>(playerColor);
  const boardOrientation = externalBoardOrientation ?? internalOrientation;
  const setBoardOrientation = onBoardOrientationChange ?? setInternalOrientation;

  // ── Retry Mistakes state ──────────────────────────────────────────────────
  // When the user is on one of their own blunders/mistakes, they can re-play the
  // position to try to find the engine's best move. Self-contained — never mutates
  // currentPly, so normal review/navigation is unaffected.
  const [retry, setRetry] = useState<{
    atPly: number;
    fen: string;                                  // board FEN during the drill
    status: 'active' | 'wrong' | 'sameMove' | 'correct' | 'revealed';
    attempts: number;
  } | null>(null);
  const [retrySelected, setRetrySelected] = useState<string | null>(null); // click-to-move selection
  const moveListRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const isControlled = externalCurrentPly !== undefined && onPlyChange !== undefined;
  const currentPly = isControlled ? Math.max(0, Math.min(positions.length - 1, externalCurrentPly ?? 0)) : internalPly;
  const setCurrentPly = isControlled ? onPlyChange! : setInternalPly;

  const boardWidth = size === 'large' ? 520 : 380;
  const blockHeight = size === 'large' ? 560 : 420;

  const pos = positions[currentPly] ?? positions[0];
  if (!pos) return null;

  const totalPlies = positions.length - 1;

  // ─── Arrow flow ─────────────────────────────────────────────────────────────
  // 1) Stockfish arrows: from analysis_positions we have per-ply bestMoveUci (best move from that
  //    position) and movePlayed (move actually played to reach next position). We show:
  //    - Green: best move from the previous position (what you should have played).
  //    - Red/orange: move that was played (if it wasn’t the best). UCI is always from+to (e.g. b1b6 = b1→b6).
  // 2) Coach arrows: AI can emit [[ARROW:from-to:color]]. We only draw them if they are legal
  //    in the current board position to avoid nonsense (e.g. bishop moving one square).
  // 3) Deduplicate by start-end so react-chessboard never gets duplicate keys.

  const arrows: Arrow[] = [];
  if (currentPly > 0) {
    const playedUci = pos.movePlayed;
    const prevPos = positions[currentPly - 1];
    const bestForThatTurn = prevPos?.bestMoveUci;
    const isBest = playedUci && bestForThatTurn && playedUci === bestForThatTurn;
    // Green best-move arrow is a spoiler — suppressed when hideBestHints is on.
    if (!hideBestHints && bestForThatTurn && bestForThatTurn.length >= 4) {
      arrows.push({
        startSquare: bestForThatTurn.slice(0, 2),
        endSquare: bestForThatTurn.slice(2, 4),
        color: '#22c55e',
      });
    }
    if (playedUci && playedUci.length >= 4 && !isBest) {
      arrows.push({
        startSquare: playedUci.slice(0, 2),
        endSquare: playedUci.slice(2, 4),
        color: pos.classification === 'blunder' ? '#ef4444'
             : pos.classification === 'mistake' ? '#f97316'
             : pos.classification === 'inaccuracy' ? '#facc15'
             : '#94a3b8',
      });
    }
  }
  if (!hideBestHints && currentPly === 0 && pos.bestMoveUci && pos.bestMoveUci.length >= 4) {
    arrows.push({
      startSquare: pos.bestMoveUci.slice(0, 2),
      endSquare: pos.bestMoveUci.slice(2, 4),
      color: '#22c55e',
    });
  }

  chatArrows.forEach((a) => {
    const from = a.startSquare.toLowerCase();
    const to = a.endSquare.toLowerCase();
    if (from.length !== 2 || to.length !== 2 || from === to) return;
    try {
      const chessValidate = new Chess(pos.fen);
      const move = chessValidate.move({
        from,
        to,
        promotion: (from[1] === '7' || from[1] === '2') && (to[1] === '8' || to[1] === '1') ? 'q' : undefined,
      });
      if (!move) return;
      arrows.push({
        startSquare: from,
        endSquare: to,
        color: a.color || '#06b6d4',
      });
    } catch {
      // Invalid move (e.g. d8→d8, or illegal for position): skip this coach arrow
    }
  });

  const seen = new Set<string>();
  const arrowsFinal: Arrow[] = [];
  for (const a of arrows) {
    const key = `${a.startSquare}-${a.endSquare}`;
    if (seen.has(key)) continue;
    seen.add(key);
    arrowsFinal.push(a);
  }

  // Square styles: last move highlight + coach highlightSquares
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (currentPly > 0 && pos.movePlayed && pos.movePlayed.length >= 4) {
    const from = pos.movePlayed.slice(0, 2);
    const to = pos.movePlayed.slice(2, 4);
    squareStyles[from] = { backgroundColor: 'rgba(99, 102, 241, 0.25)' };
    squareStyles[to]   = { backgroundColor: 'rgba(99, 102, 241, 0.45)' };
  }
  highlightSquares.forEach((sq) => {
    squareStyles[sq] = { ...squareStyles[sq], backgroundColor: 'rgba(6, 182, 212, 0.35)' };
  });

  const classConf = pos.classification ? CLASS_CONFIG[pos.classification] : null;

  // ── Retry Mistakes: derived values + handlers ───────────────────────────────
  const prevForRetry = currentPly > 0 ? positions[currentPly - 1] : undefined;
  const moverIsPlayer = currentPly > 0 && ((playerColor === 'white') === (currentPly % 2 === 1));
  const canRetry =
    moverIsPlayer &&
    (pos.classification === 'blunder' || pos.classification === 'mistake') &&
    !!prevForRetry?.bestMoveUci && !!prevForRetry?.fen;

  const retrying = retry?.atPly === currentPly;
  const retrySolved = retrying && (retry?.status === 'correct' || retry?.status === 'revealed');
  const hideHints = retrying && !retrySolved; // hide eval bars/arrows/eval text while drilling
  const bestSanForRetry = prevForRetry?.bestMoveUci && prevForRetry?.fen
    ? uciToSan(prevForRetry.fen, prevForRetry.bestMoveUci)
    : null;
  const playedMoveUci = pos.movePlayed; // captured for use inside the drop closure
  // Eval swing the user threw away (pawns) — the reward number when they solve it
  const swingPawns = prevForRetry ? Math.abs(prevForRetry.evalCp - pos.evalCp) / 100 : 0;

  function applyUci(fen: string, uci: string): string | null {
    try {
      const c = new Chess(fen);
      c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length === 5 ? uci[4] : undefined });
      return c.fen();
    } catch { return null; }
  }

  function startRetry() {
    if (!canRetry || !prevForRetry?.fen) return;
    setRetrySelected(null);
    setRetry({ atPly: currentPly, fen: prevForRetry.fen, status: 'active', attempts: 0 });
  }

  function exitRetry() {
    if (retry) onGuessResult?.({ ply: retry.atPly, status: 'exited', attempts: retry.attempts });
    setRetrySelected(null);
    setRetry(null);
  }

  function revealAnswer() {
    if (!prevForRetry?.fen || !prevForRetry.bestMoveUci) return;
    setRetrySelected(null);
    const after = applyUci(prevForRetry.fen, prevForRetry.bestMoveUci);
    if (retry) onGuessResult?.({ ply: retry.atPly, status: 'revealed', attempts: retry.attempts });
    setRetry((r) => (r ? { ...r, fen: after ?? r.fen, status: 'revealed' } : r));
  }

  // Core move attempt — shared by drag and click. Returns true if a legal move was made.
  function attemptRetryMove(from: string, to: string): boolean {
    if (!retry || retrySolved || !prevForRetry?.fen || !prevForRetry.bestMoveUci) return false;
    const chess = new Chess(prevForRetry.fen);
    const moving = chess.get(from as Square);
    const needPromo = moving?.type === 'p' && (to[1] === '8' || to[1] === '1');
    let move;
    try {
      move = chess.move({ from, to, promotion: needPromo ? 'q' : undefined });
    } catch { return false; }       // illegal move
    if (!move) return false;

    const playedUci = move.lan; // long algebraic == UCI (handles promotion e7e8q)
    const atPly = retry.atPly;
    if (playedUci === prevForRetry.bestMoveUci) {
      onGuessResult?.({ ply: atPly, status: 'correct', attempts: retry.attempts });
      setRetry((r) => (r ? { ...r, fen: chess.fen(), status: 'correct' } : r));
    } else if (playedMoveUci && playedUci === playedMoveUci) {
      onGuessResult?.({ ply: atPly, status: 'sameMove', attempts: retry.attempts + 1 });
      setRetry((r) => (r ? { ...r, status: 'sameMove', attempts: r.attempts + 1 } : r));
    } else {
      onGuessResult?.({ ply: atPly, status: 'wrong', attempts: retry.attempts + 1 });
      setRetry((r) => (r ? { ...r, status: 'wrong', attempts: r.attempts + 1 } : r));
    }
    return true;
  }

  // Programmatic guess start (Key Moments tour). Fires once per token, and only
  // once the parent has navigated the board to the requested ply.
  const lastGuessToken = useRef<number | null>(null);
  useEffect(() => {
    if (!guessRequest) return;
    if (lastGuessToken.current === guessRequest.token) return;
    if (currentPly !== guessRequest.ply) return;
    if (!canRetry || !prevForRetry?.fen) return;
    lastGuessToken.current = guessRequest.token;
    setRetrySelected(null);
    setRetry({ atPly: guessRequest.ply, fen: prevForRetry.fen, status: 'active', attempts: 0 });
  }, [guessRequest, currentPly, canRetry, prevForRetry?.fen]);

  // Drag-to-move
  function handleRetryDrop(args: { piece: { pieceType: string }; sourceSquare: string; targetSquare: string | null }): boolean {
    setRetrySelected(null);
    const { sourceSquare, targetSquare } = args;
    if (sourceSquare && targetSquare != null) attemptRetryMove(sourceSquare, targetSquare);
    return false; // board position is controlled via the `position` prop
  }

  // Click-to-move (tap piece, then tap destination) — essential on mobile
  function handleRetrySquareClick(square: string) {
    if (!retry || retrySolved || !prevForRetry?.fen) return;
    const chess = new Chess(prevForRetry.fen);
    const clicked = chess.get(square as Square);

    if (!retrySelected) {
      // first tap — select one of the side-to-move's pieces
      if (clicked && clicked.color === chess.turn()) setRetrySelected(square);
      return;
    }
    if (square === retrySelected) { setRetrySelected(null); return; } // tap again to deselect

    // second tap — attempt the move; if illegal, maybe it's a re-select of another own piece
    const moved = attemptRetryMove(retrySelected, square);
    if (moved) {
      setRetrySelected(null);
    } else if (clicked && clicked.color === chess.turn()) {
      setRetrySelected(square);
    } else {
      setRetrySelected(null);
    }
  }

  // Keyboard navigation (disabled while drilling so ←/→ don't escape the retry)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (retrying) return;
      if (e.key === 'ArrowLeft')  setCurrentPly(Math.max(0, currentPly - 1));
      if (e.key === 'ArrowRight') setCurrentPly(Math.min(totalPlies, currentPly + 1));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [totalPlies, currentPly, retrying]);

  // Scroll active move into view
  useEffect(() => {
    if (activeMoveRef.current && moveListRef.current) {
      activeMoveRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentPly]);

  const goTo = useCallback((ply: number) => {
    if (retrying) return; // finish/exit the drill first (via the banner)
    setCurrentPly(Math.max(0, Math.min(totalPlies, ply)));
  }, [totalPlies, retrying]);

  // ── Board display, switched for retry mode ──────────────────────────────────
  const retryBestArrow: Arrow[] =
    retrySolved && prevForRetry?.bestMoveUci && prevForRetry.bestMoveUci.length >= 4
      ? [{ startSquare: prevForRetry.bestMoveUci.slice(0, 2), endSquare: prevForRetry.bestMoveUci.slice(2, 4), color: '#22c55e' }]
      : [];
  const boardFen = retrying ? retry!.fen : pos.fen;
  const boardArrows = hideHints ? [] : retrying ? retryBestArrow : arrowsFinal;
  const boardInteractive = retrying && !retrySolved;

  // Highlight the selected piece + its legal targets during click-to-move.
  // Coach/tour highlightSquares (e.g. hint "look at this square") apply here too.
  const retrySquareStyles: Record<string, React.CSSProperties> = {};
  highlightSquares.forEach((sq) => {
    retrySquareStyles[sq] = { backgroundColor: 'rgba(245, 158, 11, 0.45)' };
  });
  if (boardInteractive && retrySelected && prevForRetry?.fen) {
    retrySquareStyles[retrySelected] = { backgroundColor: 'rgba(99, 102, 241, 0.5)' };
    try {
      const c = new Chess(prevForRetry.fen);
      for (const m of c.moves({ square: retrySelected as Square, verbose: true })) {
        retrySquareStyles[m.to] = {
          background: 'radial-gradient(circle, rgba(99,102,241,0.55) 24%, transparent 26%)',
        };
      }
    } catch { /* no legal moves */ }
  }
  const boardSquareStyles = retrying ? retrySquareStyles : squareStyles;

  return (
    <div className="flex flex-col gap-4">
      {/* Opening name */}
      {openingName && (
        <p className="text-sm text-gray-500 dark:text-gray-400 italic text-center">{openingName}</p>
      )}

      {/* Main layout: eval bar + board | move list (stack on small screens) */}
      <div className={cn('flex flex-col lg:flex-row gap-3 items-stretch', size === 'large' ? 'lg:min-h-[560px]' : 'lg:min-h-[420px]')}>
        {/* Eval bar + Board column */}
        <div className="flex gap-2 items-stretch flex-shrink-0 justify-center lg:justify-start">
          {/* Vertical eval bar — desktop only. Neutralised (50/50) while drilling so it doesn't reveal who's winning. */}
          <div style={{ height: blockHeight }} className="hidden lg:block">
            <EvalBar evalCp={hideHints ? 0 : pos.evalCp} isMate={hideHints ? false : pos.isMate} mateIn={hideHints ? null : pos.mateIn} />
          </div>

          {/* Board — fluid width on small screens, fixed on larger */}
          <div className="flex flex-col gap-2 w-full max-w-[min(100vw-2rem,380px)] lg:max-w-[380px] shrink-0 mx-auto lg:mx-0" style={size === 'large' ? { maxWidth: 'min(100vw - 2rem, 520px)' } : undefined}>
            {/* Horizontal eval bar — mobile only */}
            <div className="block lg:hidden">
              <HorizontalEvalBar evalCp={hideHints ? 0 : pos.evalCp} isMate={hideHints ? false : pos.isMate} mateIn={hideHints ? null : pos.mateIn} />
            </div>

            {/* Retry banner OR classification badge above board */}
            <div className="min-h-6 flex items-center justify-center">
              {retrying ? (
                <RetryBanner
                  status={retry!.status}
                  attempts={retry!.attempts}
                  bestSan={bestSanForRetry}
                  swingPawns={swingPawns}
                  onReveal={revealAnswer}
                  onExit={exitRetry}
                />
              ) : canRetry && !hideRetryPrompt ? (
                <button
                  type="button"
                  onClick={startRetry}
                  className="flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm"
                  title="Re-play this position and try to find the best move"
                >
                  <span className="font-bold" style={{ color: classConf?.color === '#ef4444' ? '#fca5a5' : '#fdba74' }}>
                    {classConf?.label}
                  </span>
                  Try to find the best move →
                </button>
              ) : classConf ? (
                <span
                  className="text-xs font-bold px-3 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: classConf.color }}
                >
                  {classConf.badge} {classConf.label}
                </span>
              ) : (
                <span className="text-xs text-gray-400">
                  {currentPly === 0 ? 'Starting position' : ''}
                </span>
              )}
            </div>

            <div className="relative">
              <Chessboard
                options={{
                  position: boardFen,
                  boardOrientation,
                  arrows: boardArrows,
                  squareStyles: boardSquareStyles,
                  allowDragging: boardInteractive,
                  onPieceDrop: boardInteractive ? handleRetryDrop : undefined,
                  onSquareClick: boardInteractive ? (args: { square: string }) => handleRetrySquareClick(args.square) : undefined,
                  onPieceClick: boardInteractive ? (args: { square: string | null }) => { if (args.square) handleRetrySquareClick(args.square); } : undefined,
                  boardStyle: {
                    borderRadius: '8px',
                    boxShadow: retrying
                      ? `0 4px 12px rgba(0,0,0,0.25), 0 0 0 3px ${retry?.status === 'wrong' || retry?.status === 'sameMove' ? 'rgba(239,68,68,0.6)' : retrySolved ? 'rgba(34,197,94,0.7)' : 'rgba(99,102,241,0.6)'}`
                      : '0 4px 12px rgba(0,0,0,0.25)',
                    width: '100%',
                    maxWidth: `${boardWidth}px`,
                  },
                  darkSquareStyle: { backgroundColor: '#4a7c59' },
                  lightSquareStyle: { backgroundColor: '#f0d9b5' },
                }}
              />
              {/* Flip button */}
              <button
                onClick={() => setBoardOrientation(boardOrientation === 'white' ? 'black' : 'white')}
                className="absolute bottom-2 right-2 bg-white/80 dark:bg-gray-800/80 text-xs px-2 py-1 rounded shadow hover:bg-white dark:hover:bg-gray-700 transition-colors"
                title="Flip board"
              >
                ⇅
              </button>
            </div>

            {/* Navigation controls */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => goTo(0)}
                disabled={currentPly === 0}
                className="flex-1 py-1.5 text-sm rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
                title="Start (Home)"
              >
                ⏮
              </button>
              <button
                onClick={() => goTo(currentPly - 1)}
                disabled={currentPly === 0}
                className="flex-1 py-1.5 text-sm rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
                title="Previous (←)"
              >
                ◀
              </button>
              <span className="text-xs text-gray-500 dark:text-gray-400 px-2 min-w-[60px] text-center">
                {currentPly === 0
                  ? 'Start'
                  : `${Math.ceil(currentPly / 2)}${currentPly % 2 === 1 ? '.' : '...'}`
                }
              </span>
              <button
                onClick={() => goTo(currentPly + 1)}
                disabled={currentPly >= totalPlies}
                className="flex-1 py-1.5 text-sm rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
                title="Next (→)"
              >
                ▶
              </button>
              <button
                onClick={() => goTo(totalPlies)}
                disabled={currentPly >= totalPlies}
                className="flex-1 py-1.5 text-sm rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
                title="End"
              >
                ⏭
              </button>
            </div>

            {/* Eval display — hidden while drilling so it doesn't reveal the answer */}
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 px-1" style={{ visibility: hideHints ? 'hidden' : 'visible' }}>
              <span>
                Eval: <strong className="text-gray-800 dark:text-gray-200">
                  {formatEval(pos.evalCp, pos.isMate, pos.mateIn)}
                </strong>
              </span>
              {hideBestHints ? null : currentPly > 0 ? (() => {
                const prevPos = positions[currentPly - 1];
                const bestForTurn = prevPos?.bestMoveUci;
                if (!bestForTurn) return null;
                const bestSan = prevPos ? uciToSan(prevPos.fen, bestForTurn) : null;
                return (
                  <span>
                    Best (that turn): <strong className="text-green-600 dark:text-green-400 font-mono">
                      {bestSan ?? bestForTurn}
                    </strong>
                  </span>
                );
              })() : pos.bestMoveUci && currentPly < totalPlies ? (
                <span>
                  Best: <strong className="text-green-600 dark:text-green-400 font-mono">
                    {uciToSan(pos.fen, pos.bestMoveUci) ?? pos.bestMoveUci}
                  </strong>
                </span>
              ) : null}
              <span className="text-gray-400">
                ← → keys
              </span>
            </div>
          </div>
        </div>

        {/* Move list column — capped height on mobile so layout scrolls */}
        <div
          className={cn(
            'flex flex-col flex-1 min-w-0 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden',
            'max-h-[50vh] min-h-[200px] lg:max-h-none lg:min-h-0',
            size === 'large' ? 'lg:h-[560px]' : 'lg:h-[420px]',
          )}
        >
          {/* Header */}
          <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              Moves
            </span>
            <span className="text-xs text-gray-400">{totalPlies} plies</span>
          </div>

          {/* Scrollable move list */}
          <MoveList
            positions={positions}
            currentPly={currentPly}
            onSelectPly={goTo}
            moveListRef={moveListRef}
            onWhatIf={onWhatIf}
          />

          {/* Legend */}
          <div className="px-3 py-2 border-t border-gray-100 dark:border-gray-800 flex flex-wrap gap-x-3 gap-y-1">
            {(['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const).map((k) => {
              const cfg = CLASS_CONFIG[k]!;
              return (
                <span key={k} className="text-[10px] flex items-center gap-0.5 text-gray-500 dark:text-gray-400">
                  <span style={{ color: cfg.color }} className="font-bold">{cfg.label}</span>
                  {cfg.badge}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Best line — for the turn we're viewing (previous position's PV when after a move).
          Spoiler: hidden in hint-free mode and while a guess is in progress. */}
      {hideBestHints || (retrying && !retrySolved) ? null : currentPly > 0 ? (() => {
        const prevPos = positions[currentPly - 1];
        const pv = prevPos?.bestLinePv;
        return pv ? (
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg px-4 py-2">
            <span className="text-xs font-semibold text-green-700 dark:text-green-400 mr-2">
              Best line (that turn):
            </span>
            <span className="text-xs font-mono text-green-800 dark:text-green-300">
              {pv}
            </span>
          </div>
        ) : null;
      })() : pos.bestLinePv && currentPly < totalPlies ? (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg px-4 py-2">
          <span className="text-xs font-semibold text-green-700 dark:text-green-400 mr-2">
            Best line:
          </span>
          <span className="text-xs font-mono text-green-800 dark:text-green-300">
            {pos.bestLinePv}
          </span>
        </div>
      ) : null}
    </div>
  );
}
