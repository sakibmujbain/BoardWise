/**
 * Top chess openings with main lines for interactive learning.
 * Moves are in SAN (Standard Algebraic Notation), order: 1. White, 1... Black, 2. White, ...
 *
 * To include multiple variations of one opening, use the optional `variations` array.
 * When present, the user can switch between lines (e.g. "Main line", "Berlin", "Marshall");
 * when absent, `moves` is the single line shown.
 */

export interface OpeningVariation {
  name: string;
  moves: string[];
}

export interface OpeningLine {
  eco: string;
  name: string;
  /** Short category for filtering (e.g. "Open", "Semi-Open", "Closed") */
  family: string;
  /** Single main line; used when variations is absent */
  moves: string[];
  /** Optional: multiple named lines for this opening. When set, user picks one and that line's moves are used. */
  variations?: OpeningVariation[];
}

/** Resolve the move list for an opening: either the chosen variation or the default moves */
export function getOpeningMoves(opening: OpeningLine, variationIndex: number): string[] {
  if (opening.variations?.length) {
    const i = Math.max(0, Math.min(variationIndex, opening.variations.length - 1));
    return opening.variations[i]!.moves;
  }
  return opening.moves;
}

/** Get the display name for the current variation, or null if single line */
export function getVariationName(opening: OpeningLine, variationIndex: number): string | null {
  if (opening.variations?.length) {
    const i = Math.max(0, Math.min(variationIndex, opening.variations.length - 1));
    return opening.variations[i]!.name;
  }
  return null;
}

