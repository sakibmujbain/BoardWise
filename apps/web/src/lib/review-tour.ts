// Key Moments tour — pure logic (no UI).
// Derives the guided-review moments from the already-fetched per-ply analysis,
// generates templated coach narration, a progressive hint ladder, and the
// "adjusted accuracy" reward shown at the end of the tour.

import { Chess, type Square } from 'chess.js';
import { winPercent, moveAccuracy, gameAccuracy } from './accuracy';

export interface TourPosition {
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

export type MomentKind = 'blunder' | 'mistake' | 'brilliant';

export interface KeyMoment {
  /** Ply of the move under discussion — positions[ply] is the state AFTER it. */
  ply: number;
  kind: MomentKind;
  /** True when the user is asked to find the better move themselves. */
  retryable: boolean;
  swingCp: number;
  san: string | null;
  bestSan: string | null;
  bestMoveUci: string | null;
  bestLinePv: string | null;
  /** Position the user has to solve (before the move was played). */
  fenBefore: string;
}

const MAX_MOMENTS = 8;

function uciToSan(fen: string, uci: string | null): string | null {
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

/** Player's blunders/mistakes (retryable) and brilliancies (celebrated), in game order. */
export function extractKeyMoments(
  positions: TourPosition[],
  playerColor: 'white' | 'black',
): KeyMoment[] {
  const moments: KeyMoment[] = [];

  for (let i = 1; i < positions.length; i++) {
    const pos = positions[i]!;
    const prev = positions[i - 1]!;
    const isPlayerMove = (playerColor === 'white') === (pos.ply % 2 === 1);
    if (!isPlayerMove || !pos.movePlayed) continue;

    const cls = pos.classification;
    const isMistake = cls === 'blunder' || cls === 'mistake';
    const isBrilliant = cls === 'brilliant';
    if (!isMistake && !isBrilliant) continue;

    const retryable = isMistake && !!prev.bestMoveUci && !!prev.fen;
    moments.push({
      ply: pos.ply,
      kind: (cls as MomentKind) ?? 'mistake',
      retryable,
      swingCp: Math.abs(prev.evalCp - pos.evalCp),
      san: uciToSan(prev.fen, pos.movePlayed),
      bestSan: uciToSan(prev.fen, prev.bestMoveUci),
      bestMoveUci: prev.bestMoveUci,
      bestLinePv: prev.bestLinePv,
      fenBefore: prev.fen,
    });
  }

  if (moments.length <= MAX_MOMENTS) return moments;
  // Too many: keep all brilliancies plus the biggest swings, back in game order.
  const keep = new Set(
    [...moments]
      .sort((a, b) => {
        if ((a.kind === 'brilliant') !== (b.kind === 'brilliant')) {
          return a.kind === 'brilliant' ? -1 : 1;
        }
        return b.swingCp - a.swingCp;
      })
      .slice(0, MAX_MOMENTS)
      .map((m) => m.ply),
  );
  return moments.filter((m) => keep.has(m.ply));
}

// ─── Narration ────────────────────────────────────────────────────────────────

function phaseText(ply: number, openingName?: string | null): string {
  if (ply <= 20) return openingName ? `still in the ${openingName}` : 'in the opening';
  if (ply <= 60) return 'in the middlegame';
  return 'in the endgame';
}

export function moveNumber(ply: number): number {
  return Math.ceil(ply / 2);
}

export function narrateMoment(moment: KeyMoment, openingName?: string | null): string {
  const n = moveNumber(moment.ply);
  const san = moment.san ?? 'your move';
  const pawns = (moment.swingCp / 100).toFixed(1);
  const phase = phaseText(moment.ply, openingName);

  if (moment.kind === 'brilliant') {
    return `Move ${n}: ${san}!! — a brilliant find ${phase}. Take a moment to enjoy this one.`;
  }
  const tag = moment.kind === 'blunder' ? '??' : '?';
  const label = moment.kind === 'blunder' ? 'a blunder' : 'a mistake';
  const ask = moment.retryable ? ' Can you find the stronger move?' : '';
  return `Move ${n}: ${san}${tag} was ${label} — it gave up ${pawns} pawns ${phase}.${ask}`;
}

// ─── Hint ladder ──────────────────────────────────────────────────────────────

export interface Hint {
  text: string;
  /** Squares the board should pulse-highlight (e.g. the from-square). */
  highlightSquares?: string[];
}

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

/** Progressive hints: 1 = piece/motif, 2 = highlight the from-square, 3+ = nudge to reveal. */
export function hintForMove(fenBefore: string, bestMoveUci: string, attempt: number): Hint {
  let pieceName = 'piece';
  let motif = '';
  const from = bestMoveUci.slice(0, 2);
  try {
    const chess = new Chess(fenBefore);
    const piece = chess.get(from as Square);
    if (piece) pieceName = PIECE_NAMES[piece.type] ?? 'piece';
    const move = chess.move({
      from,
      to: bestMoveUci.slice(2, 4),
      promotion: bestMoveUci.length === 5 ? bestMoveUci[4] : undefined,
    });
    if (move) {
      if (move.san.includes('#')) motif = ' There is a forced mate.';
      else if (move.san.includes('+')) motif = ' A check is strong here.';
      else if (move.flags.includes('c') || move.flags.includes('e')) motif = ' There is a capture that wins material.';
      else if (move.flags.includes('p')) motif = ' Think about promotion.';
    }
  } catch {
    // fall through to generic hints
  }

  if (attempt <= 1) {
    return { text: `Hint: look for a ${pieceName} move.${motif}` };
  }
  if (attempt === 2) {
    return {
      text: `Hint: the ${pieceName} on the highlighted square is the one to move.`,
      highlightSquares: [from],
    };
  }
  return {
    text: 'One more try — or reveal the answer below.',
    highlightSquares: [from],
  };
}

// ─── Adjusted accuracy ────────────────────────────────────────────────────────

/**
 * What the player's accuracy would have been if the moves at `foundPlies`
 * had been the engine's best (zero win-% loss). Mirrors the server formula
 * in /api/games/[id]/summary.
 */
export function adjustedAccuracy(
  positions: TourPosition[],
  playerColor: 'white' | 'black',
  foundPlies: ReadonlySet<number>,
): number | null {
  const forWhite = playerColor === 'white';
  const accs: number[] = [];
  for (let i = 1; i < positions.length; i++) {
    const cur = positions[i]!;
    const prev = positions[i - 1]!;
    const isWhitePly = cur.ply % 2 === 1;
    if (isWhitePly !== forWhite) continue;
    if (foundPlies.has(cur.ply)) {
      accs.push(100);
      continue;
    }
    const sign = forWhite ? 1 : -1;
    accs.push(moveAccuracy(winPercent(sign * prev.evalCp), winPercent(sign * cur.evalCp)));
  }
  return gameAccuracy(accs);
}
