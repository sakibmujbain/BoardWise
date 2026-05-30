'use client';

import { useState, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Chess, type Square } from 'chess.js';
import { ChevronRight, ChevronLeft, Eye, Zap } from 'lucide-react';

const Chessboard = dynamic(
  () => import('react-chessboard').then((m) => m.Chessboard),
  { ssr: false, loading: () => <div style={{ width: '100%', aspectRatio: '1', background: 'rgba(255,255,255,0.04)', borderRadius: 10 }} /> }
);

export interface BlunderPosition {
  fen: string;
  playedMoveUci: string;
  bestMoveUci: string;
  swingCp: number;
  moveNumber: number;
  /** When set (opponent drill): position after their blunder — your turn to punish */
  fenAfterBlunder?: string;
  /** When set: the best move you can play to punish the blunder */
  bestReplyUci?: string;
}

interface Props {
  positions: BlunderPosition[];
  /** e.g. opponent username for War Room, or "Your games" for Tilt Coach */
  sourceLabel: string;
}

function uciToSquares(uci: string): [string, string] | null {
  if (!uci || uci.length < 4) return null;
  return [uci.slice(0, 2), uci.slice(2, 4)];
}

function uciToSan(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return move?.san ?? null;
  } catch { return null; }
}

function evalToDescription(swing: number): string {
  if (swing >= 500) return 'Losing blunder';
  if (swing >= 300) return 'Critical blunder';
  if (swing >= 150) return 'Serious mistake';
  return 'Significant error';
}

/** Normalize UCI for comparison: lowercase, promotion default q if pawn to last rank */
function normalizeUci(uci: string): string {
  const s = uci.toLowerCase().trim();
  if (s.length === 5) return s;
  if (s.length === 4) return s;
  return s;
}