export const OPENING_LINES: OpeningLine[] = [
  // ─── Open (1.e4 e5) ─────────────────────────────────────────────────────────
  {
    eco: 'C50',
    name: "Italian Game (Giuoco Piano)",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Nc3', 'Nxe4', 'O-O', 'Bxc3', 'bxc3', 'd5', 'Ba3'],
  },
  {
    eco: 'C60',
    name: "Ruy Lopez (Spanish)",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7', 'Nbd2', 'Bb7', 'Bc2', 'c5'],
    variations: [
      {
        name: 'Closed (Main line)',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7', 'Nbd2', 'Bb7', 'Bc2', 'c5'],
      },
      {
        name: 'Berlin Defense',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8', 'Nc3', 'Ke8', 'h3', 'h5', 'Bf4', 'Be6', 'Rad1', 'Nd7'],
      },
      {
        name: 'Exchange',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O', 'Bg4', 'h3', 'h5', 'd3', 'Qf6', 'Nbd2', 'Bd6', 'Re1', 'Ne7', 'Nf1', 'Ng6', 'Ng3', 'Bxf3', 'Qxf3', 'Qxf3', 'gxf3', 'O-O-O'],
      },
      {
        name: 'Marshall Attack',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5', 'exd5', 'Nxd5', 'Nxe5', 'Nxe5', 'Rxe5', 'Nf6', 'Re1', 'Bd6', 'h3', 'Nd5', 'd4', 'Nf4'],
      },
    ],
  },
  {
    eco: 'C42',
    name: "Petroff Defense (Russian)",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Nc6', 'O-O', 'Be7', 'c4', 'Nf6', 'Nc3', 'O-O', 'cxd5', 'Nxd5', 'Re1', 'Bf5'],
  },
  {
    eco: 'C41',
    name: "Philidor Defense",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nd7', 'Bc4', 'c6', 'O-O', 'Be7', 'Re1', 'Ngf6', 'Ng5', 'O-O', 'f4', 'exd4', 'Nxd4', 'Nb6', 'Bb3', 'Nbd5', 'c3', 'Re8'],
  },
  {
    eco: 'C47',
    name: "Four Knights Game",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Nd4', 'Nxe5', 'Qe7', 'Nf3', 'Nxb5', 'Nxb5', 'd6', 'd4', 'Bf5', 'c3', 'Nd7', 'Bf4', 'O-O-O', 'Qb3', 'Nb6'],
  },
  {
    eco: 'C44',
    name: "Scotch Game",
    family: 'Open',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4', 'Nb6', 'Nc3', 'Ba6', 'Bd2', 'Be7', 'b3', 'O-O'],
  },
  {
    eco: 'C25',
    name: "Vienna Game",
    family: 'Open',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'exd5', 'e4', 'd3', 'Nc6', 'Nf3', 'Bg4', 'Be2', 'Bxf3', 'Bxf3', 'exd3', 'O-O', 'dxc2', 'Qxc2', 'Bc5+', 'Kh1', 'O-O'],
  },
  {
    eco: 'C30',
    name: "King's Gambit",
    family: 'Open',
    moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'Be7', 'Bc4', 'Bh4+', 'g3', 'fxg3', 'O-O', 'gxh2+', 'Kh1', 'd5', 'Bxd5', 'Nf6', 'Nc3', 'Nxd5', 'Nxd5', 'O-O'],
  },
  {
    eco: 'C23',
    name: "Bishop's Opening",
    family: 'Open',
    moves: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Nc6', 'Nf3', 'Be7', 'O-O', 'd6', 'c3', 'O-O', 'Nbd2', 'Na5', 'Bb3', 'c5', 'Re1', 'Nxb3', 'axb3', 'Be6', 'Bxe6', 'fxe6'],
  },
  {
    eco: 'C21',
    name: "Danish Gambit",
    family: 'Open',
    moves: ['e4', 'e5', 'd4', 'exd4', 'c3', 'dxc3', 'Bc4', 'cxb2', 'Bxb2', 'd5', 'Bxd5', 'Nf6', 'Bxf7+', 'Kxf7', 'Qxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Nxd2', 'Re8'],
  },
  // ─── Semi-Open (1.e4, not 1...e5) ───────────────────────────────────────────
  {
    eco: 'B90',
    name: "Sicilian Najdorf",
    family: 'Semi-Open',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4', 'Be7', 'Qf3', 'Qc7', 'O-O-O', 'Nbd7', 'g4', 'b5', 'Bxf6', 'Nxf6', 'g5', 'Nd7'],
  },
  {
    eco: 'B20',
    name: "Sicilian Defense",
    family: 'Semi-Open',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4', 'Be7', 'Qf3', 'Qc7', 'O-O-O', 'Nbd7', 'g4', 'b5', 'Bxf6', 'Nxf6', 'g5', 'Nd7'],
    variations: [
      {
        name: 'Open Sicilian (Najdorf)',
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4', 'Be7', 'Qf3', 'Qc7', 'O-O-O', 'Nbd7', 'g4', 'b5', 'Bxf6', 'Nxf6', 'g5', 'Nd7'],
      },
      {
        name: 'Alapin (2.c3)',
        moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'e6', 'cxd4', 'd6', 'Bd3', 'Be7', 'O-O', 'O-O', 'Nc3', 'Nxc3', 'bxc3', 'Nc6', 'Bb2', 'dxe5', 'dxe5', 'Qc7'],
      },
      {
        name: 'Closed',
        moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'Be3', 'Nf6', 'Qd2', 'O-O', 'Nge2', 'Rb8', 'O-O', 'b5', 'a3', 'a5', 'Rb1', 'Be6', 'b4', 'cxb4', 'axb4', 'a4'],
      },
    ],
  },
  {
    eco: 'B70',
    name: "Sicilian Dragon",
    family: 'Semi-Open',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'Nc6', 'Qd2', 'O-O', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'Nc4'],
  },
  {
    eco: 'B30',
    name: "Sicilian Rossolimo",
    family: 'Semi-Open',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'Bxc6', 'dxc6', 'd3', 'Bg7', 'Be3', 'Nf6', 'Nbd2', 'O-O', 'h3', 'b6', 'O-O', 'Bb7', 'Re1', 'Re8', 'a4', 'a6'],
  },
  {
    eco: 'C00',
    name: "French Defense",
    family: 'Semi-Open',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5', 'c3', 'Nc6', 'Ne2', 'cxd4', 'cxd4', 'f6', 'Nf3', 'Qb6', 'O-O', 'fxe5', 'dxe5', 'Ndxe5'],
    variations: [
      {
        name: 'Classical (Main)',
        moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5', 'c3', 'Nc6', 'Ne2', 'cxd4', 'cxd4', 'f6', 'Nf3', 'Qb6', 'O-O', 'fxe5', 'dxe5', 'Ndxe5'],
      },
      {
        name: 'Tarrasch',
        moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'exd5', 'Ngf3', 'Nc6', 'Bb5', 'Bd6', 'dxc5', 'Bxc5', 'O-O', 'Nge7', 'Nb3', 'Bd6', 'Re1', 'O-O', 'Bf4', 'Bxf4', 'Nxf4', 'Bg4'],
      },
      {
        name: 'Exchange',
        moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Nf3', 'Nf6', 'Bd3', 'Bd6', 'O-O', 'O-O', 'c3', 'c6', 'Bf4', 'Bxf4', 'Nxf4', 'Nbd7', 'Nd2', 'Re8', 'Qb3', 'Qb6', 'Qxb6', 'axb6'],
      },
    ],
  },
  {
    eco: 'C03',
    name: "French Tarrasch",
    family: 'Semi-Open',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'exd5', 'Ngf3', 'Nc6', 'Bb5', 'Bd6', 'dxc5', 'Bxc5', 'O-O', 'Nge7', 'Nb3', 'Bd6', 'Re1', 'O-O', 'Bf4', 'Bxf4', 'Nxf4', 'Bg4'],
  },
  {
    eco: 'B17',
    name: "Caro-Kann Defense",
    family: 'Semi-Open',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nd2', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3', 'e6', 'Bd2', 'Ngf6', 'O-O-O', 'Be7'],
  },
  {
    eco: 'B13',
    name: "Caro-Kann Exchange",
    family: 'Semi-Open',
    moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'Bf4', 'Bg4', 'Qb3', 'Qc8', 'Nd2', 'e6', 'Ngf3', 'Bd6', 'Bxd6', 'Qxd6', 'O-O', 'O-O'],
  },
  {
    eco: 'B01',
    name: "Scandinavian Defense",
    family: 'Semi-Open',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bg4', 'Be2', 'e6', 'O-O', 'Nc6', 'Be3', 'Bd6', 'h3', 'Bh5', 'a3', 'O-O', 'g4', 'Bg6'],
  },
  {
    eco: 'B08',
    name: "Pirc Defense",
    family: 'Semi-Open',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O', 'O-O', 'c6', 'h3', 'Nbd7', 'Be3', 'b6', 'Qd2', 'Bb7', 'Bh6', 'e5', 'Bxg7', 'Kxg7', 'dxe5', 'dxe5'],
  },
  {
    eco: 'B02',
    name: "Alekhine's Defense",
    family: 'Semi-Open',
    moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'Bg4', 'Be2', 'e6', 'O-O', 'Be7', 'c4', 'Nb6', 'Nc3', 'O-O', 'Be3', 'd5', 'cxd5', 'exd5', 'exd6', 'Bxd6', 'b3', 'Nc6'],
  },
  {
    eco: 'B06',
    name: "Modern Defense",
    family: 'Semi-Open',
    moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6', 'Nf3', 'Nf6', 'Be2', 'O-O', 'O-O', 'c6', 'h3', 'b5', 'e5', 'Nd5', 'Nxd5', 'cxd5', 'c3', 'Bg4', 'Be3', 'Nd7', 'Qd2', 'Qb6'],
  },
  // ─── Closed / Queen's Pawn ──────────────────────────────────────────────────
  {
    eco: 'D06',
    name: "Queen's Gambit",
    family: 'Closed',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6', 'cxd5', 'Nxd5', 'Bxe7', 'Qxe7', 'Nxd5', 'exd5', 'Rc1', 'Be6', 'Qa4', 'c5'],
  },
  {
    eco: 'D30',
    name: "Queen's Gambit Declined",
    family: 'Closed',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nc3', 'Nbd7', 'Rc1', 'c6', 'Bd3', 'dxc4', 'Bxc4', 'Nd5', 'Bxe7', 'Qxe7', 'O-O', 'Nxc3', 'Rxc3', 'e5'],
  },
  {
    eco: 'D11',
    name: "Slav Defense",
    family: 'Closed',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'Ne5', 'Nbd7', 'Nxc4', 'Qc7', 'g3', 'e5', 'dxe5', 'Nxe5', 'Bf4', 'Nfd7', 'Bg2', 'Be6', 'O-O', 'f6'],
  },
  {
    eco: 'D05',
    name: "Colle System",
    family: 'Closed',
    moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'O-O', 'O-O', 'Re1', 'Qc7', 'e4', 'dxe4', 'Nxe4', 'Nxe4', 'Bxe4', 'cxd4', 'cxd4', 'Bf4'],
  },
  {
    eco: 'A48',
    name: "London System",
    family: 'Closed',
    moves: ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'Bg7', 'Nf3', 'd6', 'h3', 'O-O', 'Be2', 'c5', 'c3', 'Nc6', 'Nbd2', 'b6', 'O-O', 'Bb7', 'Ne5', 'e6', 'Nd3', 'cxd4', 'exd4', 'Rc8'],
  },
  {
    eco: 'A46',
    name: "Queen's Pawn (Indian Attack)",
    family: 'Closed',
    moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5', 'c5', 'e3', 'Nc6', 'Nbd2', 'Be7', 'c3', 'b6', 'Bd3', 'Bb7', 'O-O', 'O-O', 'Ne5', 'd6', 'Ndf3', 'Nd5', 'Bxe7', 'Qxe7'],
  },
  {
    eco: 'E04',
    name: "Catalan Opening",
    family: 'Closed',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Nf3', 'Be7', 'Bg2', 'O-O', 'O-O', 'c6', 'Qc2', 'Nbd7', 'Nbd2', 'b6', 'e4', 'dxe4', 'Nxe4', 'Bb7', 'Nc3', 'Nxe4', 'Qxe4', 'Nf6'],
  },
  // ─── Indian Defenses ────────────────────────────────────────────────────────
  {
    eco: 'E20',
    name: "Nimzo-Indian Defense",
    family: 'Indian',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O', 'Nc6', 'a3', 'Bxc3', 'bxc3', 'dxc4', 'Bxc4', 'Qc7', 'Bb2', 'e5'],
  },
  {
    eco: 'E12',
    name: "Queen's Indian Defense",
    family: 'Indian',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'Nc3', 'Bb7', 'Bg5', 'Be7', 'e3', 'O-O', 'Bd3', 'd5', 'cxd5', 'Nxd5', 'Bxe7', 'Qxe7', 'Nxd5', 'exd5', 'Rc1', 'c6', 'O-O', 'Nd7', 'Qb3', 'Nf6', 'Rfd1', 'Rc8'],
  },
  {
    eco: 'E60',
    name: "King's Indian Defense",
    family: 'Indian',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7', 'Ne1', 'Nd7', 'f3', 'f5', 'Be3', 'Nf6', 'exf5', 'gxf5'],
  },
  {
    eco: 'D70',
    name: "Grünfeld Defense",
    family: 'Indian',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'c5', 'Nf3', 'Bg7', 'Rb1', 'O-O', 'Be2', 'Nc6', 'd5', 'Ne5', 'Nd2', 'c4', 'O-O', 'b6', 'Nb3', 'Ba6'],
  },
  {
    eco: 'A57',
    name: "Benko Gambit",
    family: 'Indian',
    moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6', 'bxa6', 'g6', 'Nc3', 'Bxa6', 'Nf3', 'd6', 'g3', 'Bg7', 'Bg2', 'O-O', 'O-O', 'Nbd7', 'Qc2', 'Nb6', 'Rd1', 'Qa5'],
  },
];

export const OPENING_FAMILIES = ['Open', 'Semi-Open', 'Closed', 'Indian'] as const;
