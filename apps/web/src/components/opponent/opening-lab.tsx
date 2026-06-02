'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Chess, type Square } from 'chess.js';
import { ChevronLeft, ChevronRight, Target, Shield, Eye } from 'lucide-react';

const Chessboard = dynamic(
  () => import('react-chessboard').then((m) => m.Chessboard),
  { ssr: false, loading: () => <div style={{ width: '100%', aspectRatio: '1', background: 'rgba(255,255,255,0.04)', borderRadius: 10 }} /> }
);

interface OpeningLine {
  name: string;
  reason: string;
  moves: string[];
  keyIdea?: string;
  criticalMoveRange?: string;
  variant: 'play' | 'avoid';
}

interface Props {
  openingsToPlay: Array<{ name: string; reason: string; moves: string[]; keyIdea?: string; criticalMoveRange?: string }>;
  openingsToAvoid: Array<{ name: string; reason: string; moves: string[] }>;
  opponentUsername: string;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function buildPositions(moves: string[]): string[] {
  const positions = [START_FEN];
  const chess = new Chess(START_FEN);
  for (const san of moves) {
    try {
      const result = chess.move(san);
      if (!result) break;
      positions.push(chess.fen());
    } catch { break; }
  }
  return positions;
}

export function OpeningLab({ openingsToPlay = [], openingsToAvoid = [], opponentUsername }: Props) {
  const allLines: OpeningLine[] = [
    ...(openingsToPlay ?? []).map((o) => ({
      name: o?.name ?? '',
      reason: o?.reason ?? '',
      moves: Array.isArray(o?.moves) ? o.moves : [],
      keyIdea: o?.keyIdea,
      criticalMoveRange: o?.criticalMoveRange,
      variant: 'play' as const,
    })),
    ...(openingsToAvoid ?? []).map((o) => ({
      name: o?.name ?? '',
      reason: o?.reason ?? '',
      moves: Array.isArray(o?.moves) ? o.moves : [],
      variant: 'avoid' as const,
    })),
  ];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [wrongMove, setWrongMove] = useState<'wrong' | 'invalid' | null>(null);
  const [expectedMoveHint, setExpectedMoveHint] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  const selected = allLines[selectedIdx];
  const hasLines = allLines.length > 0;

  const positions = useMemo(
    () => selected ? buildPositions(selected.moves ?? []) : [START_FEN],
    [selected]
  );

  // Reset step when changing opening
  useEffect(() => { setStep(0); setWrongMove(null); setExpectedMoveHint(null); setSelectedSquare(null); }, [selectedIdx]);

  const currentFen = positions[step] ?? START_FEN;
  const totalSteps = positions.length - 1;
  const isPlay = selected?.variant === 'play';
  const moves = selected?.moves ?? [];
  const nextMoveSan = step < moves.length ? moves[step]! : null;
  const isAtEnd = step >= totalSteps;
  const canDrill = moves.length > 0 && !isAtEnd;

  const tryMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (!canDrill || !nextMoveSan) return false;
      const chess = new Chess(currentFen);
      let attempted: { from: string; to: string; promotion?: string } | null = null;
      try {
        attempted = chess.move({ from, to, promotion: promotion ?? undefined }) ?? null;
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
      const chess2 = new Chess(currentFen);
      const expectedMove = chess2.move(nextMoveSan);
      if (!expectedMove) {
        setWrongMove(null);
        setExpectedMoveHint(null);
        return false;
      }
      const correct = attempted.from === expectedMove.from && attempted.to === expectedMove.to;
      if (correct) {
        setStep((s) => s + 1);
        setWrongMove(null);
        setExpectedMoveHint(null);
        setSelectedSquare(null);
        return true;
      }
      setWrongMove('wrong');
      setExpectedMoveHint(nextMoveSan);
      return false;
    },
    [canDrill, nextMoveSan, currentFen],
  );

