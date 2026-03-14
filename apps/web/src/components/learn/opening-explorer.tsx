'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { cn } from '@/lib/utils';
import type { OpeningLine } from '@/lib/opening-lines';

type Arrow = { startSquare: string; endSquare: string; color: string };

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function buildPositionsFromMoves(moves: string[]): string[] {
  const positions: string[] = [START_FEN];
  const chess = new Chess(START_FEN);
  for (const san of moves) {
    try {
      const result = chess.move(san);
      if (!result) break;
      positions.push(chess.fen());
    } catch {
      break;
    }
  }
  return positions;
}

interface OpeningExplorerProps {
  opening: OpeningLine;
  /** When true, user can drag pieces to play the next move; wrong moves are rejected */
  practiceMode?: boolean;
  /** When opening has multiple variations, the name of the currently selected line */
  variationName?: string;
  className?: string;
}

export function OpeningExplorer({ opening, practiceMode = false, variationName, className }: OpeningExplorerProps) {
  const [step, setStep] = useState(0);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [wrongMove, setWrongMove] = useState<string | null>(null);
  const [expectedMoveHint, setExpectedMoveHint] = useState<string | null>(null);

  // Clear hint when navigating; auto-dismiss after 4s
  useEffect(() => {
    if (!wrongMove) return;
    const t = setTimeout(() => {
      setWrongMove(null);
      setExpectedMoveHint(null);
    }, 4000);
    return () => clearTimeout(t);
  }, [wrongMove]);

  const positions = useMemo(() => buildPositionsFromMoves(opening.moves), [opening.moves]);
  const currentFen = positions[step] ?? positions[0]!;
  const totalSteps = positions.length - 1;
  const isAtEnd = step >= totalSteps;
  const nextMoveSan = step < opening.moves.length ? opening.moves[step]! : null;

  // Group moves for display: [ [w1,b1], [w2,b2], ... ]
  const movePairs = useMemo(() => {
    const pairs: Array<[string | null, string | null]> = [];
    for (let i = 0; i < opening.moves.length; i += 2) {
      pairs.push([opening.moves[i] ?? null, opening.moves[i + 1] ?? null]);
    }
    return pairs;
  }, [opening.moves]);

  const moveIndexToStep = (moveIndex: number) => moveIndex + 1; // step 1 = after 1st move

  // Highlight last played move
  const squareStyles: Record<string, React.CSSProperties> = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (step === 0) return styles;
    const san = opening.moves[step - 1];
    if (!san) return styles;
    try {
      const chess = new Chess(positions[step - 1]);
      const result = chess.move(san);
      if (result?.from && result?.to) {
        styles[result.from] = { backgroundColor: 'rgba(34, 197, 94, 0.35)' };
        styles[result.to] = { backgroundColor: 'rgba(34, 197, 94, 0.55)' };
      }
    } catch {
      // ignore
    }
    return styles;
  }, [step, opening.moves, positions]);

  // Arrows: (1) next move to play — main line, (2) response — move after that
  const arrows: Arrow[] = useMemo(() => {
    const result: Arrow[] = [];
    if (step >= opening.moves.length) return result;
    const nextSan = opening.moves[step];
    if (!nextSan) return result;
    try {
      const chess = new Chess(currentFen);
      const nextMove = chess.move(nextSan);
      if (nextMove?.from && nextMove?.to) {
        result.push({ startSquare: nextMove.from, endSquare: nextMove.to, color: '#22c55e' }); // green = what to play
      }
      // Show the response (move after next) if there is one
      const responseSan = opening.moves[step + 1];
      if (responseSan) {
        const responseMove = chess.move(responseSan);
        if (responseMove?.from && responseMove?.to) {
          result.push({ startSquare: responseMove.from, endSquare: responseMove.to, color: '#f97316' }); // orange = opponent's reply
        }
      }
    } catch {
      // ignore
    }
    return result;
  }, [currentFen, step, opening.moves]);

  const goToStep = useCallback(
    (s: number) => {
      setStep(Math.max(0, Math.min(totalSteps, s)));
      setWrongMove(null);
      setExpectedMoveHint(null);
    },
    [totalSteps],
  );

  const handlePieceDrop = useCallback(
    (args: { piece: { pieceType: string }; sourceSquare: string; targetSquare: string | null }) => {
      if (!practiceMode || isAtEnd) return false;
      const { piece, sourceSquare, targetSquare } = args;
      if (!sourceSquare || targetSquare == null) return false;
      const pieceType = piece?.pieceType ?? '';
      const needPromo = String(pieceType).toLowerCase().includes('p') && (targetSquare[1] === '8' || targetSquare[1] === '1');
      const chess = new Chess(currentFen);
      let attempted: { from: string; to: string; promotion?: string } | null = null;
      try {
        attempted = chess.move({
          from: sourceSquare,
          to: targetSquare,
          promotion: needPromo ? 'q' : undefined,
        }) ?? null;
      } catch {
        setWrongMove('invalid');
        setExpectedMoveHint(null);
        return false;
      }
      if (!attempted) {
        setWrongMove('invalid');
        setExpectedMoveHint(null);
        return false;
      }
      const expectedSan = nextMoveSan;
      if (!expectedSan) return false;
      const chess2 = new Chess(currentFen);
      const expectedMove = chess2.move(expectedSan);
      if (!expectedMove) return false;
      const correct = attempted.from === expectedMove.from && attempted.to === expectedMove.to;
      if (correct) {
        setStep((s) => s + 1);
        setWrongMove(null);
        setExpectedMoveHint(null);
        return true;
      }
      setWrongMove('wrong');
      setExpectedMoveHint(expectedSan);
      return false;
    },
    [practiceMode, isAtEnd, currentFen, nextMoveSan],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goToStep(step - 1);
      if (e.key === 'ArrowRight') goToStep(step + 1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [goToStep, step]);

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{opening.name}</p>
          <p className="text-xs text-muted-foreground">
            {opening.eco} · {opening.family}
            {variationName && <span> · {variationName}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            className="text-xs px-2 py-1.5 rounded border border-border bg-card hover:bg-secondary text-muted-foreground"
          >
            ⇅ Flip board
          </button>
          {practiceMode && !isAtEnd && (
            <span className="text-xs text-muted-foreground">Drag to play next move</span>
          )}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div className="relative z-0 shrink-0 isolate">
          <Chessboard
            options={{
              position: currentFen,
              boardOrientation,
              squareStyles,
              arrows,
              allowDragging: practiceMode && !isAtEnd,
              onPieceDrop: practiceMode ? handlePieceDrop : undefined,
              boardStyle: {
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                width: 'min(100%, 400px)',
              },
              darkSquareStyle: { backgroundColor: '#4a7c59' },
              lightSquareStyle: { backgroundColor: '#f0d9b5' },
            }}
          />
          {/* Move navigation — directly under board; hint inline when wrong move */}
          <div className="flex items-center gap-2 mt-3 p-2 rounded-lg bg-muted/60 border border-border flex-wrap">
            <button
              type="button"
              onClick={() => goToStep(0)}
              disabled={step === 0}
              className="px-2 py-1.5 text-sm font-medium rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Start"
            >
              Start
            </button>
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              disabled={step === 0}
              className="px-3 py-1.5 text-sm font-medium rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Previous (←)"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={() => goToStep(step + 1)}
              disabled={isAtEnd}
              className="px-3 py-1.5 text-sm font-medium rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Forward (→)"
            >
              Forward →
            </button>
            <button
              type="button"
              onClick={() => goToStep(totalSteps)}
              disabled={isAtEnd}
              className="px-2 py-1.5 text-sm font-medium rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="End"
            >
              End
            </button>
            
            <div className="ml-auto flex items-center gap-2">
              {wrongMove && expectedMoveHint && (
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 text-primary text-xs font-medium">
                  <span className="text-muted-foreground font-normal">Main line:</span>
                  <span className="font-mono font-semibold">{expectedMoveHint}</span>
                  <button
                    type="button"
                    onClick={() => { setWrongMove(null); setExpectedMoveHint(null); }}
                    className="ml-0.5 p-0.5 rounded hover:bg-primary/20 text-primary"
                    aria-label="Dismiss hint"
                  >
                    ×
                  </button>
                </span>
              )}
              {wrongMove && !expectedMoveHint && (
                <span className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-xs">
                  Invalid move
                  <button
                    type="button"
                    onClick={() => setWrongMove(null)}
                    className="p-0.5 rounded hover:bg-muted-foreground/20"
                    aria-label="Dismiss"
                  >
                    ×
                  </button>
                </span>
              )}
              <span className="text-sm font-medium text-foreground ml-2">
                {step === 0 ? 'Start' : `Move ${step} / ${opening.moves.length}`}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1.5 text-center">Keyboard: ← → to step</p>
          {/* Arrow legend */}
          {!isAtEnd && (
            <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-4 h-0.5 rounded-full bg-green-500" style={{ boxShadow: '0 0 6px #22c55e' }} />
                Next move (main line)
              </span>
              {step + 1 < opening.moves.length && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-4 h-0.5 rounded-full bg-orange-500" style={{ boxShadow: '0 0 6px #f97316' }} />
                  Response
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full lg:max-w-sm space-y-3">
          <p className="text-xs text-muted-foreground">Click a move below to jump to that position.</p>

          <div className="border border-border rounded-lg overflow-hidden bg-card">
            <div className="px-2 py-1.5 border-b border-border text-xs font-medium text-muted-foreground">
              Main line
            </div>
            <div className="max-h-48 overflow-y-auto p-2 font-mono text-sm">
              <table className="w-full border-collapse">
                <tbody>
                  {movePairs.map(([w, b], i) => {
                    const whiteStep = moveIndexToStep(i * 2);
                    const blackStep = i * 2 + 1 < opening.moves.length ? moveIndexToStep(i * 2 + 1) : null;
                    const whiteActive = step === whiteStep;
                    const blackActive = blackStep !== null && step === blackStep;
                    return (
                      <tr key={i} className="border-b border-border/50 last:border-0">
                        <td className="w-8 py-0.5 text-muted-foreground text-xs pr-1">{i + 1}.</td>
                        <td className="py-0.5 w-[45%]">
                          {w && (
                            <button
                              type="button"
                              onClick={() => goToStep(whiteStep)}
                              className={cn(
                                'text-left w-full px-1.5 py-0.5 rounded',
                                whiteActive
                                  ? 'bg-primary text-primary-foreground'
                                  : 'hover:bg-secondary text-foreground',
                              )}
                            >
                              {w}
                            </button>
                          )}
                        </td>
                        <td className="py-0.5 w-[45%]">
                          {b && (
                            <button
                              type="button"
                              onClick={() => goToStep(blackStep!)}
                              className={cn(
                                'text-left w-full px-1.5 py-0.5 rounded',
                                blackActive
                                  ? 'bg-primary text-primary-foreground'
                                  : 'hover:bg-secondary text-foreground',
                              )}
                            >
                              {b}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {practiceMode && (
            <p className="text-xs text-muted-foreground">
              {isAtEnd ? "You've reached the end of the main line." : 'Drag a piece to play the next move.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
