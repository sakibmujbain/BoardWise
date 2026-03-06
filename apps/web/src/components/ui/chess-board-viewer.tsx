'use client';

import { useEffect, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
type Arrow = { startSquare: string; endSquare: string; color: string };

interface ChessBoardViewerProps {
  fen: string;
  playedMoveUci: string;
  bestMoveUci: string;
  bestLinePv?: string | null;
}

function uciToSquares(uci: string): [string, string] | null {
  if (!uci || uci.length < 4) return null;
  return [uci.slice(0, 2), uci.slice(2, 4)];
}

export function ChessBoardViewer({
  fen,
  playedMoveUci,
  bestMoveUci,
  bestLinePv,
}: ChessBoardViewerProps) {
  const [pvIndex, setPvIndex] = useState<number>(-1);
  const [pvPositions, setPvPositions] = useState<string[]>([]);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');

  useEffect(() => {
    try {
      const turn = fen.split(' ')[1];
      setBoardOrientation(turn === 'b' ? 'black' : 'white');
    } catch {
      setBoardOrientation('white');
    }
  }, [fen]);

  useEffect(() => {
    setPvIndex(-1);
    if (!bestLinePv) { setPvPositions([]); return; }

    const moves = bestLinePv.trim().split(/\s+/).filter(Boolean);
    if (!moves.length) { setPvPositions([]); return; }

    try {
      const game = new Chess(fen);
      const positions: string[] = [];
      for (const uci of moves) {
        const from = uci.slice(0, 2);
        const to = uci.slice(2, 4);
        const promotion = uci.length === 5 ? uci[4] : undefined;
        const result = game.move({ from, to, promotion });
        if (!result) break;
        positions.push(game.fen());
      }
      setPvPositions(positions);
    } catch {
      setPvPositions([]);
    }
  }, [fen, bestLinePv]);

  const currentFen = pvIndex === -1 ? fen : pvPositions[pvIndex] ?? fen;
  const pvMoves = bestLinePv?.trim().split(/\s+/).filter(Boolean) ?? [];

  // Build arrows for base position (v5 API: { startSquare, endSquare, color })
  const arrows: Arrow[] = [];
  if (pvIndex === -1) {
    const bestSquares = uciToSquares(bestMoveUci);
    const playedSquares = uciToSquares(playedMoveUci);
    const isSameMove = playedMoveUci === bestMoveUci;

    if (bestSquares) {
      arrows.push({ startSquare: bestSquares[0], endSquare: bestSquares[1], color: '#22c55e' });
    }
    if (playedSquares && !isSameMove) {
      arrows.push({ startSquare: playedSquares[0], endSquare: playedSquares[1], color: '#ef4444' });
    }
  }

  // Highlight squares for current PV step
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (pvIndex >= 0 && pvIndex < pvMoves.length) {
    const move = pvMoves[pvIndex] ?? '';
    const squares = uciToSquares(move);
    if (squares) {
      squareStyles[squares[0]] = { backgroundColor: 'rgba(99, 102, 241, 0.35)' };
      squareStyles[squares[1]] = { backgroundColor: 'rgba(99, 102, 241, 0.55)' };
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative inline-block">
        <Chessboard
          options={{
            position: currentFen,
            boardOrientation,
            arrows,
            squareStyles,
            allowDragging: false,
            boardStyle: {
              borderRadius: '8px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
              width: '320px',
            },
            darkSquareStyle: { backgroundColor: '#4f6f8f' },
            lightSquareStyle: { backgroundColor: '#d4e4f4' },
          }}
        />
        <button
          onClick={() => setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))}
          className="absolute bottom-2 right-2 bg-white/80 dark:bg-gray-800/80 text-xs px-2 py-1 rounded shadow hover:bg-white dark:hover:bg-gray-700 transition-colors"
          title="Flip board"
        >
          ⇅ Flip
        </button>
      </div>

      {pvIndex === -1 && (
        <div className="flex gap-4 text-xs text-gray-600 dark:text-gray-400">
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-1.5 bg-green-500 rounded" /> Best move
          </span>
          {playedMoveUci !== bestMoveUci && (
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 h-1.5 bg-red-500 rounded" /> Your move
            </span>
          )}
        </div>
      )}

      {pvMoves.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            Best line ({pvMoves.length} moves)
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setPvIndex(-1)}
              className={`text-xs px-2 py-1 rounded font-mono transition-colors ${
                pvIndex === -1
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200'
              }`}
            >
              Start
            </button>
            {pvMoves.map((move, i) => (
              <button
                key={i}
                onClick={() => setPvIndex(i)}
                className={`text-xs px-2 py-1 rounded font-mono transition-colors ${
                  pvIndex === i
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200'
                }`}
              >
                {move}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setPvIndex((i) => Math.max(-1, i - 1))}
              disabled={pvIndex === -1}
              className="text-xs px-3 py-1 rounded border border-border bg-card hover:bg-secondary disabled:opacity-30 transition-colors"
            >
              ← Prev
            </button>
            <button
              onClick={() => setPvIndex((i) => Math.min(pvPositions.length - 1, i + 1))}
              disabled={pvIndex >= pvPositions.length - 1}
              className="text-xs px-3 py-1 rounded border border-border bg-card hover:bg-secondary disabled:opacity-30 transition-colors"
            >
              Next →
            </button>
            <span className="text-xs text-gray-500 dark:text-gray-400 self-center ml-1">
              {pvIndex === -1
                ? 'Position before move'
                : `Move ${pvIndex + 1} of ${pvMoves.length}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