export function WeaknessDrill({ positions, sourceLabel }: Props) {
  const [drillIndex, setDrillIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [wrongMove, setWrongMove] = useState<'wrong' | 'invalid' | null>(null);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [score, setScore] = useState({ found: 0, total: 0 });
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  const pos = positions[drillIndex];
  const punishMode = Boolean(pos?.fenAfterBlunder && pos?.bestReplyUci);
  const displayFen = punishMode && pos?.fenAfterBlunder ? pos.fenAfterBlunder : pos?.fen ?? '';
  const expectedUci = punishMode && pos?.bestReplyUci ? pos.bestReplyUci : pos?.bestMoveUci ?? '';

  const tryMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (revealed || !pos || !displayFen) return false;
      const chess = new Chess(displayFen);
      let attempted: { from: string; to: string; promotion?: string } | null = null;
      try {
        attempted = chess.move({ from, to, promotion: promotion ?? undefined }) ?? null;
      } catch {
        setWrongMove('invalid');
        return false;
      }
      if (!attempted) {
        setWrongMove('invalid');
        return false;
      }
      const playedUci = attempted.from + attempted.to + (attempted.promotion ?? '');
      const expected = normalizeUci(expectedUci);
      const playedNorm = normalizeUci(playedUci);
      const correct = playedNorm === expected || (playedNorm.length === 4 && expected.length === 5 && expected[4] === 'q' && playedNorm === expected.slice(0, 4));
      if (correct) {
        setWrongMove(null);
        setRevealed(true);
        setScore((s) => ({ found: s.found + 1, total: s.total + 1 }));
        return true;
      }
      setWrongMove('wrong');
      return false;
    },
    [revealed, pos, displayFen, expectedUci],
  );

  const handlePieceDrop = useCallback(
    (args: { piece: { pieceType: string }; sourceSquare: string; targetSquare: string | null }) => {
      if (revealed || !pos) return false;
      const { piece, sourceSquare, targetSquare } = args;
      if (!sourceSquare || targetSquare == null) return false;
      const pieceType = (piece?.pieceType ?? '').toString();
      const needPromo = pieceType.toLowerCase().includes('p') && (targetSquare[1] === '8' || targetSquare[1] === '1');
      const ok = tryMove(sourceSquare, targetSquare, needPromo ? 'q' : undefined);
      return false;
    },
    [revealed, pos, tryMove],
  );

  const validTargets = useMemo(() => {
    if (!pos || revealed || !selectedSquare || !displayFen) return new Set<string>();
    try {
      const chess = new Chess(displayFen);
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      return new Set(moves.map((m) => m.to));
    } catch {
      return new Set<string>();
    }
  }, [pos, revealed, selectedSquare, displayFen]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (!pos || revealed || !selectedSquare) return styles;
    styles[selectedSquare] = { backgroundColor: 'rgba(255, 255, 255, 0.2)' };
    return styles;
  }, [pos, revealed, selectedSquare]);

  const squareRenderer = useCallback(
    ({ piece, square, children }: { piece: { pieceType: string } | null; square: string; children?: React.ReactNode }) => {
      if (!selectedSquare || revealed) return <>{children}</>;
      const isSelected = square === selectedSquare;
      const isValidTarget = validTargets.has(square);
      const isCapture = isValidTarget && piece !== null;
      const isEmptyValid = isValidTarget && piece === null;
      return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          {children}
          {isSelected && (
            <div
              style={{
                position: 'absolute',
                inset: '12%',
                borderRadius: '50%',
                border: '3px solid rgba(255, 255, 255, 0.95)',
                pointerEvents: 'none',
              }}
            />
          )}
          {isCapture && !isSelected && (
            <div
              style={{
                position: 'absolute',
                inset: '12%',
                borderRadius: '50%',
                border: '3px solid rgba(255, 255, 255, 0.95)',
                pointerEvents: 'none',
              }}
            />
          )}
          {isEmptyValid && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  width: '32%',
                  height: '32%',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(40, 40, 40, 0.85)',
                  boxShadow: '0 0 0 1px rgba(255,255,255,0.3)',
                }}
              />
            </div>
          )}
        </div>
      );
    },
    [selectedSquare, revealed, validTargets],
  );

  const handleSquareClick = useCallback(
    (square: string) => {
      if (revealed || !pos || !displayFen) return;
      const chess = new Chess(displayFen);
      const piece = chess.get(square as Square);
      if (!selectedSquare) {
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
        }
        return;
      }
      if (square === selectedSquare) {
        setSelectedSquare(null);
        return;
      }
      if (validTargets.has(square)) {
        const needPromo = chess.get(selectedSquare as Square)?.type === 'p' && (square[1] === '8' || square[1] === '1');
        tryMove(selectedSquare, square, needPromo ? 'q' : undefined);
        setSelectedSquare(null);
      } else {
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
        } else {
          setSelectedSquare(null);
        }
      }
    },
    [pos, revealed, selectedSquare, validTargets, tryMove, displayFen],
  );

  const onSquareClick = useCallback(
    (args: { piece: { pieceType: string } | null; square: string }) => handleSquareClick(args.square),
    [handleSquareClick],
  );

  const onPieceClick = useCallback(
    (args: { piece: { pieceType: string }; square: string | null }) => {
      if (args.square) handleSquareClick(args.square);
    },
    [handleSquareClick],
  );

  if (positions.length === 0) {
    return (
      <div style={{
        textAlign: 'center', padding: '48px 24px',
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(34,197,94,0.12)',
        borderRadius: 16,
      }}>
        <div style={{ fontSize: 36, marginBottom: 16 }}>⚙️</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#f0fdf4', marginBottom: 8 }}>
          No drill positions yet
        </div>
        <p style={{ fontSize: 13, color: '#86efac', opacity: 0.5 }}>
          Run Stockfish analysis on {sourceLabel} to unlock drills. Opponent prep: practice punishing their blunders; your games: practice the move you should have played.
        </p>
      </div>
    );
  }

  if (!pos) return null;

  const bestSan = uciToSan(displayFen, expectedUci);
  const playedSan = punishMode ? uciToSan(pos.fen, pos.playedMoveUci) : uciToSan(pos.fen, pos.playedMoveUci);

  // Determine orientation: whose turn is it?
  const fenTurn = displayFen.split(' ')[1];
  const currentOrientation = fenTurn === 'b' ? 'black' : orientation;

  const arrows: Array<{ startSquare: string; endSquare: string; color: string }> = [];
  if (revealed) {
    const best = uciToSquares(expectedUci);
    if (best) arrows.push({ startSquare: best[0], endSquare: best[1], color: '#22c55e' });
    if (!punishMode && pos.playedMoveUci !== pos.bestMoveUci) {
      const played = uciToSquares(pos.playedMoveUci);
      if (played) arrows.push({ startSquare: played[0], endSquare: played[1], color: '#ef4444' });
    }
  }

  function next() {
    if (drillIndex < positions.length - 1) {
      setDrillIndex((i) => i + 1);
      setRevealed(false);
      setWrongMove(null);
      setSelectedSquare(null);
    }
  }

  function prev() {
    if (drillIndex > 0) {
      setDrillIndex((i) => i - 1);
      setRevealed(false);
      setWrongMove(null);
      setSelectedSquare(null);
    }
  }

  function showAnswer() {
    setRevealed(true);
    setWrongMove(null);
    setSelectedSquare(null);
    setScore((s) => ({ ...s, total: s.total + 1 }));
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 18px', borderRadius: 14,
        background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.18)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Zap size={16} style={{ color: '#fbbf24' }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4' }}>
              Weakness Drill
            </div>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6 }}>
              {positions.length} positions from {sourceLabel}
              {punishMode ? ' — they blundered; find your best reply' : ' — play the best move on the board'}
            </div>
          </div>
        </div>
        {score.total > 0 && (
          <div style={{
            padding: '6px 14px', borderRadius: 99,
            background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)',
            fontSize: 13, fontWeight: 700, color: '#22c55e',
          }}>
            {score.found}/{score.total}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[min(320px,100%)_1fr] gap-4 md:gap-5 items-start">
        {/* Board */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ width: '100%', maxWidth: 320 }}>
          <Chessboard
            options={{
              position: displayFen,
              boardOrientation: currentOrientation,
              arrows,
              squareStyles,
              squareRenderer: !revealed ? squareRenderer : undefined,
              allowDragging: !revealed,
              onPieceDrop: !revealed ? handlePieceDrop : undefined,
              onSquareClick: !revealed ? onSquareClick : undefined,
              onPieceClick: !revealed ? onPieceClick : undefined,
              boardStyle: {
                borderRadius: 10,
                boxShadow: revealed
                  ? '0 0 24px rgba(34,197,94,0.2)'
                  : '0 0 24px rgba(239,68,68,0.15)',
                width: '100%',
              },
              darkSquareStyle: { backgroundColor: '#4a6741' },
              lightSquareStyle: { backgroundColor: '#c8e6b4' },
            }}
          />
          </div>

          {/* Nav + flip */}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button onClick={prev} disabled={drillIndex === 0}
              style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.12)', color: '#86efac', cursor: drillIndex === 0 ? 'not-allowed' : 'pointer', opacity: drillIndex === 0 ? 0.3 : 1, fontFamily: 'inherit' }}>
              <ChevronLeft size={14} />
            </button>
            <span style={{ flex: 1, textAlign: 'center', fontSize: 12, color: '#86efac', opacity: 0.5 }}>
              {drillIndex + 1} / {positions.length}
            </span>
            <button onClick={next} disabled={drillIndex >= positions.length - 1}
              style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.12)', color: '#86efac', cursor: drillIndex >= positions.length - 1 ? 'not-allowed' : 'pointer', opacity: drillIndex >= positions.length - 1 ? 0.3 : 1, fontFamily: 'inherit' }}>
              <ChevronRight size={14} />
            </button>
            <button onClick={() => setOrientation((o) => o === 'white' ? 'black' : 'white')}
              style={{ padding: '6px 10px', borderRadius: 8, fontSize: 11, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.12)', color: '#86efac', cursor: 'pointer', fontFamily: 'inherit' }}>
              ⇅
            </button>
          </div>
        </div>

        {/* Right panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Context */}
          <div style={{
            padding: '14px 16px', borderRadius: 12,
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.1)',
          }}>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.5, marginBottom: 6 }}>
              Move {pos.moveNumber} · {evalToDescription(pos.swingCp)}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4', marginBottom: 8 }}>
              {punishMode ? 'They just blundered. Your move — punish it.' : 'What would you play here?'}
            </div>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.65, lineHeight: 1.6 }}>
              {punishMode ? (
                <>They played a <strong style={{ color: '#ef4444' }}>{pos.swingCp}cp</strong> blunder. Find the best move to take advantage.</>
              ) : (
                <>A <strong style={{ color: '#ef4444' }}>{pos.swingCp}cp</strong> blunder was played here. Play the best move on the board.</>
              )}
            </div>
          </div>

          {/* Wrong move message + Show answer */}
          {!revealed ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {wrongMove && (
                <div style={{
                  padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 600,
                  background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
                  color: '#fca5a5',
                }}>
                  {wrongMove === 'invalid' ? 'Invalid move.' : 'Wrong move — try again or show answer.'}
                </div>
              )}
              <button
                onClick={showAnswer}
                style={{
                  padding: '11px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600,
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                  color: '#86efac', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                <Eye size={15} /> Show answer
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Best move */}
              <div style={{
                padding: '12px 14px', borderRadius: 10,
                background: 'rgba(34,197,94,0.09)', border: '1px solid rgba(34,197,94,0.25)',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#22c55e', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
                  {punishMode ? 'Your refutation' : 'Best move'}
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'monospace', color: '#f0fdf4' }}>
                  {bestSan ?? expectedUci}
                </div>
                <div style={{ fontSize: 11, color: '#86efac', opacity: 0.6, marginTop: 2 }}>
                  {punishMode ? 'This is how you punish that blunder.' : `Would have saved ${pos.swingCp}cp`}
                </div>
              </div>

              {/* What they played (opponent blunder) */}
              {(punishMode || pos.playedMoveUci !== pos.bestMoveUci) && (
                <div style={{
                  padding: '12px 14px', borderRadius: 10,
                  background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)',
                }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
                    {punishMode ? 'Their blunder' : 'Played in game'}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'monospace', color: '#fca5a5' }}>
                    {playedSan ?? pos.playedMoveUci}
                  </div>
                  <div style={{ fontSize: 11, color: '#86efac', opacity: 0.6, marginTop: 2 }}>
                    Lost {pos.swingCp}cp — their blind spot
                  </div>
                </div>
              )}

              {/* Next button */}
              {drillIndex < positions.length - 1 && (
                <button
                  onClick={next}
                  style={{
                    padding: '10px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600,
                    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.2)',
                    color: '#86efac', cursor: 'pointer', fontFamily: 'inherit',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  }}
                >
                  Next position <ChevronRight size={15} />
                </button>
              )}
            </div>
          )}

          {drillIndex === positions.length - 1 && revealed && score.total > 0 && (
            <div style={{
              padding: '14px 16px', borderRadius: 12,
              background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: 22, marginBottom: 6 }}>🎯</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4' }}>
                Drill complete! {score.found}/{score.total} spotted
              </div>
              <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6, marginTop: 4 }}>
                {score.found === score.total ? 'Perfect! You know their weaknesses cold.' : 'Review the positions you missed before the game.'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
