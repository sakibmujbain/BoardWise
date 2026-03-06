'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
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

interface GameReviewBoardProps {
  positions: ReviewPosition[];
  playerColor: 'white' | 'black';
  openingName?: string | null;
  /** When true (e.g. full-screen mode), board and layout use larger dimensions */
  size?: 'normal' | 'large';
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
      {/* Eval label top (black side) */}
      <span className="text-[10px] font-bold text-white mb-0.5 min-h-[14px]">
        {!isWhiteUp ? label : ''}
      </span>
      {/* Bar */}
      <div className="flex-1 w-full rounded overflow-hidden flex flex-col" style={{ minHeight: 0 }}>
        <div
          className="w-full bg-gray-900 transition-all duration-300"
          style={{ height: `${blackPct}%` }}
        />
        <div
          className="w-full bg-gray-100 transition-all duration-300"
          style={{ height: `${whitePct}%` }}
        />
      </div>
      {/* Eval label bottom (white side) */}
      <span className="text-[10px] font-bold text-gray-900 dark:text-gray-100 mt-0.5 min-h-[14px]">
        {isWhiteUp ? label : ''}
      </span>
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

interface MoveListProps {
  positions: ReviewPosition[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  moveListRef: React.RefObject<HTMLDivElement | null>;
}

function MoveList({ positions, currentPly, onSelectPly, moveListRef }: MoveListProps) {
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
                  <button
                    onClick={() => onSelectPly(wi)}
                    className={`w-full text-left px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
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
                </td>
                {/* Black move */}
                <td className="px-1 py-1 w-[45%]">
                  {bi !== null ? (
                    <button
                      onClick={() => onSelectPly(bi)}
                      className={`w-full text-left px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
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

// ─── Main component ───────────────────────────────────────────────────────────

export function GameReviewBoard({ positions, playerColor, openingName, size = 'normal' }: GameReviewBoardProps) {
  const [currentPly, setCurrentPly] = useState(0);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>(playerColor);
  const moveListRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const boardWidth = size === 'large' ? 520 : 380;
  const blockHeight = size === 'large' ? 560 : 420;

  const pos = positions[currentPly] ?? positions[0];
  if (!pos) return null;

  const totalPlies = positions.length - 1;

  // Build arrows for the current position
  // Show "move I played" and "best move for that turn" (from previous position), not "next move for opponent"
  const arrows: Arrow[] = [];
  if (currentPly > 0) {
    const playedUci = pos.movePlayed;
    const prevPos = positions[currentPly - 1];
    const bestForThatTurn = prevPos?.bestMoveUci; // best move from the position before this move
    const isBest = playedUci && bestForThatTurn && playedUci === bestForThatTurn;

    // 1) Best move for that turn (green) — what you should have played
    if (bestForThatTurn && bestForThatTurn.length >= 4) {
      arrows.push({
        startSquare: bestForThatTurn.slice(0, 2),
        endSquare: bestForThatTurn.slice(2, 4),
        color: '#22c55e',
      });
    }
    // 2) Move that was actually played (red/orange/yellow/gray if not best)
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
  // At start position (ply 0) show best move from here (first move)
  if (currentPly === 0 && pos.bestMoveUci && pos.bestMoveUci.length >= 4) {
    arrows.push({
      startSquare: pos.bestMoveUci.slice(0, 2),
      endSquare: pos.bestMoveUci.slice(2, 4),
      color: '#22c55e',
    });
  }

  // Square highlight for last move
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (currentPly > 0 && pos.movePlayed && pos.movePlayed.length >= 4) {
    const from = pos.movePlayed.slice(0, 2);
    const to = pos.movePlayed.slice(2, 4);
    squareStyles[from] = { backgroundColor: 'rgba(99, 102, 241, 0.25)' };
    squareStyles[to]   = { backgroundColor: 'rgba(99, 102, 241, 0.45)' };
  }

  const classConf = pos.classification ? CLASS_CONFIG[pos.classification] : null;

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft')  setCurrentPly((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setCurrentPly((p) => Math.min(totalPlies, p + 1));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [totalPlies]);

  // Scroll active move into view
  useEffect(() => {
    if (activeMoveRef.current && moveListRef.current) {
      activeMoveRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentPly]);

  const goTo = useCallback((ply: number) => {
    setCurrentPly(Math.max(0, Math.min(totalPlies, ply)));
  }, [totalPlies]);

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
          {/* Vertical eval bar */}
          <div style={{ height: blockHeight }} className="hidden sm:block">
            <EvalBar evalCp={pos.evalCp} isMate={pos.isMate} mateIn={pos.mateIn} />
          </div>

          {/* Board — fluid width on small screens, fixed on larger */}
          <div className="flex flex-col gap-2 w-full max-w-[min(100vw-2rem,380px)] lg:max-w-[380px] shrink-0 mx-auto lg:mx-0" style={size === 'large' ? { maxWidth: 'min(100vw - 2rem, 520px)' } : undefined}>
            {/* Classification badge above board */}
            <div className="h-6 flex items-center justify-center">
              {classConf ? (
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
                  position: pos.fen,
                  boardOrientation,
                  arrows,
                  squareStyles,
                  allowDragging: false,
                  boardStyle: {
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                    width: '100%',
                    maxWidth: `${boardWidth}px`,
                  },
                  darkSquareStyle: { backgroundColor: '#4a7c59' },
                  lightSquareStyle: { backgroundColor: '#f0d9b5' },
                }}
              />
              {/* Flip button */}
              <button
                onClick={() => setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))}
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

            {/* Eval display */}
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 px-1">
              <span>
                Eval: <strong className="text-gray-800 dark:text-gray-200">
                  {formatEval(pos.evalCp, pos.isMate, pos.mateIn)}
                </strong>
              </span>
              {currentPly > 0 ? (() => {
                const prevPos = positions[currentPly - 1];
                const bestForTurn = prevPos?.bestMoveUci;
                return bestForTurn ? (
                  <span>
                    Best (that turn): <strong className="text-green-600 dark:text-green-400 font-mono">
                      {bestForTurn}
                    </strong>
                  </span>
                ) : null;
              })() : pos.bestMoveUci && currentPly < totalPlies ? (
                <span>
                  Best: <strong className="text-green-600 dark:text-green-400 font-mono">
                    {pos.bestMoveUci}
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

      {/* Best line — for the turn we're viewing (previous position's PV when after a move) */}
      {currentPly > 0 ? (() => {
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