  const handlePieceDrop = useCallback(
    (args: { piece: { pieceType: string }; sourceSquare: string; targetSquare: string | null }) => {
      if (!canDrill || !nextMoveSan) return false;
      const { piece, sourceSquare, targetSquare } = args;
      if (!sourceSquare || targetSquare == null) return false;
      const pieceType = (piece?.pieceType ?? '').toString();
      const needPromo = pieceType.toLowerCase().includes('p') && (targetSquare[1] === '8' || targetSquare[1] === '1');
      return tryMove(sourceSquare, targetSquare, needPromo ? 'q' : undefined);
    },
    [canDrill, nextMoveSan, tryMove],
  );

  const validTargets = useMemo(() => {
    if (!canDrill || !selectedSquare) return new Set<string>();
    try {
      const chess = new Chess(currentFen);
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      return new Set(moves.map((m) => m.to));
    } catch {
      return new Set<string>();
    }
  }, [canDrill, currentFen, selectedSquare]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (!canDrill || !selectedSquare) return styles;
    styles[selectedSquare] = { backgroundColor: 'rgba(255, 255, 255, 0.2)' };
    return styles;
  }, [canDrill, selectedSquare]);

  const squareRenderer = useCallback(
    ({ piece, square, children }: { piece: { pieceType: string } | null; square: string; children?: React.ReactNode }) => {
      if (!selectedSquare || !canDrill) return <>{children}</>;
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
    [canDrill, selectedSquare, validTargets],
  );

  const handleSquareClick = useCallback(
    (square: string) => {
      if (!canDrill) return;
      const chess = new Chess(currentFen);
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
    [canDrill, currentFen, selectedSquare, validTargets, tryMove],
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

  function skipToNext() {
    if (step < totalSteps) {
      setStep((s) => s + 1);
      setWrongMove(null);
      setExpectedMoveHint(null);
      setSelectedSquare(null);
    }
  }

  // Group moves for display: [[w,b],[w,b],...]
  const movePairs: Array<[string, string | null]> = [];
  for (let i = 0; i < moves.length; i += 2) {
    movePairs.push([moves[i]!, moves[i + 1] ?? null]);
  }

  // Arrow for next move
  const arrows: Array<{ startSquare: string; endSquare: string; color: string }> = [];
  if (step < moves.length) {
    const chess = new Chess(currentFen);
    try {
      const nextSan = moves[step]!;
      const nextMove = chess.move(nextSan);
      if (nextMove) {
        arrows.push({ startSquare: nextMove.from, endSquare: nextMove.to, color: '#22c55e88' });
      }
    } catch { /* ignore */ }
  }

  if (!hasLines) {
    return (
      <div style={{
        padding: 32, textAlign: 'center',
        background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.12)', borderRadius: 14,
      }}>
        <div style={{ fontSize: 14, color: '#86efac', opacity: 0.7 }}>
          No opening lines in this battle plan. Generate a new battle plan (with Stockfish run for best results) to get play/avoid lines with move sequences for the Opening Lab.
        </div>
      </div>
    );
  }

  const selectedHasMoves = (selected?.moves?.length ?? 0) > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Opening selector */}
      <div style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(34,197,94,0.12)',
        borderRadius: 14, padding: '14px 18px',
      }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 12 }}>
          Select a line to study
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {allLines.map((line, i) => (
            <button
              key={i}
              onClick={() => setSelectedIdx(i)}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '8px 14px', borderRadius: 99, fontSize: 12, fontWeight: 600,
                background: selectedIdx === i
                  ? (line.variant === 'play' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)')
                  : 'rgba(255,255,255,0.04)',
                border: `1px solid ${selectedIdx === i
                  ? (line.variant === 'play' ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)')
                  : 'rgba(255,255,255,0.08)'}`,
                color: selectedIdx === i
                  ? (line.variant === 'play' ? '#86efac' : '#fca5a5')
                  : '#86efac',
                cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
              }}
            >
              {line.variant === 'play'
                ? <Target size={12} style={{ color: '#22c55e' }} />
                : <Shield size={12} style={{ color: '#ef4444' }} />}
              {line.name}
            </button>
          ))}
        </div>
      </div>

      {selected && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!selectedHasMoves && (
            <div style={{
              padding: '10px 14px', borderRadius: 10,
              background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.2)',
              fontSize: 12, color: '#fbbf24',
            }}>
              This line has no move sequence. Click &quot;Regenerate&quot; in the Intel Brief to get a new battle plan with move sequences for step-through.
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-[min(360px,100%)_1fr] gap-4 md:gap-5 items-start">
          {/* Board */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ width: '100%', maxWidth: 360 }}>
            <Chessboard
              options={{
                position: currentFen,
                boardOrientation: orientation,
                arrows,
                squareStyles,
                squareRenderer: canDrill ? squareRenderer : undefined,
                allowDragging: canDrill,
                onPieceDrop: canDrill ? handlePieceDrop : undefined,
                onSquareClick: canDrill ? onSquareClick : undefined,
                onPieceClick: canDrill ? onPieceClick : undefined,
                boardStyle: {
                  borderRadius: 10,
                  boxShadow: `0 0 30px ${isPlay ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                  width: '100%',
                },
                darkSquareStyle: { backgroundColor: '#4a6741' },
                lightSquareStyle: { backgroundColor: '#c8e6b4' },
              }}
            />
            </div>

            {/* Wrong move message */}
            {wrongMove && (
              <div style={{
                padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
                color: '#fca5a5',
              }}>
                {wrongMove === 'invalid' ? 'Invalid move.' : `Wrong move.${expectedMoveHint ? ` Best move: ${expectedMoveHint}` : ''}`}
              </div>
            )}

            {/* Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setStep(0)} disabled={step === 0}
                style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.15)', color: '#86efac', cursor: step === 0 ? 'not-allowed' : 'pointer', opacity: step === 0 ? 0.3 : 1, fontFamily: 'inherit' }}>
                ⟨⟨
              </button>
              <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}
                style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.15)', color: '#86efac', cursor: step === 0 ? 'not-allowed' : 'pointer', opacity: step === 0 ? 0.3 : 1, fontFamily: 'inherit' }}>
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: 12, color: '#86efac', opacity: 0.5, flex: 1, textAlign: 'center' }}>
                {step === 0 ? 'Start' : `Move ${step} / ${totalSteps}`}
              </span>
              <button onClick={() => setStep((s) => Math.min(totalSteps, s + 1))} disabled={step >= totalSteps}
                style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.15)', color: '#86efac', cursor: step >= totalSteps ? 'not-allowed' : 'pointer', opacity: step >= totalSteps ? 0.3 : 1, fontFamily: 'inherit' }}>
                <ChevronRight size={14} />
              </button>
              <button onClick={() => setStep(totalSteps)} disabled={step >= totalSteps}
                style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.15)', color: '#86efac', cursor: step >= totalSteps ? 'not-allowed' : 'pointer', opacity: step >= totalSteps ? 0.3 : 1, fontFamily: 'inherit' }}>
                ⟩⟩
              </button>
              <button onClick={() => setOrientation((o) => o === 'white' ? 'black' : 'white')}
                style={{ padding: '6px 10px', borderRadius: 8, fontSize: 11, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.12)', color: '#86efac', cursor: 'pointer', fontFamily: 'inherit' }}>
                ⇅
              </button>
              {canDrill && (
                <button onClick={skipToNext}
                  style={{ padding: '6px 10px', borderRadius: 8, fontSize: 11, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.12)', color: '#86efac', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Eye size={12} /> Show next
                </button>
              )}
            </div>
          </div>

          {/* Line info + move list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Opening card */}
            <div style={{
              padding: '16px 18px', borderRadius: 12,
              background: isPlay ? 'rgba(34,197,94,0.07)' : 'rgba(239,68,68,0.07)',
              border: `1px solid ${isPlay ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                {isPlay ? <Target size={15} style={{ color: '#22c55e' }} /> : <Shield size={15} style={{ color: '#ef4444' }} />}
                <div style={{ fontSize: 15, fontWeight: 700, color: '#f0fdf4' }}>{selected.name}</div>
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
                  background: isPlay ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                  color: isPlay ? '#22c55e' : '#ef4444',
                  border: `1px solid ${isPlay ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
                }}>
                  {isPlay ? 'PLAY THIS' : 'AVOID'}
                </span>
              </div>
              <p style={{ fontSize: 13, color: '#86efac', opacity: 0.8, lineHeight: 1.6, margin: 0 }}>
                {selected.reason}
              </p>
              {selected.keyIdea && (
                <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#86efac', opacity: 0.5 }}>KEY IDEA  </span>
                  <span style={{ fontSize: 12, color: '#f0fdf4' }}>{selected.keyIdea}</span>
                </div>
              )}
              {selected.criticalMoveRange && (
                <div style={{ marginTop: 8, fontSize: 12, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 5 }}>
                  ⚡ <span>Critical zone: <strong>{selected.criticalMoveRange}</strong></span>
                </div>
              )}
            </div>

            {/* Move list */}
            {moves.length > 0 && (
              <div style={{
                padding: '14px 16px', borderRadius: 12,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(34,197,94,0.1)',
              }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>
                  Move sequence
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                  {movePairs.map(([white, black], i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      <span style={{ fontSize: 11, color: '#86efac', opacity: 0.35, marginRight: 1 }}>{i + 1}.</span>
                      {/* White move */}
                      <button
                        onClick={() => setStep(i * 2 + 1)}
                        style={{
                          padding: '4px 8px', borderRadius: 6, fontSize: 12, fontFamily: 'monospace', fontWeight: 600,
                          background: step === i * 2 + 1 ? (isPlay ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)') : 'rgba(255,255,255,0.05)',
                          border: step === i * 2 + 1 ? `1px solid ${isPlay ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)'}` : '1px solid transparent',
                          color: step === i * 2 + 1 ? '#f0fdf4' : '#86efac',
                          cursor: 'pointer',
                        }}
                      >
                        {white}
                      </button>
                      {/* Black move */}
                      {black && (
                        <button
                          onClick={() => setStep(i * 2 + 2)}
                          style={{
                            padding: '4px 8px', borderRadius: 6, fontSize: 12, fontFamily: 'monospace', fontWeight: 600,
                            background: step === i * 2 + 2 ? (isPlay ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)') : 'rgba(255,255,255,0.05)',
                            border: step === i * 2 + 2 ? `1px solid ${isPlay ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)'}` : '1px solid transparent',
                            color: step === i * 2 + 2 ? '#f0fdf4' : '#86efac',
                            cursor: 'pointer',
                          }}
                        >
                          {black}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Context hint */}
            {canDrill && (
              <div style={{
                padding: '10px 14px', borderRadius: 10, fontSize: 12,
                background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.1)',
                color: '#86efac', opacity: 0.8,
              }}>
                Play the next move on the board. Green arrow shows the recommended move.
              </div>
            )}
            {step > 0 && step < moves.length && !canDrill && (
              <div style={{
                padding: '10px 14px', borderRadius: 10, fontSize: 12,
                background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.1)',
                color: '#86efac', opacity: 0.8,
              }}>
                ↑ Green arrow shows the next recommended move
              </div>
            )}
            {step === 0 && moves.length > 0 && (
              <div style={{ padding: '10px 14px', borderRadius: 10, fontSize: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.08)', color: '#86efac', opacity: 0.6 }}>
                Play the first move on the board, or use arrows to step through the line
              </div>
            )}
          </div>
        </div>
          </div>
      )}
    </div>
  );
}
