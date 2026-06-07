import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

// ── Phase boundaries ───────────────────────────────────────────────────────────
const OPENING_END  = 20;
const MIDGAME_END  = 60;

const CLASSES = ['brilliant','great','best','excellent','good','inaccuracy','mistake','blunder'] as const;
type Cls = typeof CLASSES[number];

function phaseAccuracy(plies: Array<{ classification: string | null }>): number | null {
  const relevant = plies.filter((p) => p.classification !== null);
  if (!relevant.length) return null;
  const good = relevant.filter((p) =>
    ['brilliant','great','best','excellent','good'].includes(p.classification ?? ''),
  ).length;
  return Math.round((good / relevant.length) * 100);
}

// ── Win-percentage accuracy (Lichess/CAPS2 style) ────────────────────────────
// Computed here from stored eval_cp so BOTH players get a real number and every
// existing analyzed game is scored with the new formula (no re-analysis needed).
function winPercent(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

function moveAccuracy(winBefore: number, winAfter: number): number {
  const loss = Math.max(0, winBefore - winAfter);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

function computeAccuracy(
  positions: Array<{ ply: number; eval_cp: number }>,
  forWhite: boolean,
): number | null {
  const accs: number[] = [];
  for (let i = 1; i < positions.length; i++) {
    const cur = positions[i]!;
    const prev = positions[i - 1]!;
    const isWhitePly = cur.ply % 2 === 1; // the move that produced `cur`
    if (isWhitePly !== forWhite) continue;
    const sign = forWhite ? 1 : -1;
    accs.push(moveAccuracy(winPercent(sign * prev.eval_cp), winPercent(sign * cur.eval_cp)));
  }
  if (accs.length === 0) return null;
  const mean = accs.reduce((a, b) => a + b, 0) / accs.length;
  const safe = accs.map((a) => Math.max(a, 1));
  const harmonic = safe.length / safe.reduce((s, a) => s + 1 / a, 0);
  return Math.round(((mean + harmonic) / 2) * 10) / 10;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const userId = session.user.id;

  // ── Game metadata ────────────────────────────────────────────────────────────
  const gameRows = await db.execute(sql`
    SELECT g.id, g.color, g.result, g.opponent, g.player_rating, g.opponent_rating,
           g.opening_name, g.pgn
    FROM games g
    WHERE g.id = ${id} AND g.user_id = ${userId}
    LIMIT 1
  `);
  const game = (gameRows as unknown as Record<string, unknown>[])[0];
  if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 });

  // ── Analysis job status (latest row regardless of mode: fast or deep) ────────
  const jobRows = await db.execute(sql`
    SELECT status, error FROM analysis_jobs
    WHERE game_id = ${id}
    ORDER BY created_at DESC LIMIT 1
  `);
  const job = (jobRows as unknown as Array<{ status: string; error: string | null }>)[0] ?? null;

  // ── Count positions (source of truth for whether analysis is actually usable) ─
  const posCountRows = await db.execute(sql`
    SELECT COUNT(*)::int AS cnt FROM analysis_positions WHERE game_id = ${id}
  `);
  const posCount = Number((posCountRows as unknown as Array<{ cnt: number }>)[0]?.cnt ?? 0);
  const hasPositions = posCount > 0;

  // Derive effective status:
  //   - If job shows 'completed' but positions are missing → 'stale'
  //     (caused by old analyze_game() calls that didn't store positions)
  //   - Otherwise use the real job status
  const rawStatus = job?.status ?? 'none';
  const analysisStatus =
    rawStatus === 'completed' && !hasPositions ? 'stale'
    : rawStatus;

  // 'ready' = the summary can be shown (positions exist AND job is completed)
  const ready = rawStatus === 'completed' && hasPositions;

  // ── Early return if not ready ────────────────────────────────────────────────
  if (!ready) {
    return NextResponse.json({
      game,
      analysisStatus,
      analysisError: job?.error ?? null,
      ready: false,
      graph: [],
      classifications: null,
      phaseAccuracy: null,
      accuracyLike: null,
    });
  }

  // ── Full position data ───────────────────────────────────────────────────────
  const posRows = await db.execute(sql`
    SELECT ply, eval_cp, is_mate, classification
    FROM analysis_positions
    WHERE game_id = ${id}
    ORDER BY ply ASC
  `);
  type PosRow = { ply: number; eval_cp: number; is_mate: boolean; classification: string | null };
  const positions = posRows as unknown as PosRow[];

  const graph = positions.map((p) => ({
    ply: p.ply,
    evalCp: Math.max(-1500, Math.min(1500, p.eval_cp)),
    isMate: p.is_mate,
  }));

  // Classification counts per player
  const playerIsWhite = game.color === 'white';
  const playerCounts  = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<Cls, number>;
  const oppCounts     = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<Cls, number>;
  for (const p of positions) {
    if (!p.classification || p.ply === 0) continue;
    const cls = p.classification as Cls;
    if (!CLASSES.includes(cls)) continue;
    const isWhitePly  = p.ply % 2 === 1;
    const isPlayerPly = playerIsWhite ? isWhitePly : !isWhitePly;
    if (isPlayerPly) playerCounts[cls]++;
    else oppCounts[cls]++;
  }

  // Phase accuracy
  const splitPlayer = (min: number, max: number) =>
    positions.filter((p) => {
      const isWhitePly  = p.ply % 2 === 1;
      const isPlayerPly = playerIsWhite ? isWhitePly : !isWhitePly;
      return isPlayerPly && p.ply >= min && (max === 0 || p.ply <= max);
    });
  const splitOpp = (min: number, max: number) =>
    positions.filter((p) => {
      const isWhitePly  = p.ply % 2 === 1;
      const isPlayerPly = playerIsWhite ? isWhitePly : !isWhitePly;
      return !isPlayerPly && p.ply >= min && (max === 0 || p.ply <= max);
    });

  // Accuracy — computed fresh from eval data for BOTH players (win-% formula).
  // Falls back to the stored value only if there are no usable positions.
  const sumRows = await db.execute(sql`
    SELECT accuracy_like FROM analysis_summary WHERE game_id = ${id} LIMIT 1
  `);
  const storedAccuracy = (sumRows as unknown as Array<{ accuracy_like: number | null }>)[0]?.accuracy_like ?? null;
  const accuracyLike = computeAccuracy(positions, playerIsWhite) ?? storedAccuracy;
  const opponentAccuracy = computeAccuracy(positions, !playerIsWhite);

  return NextResponse.json({
    game,
    analysisStatus: 'completed',
    analysisError: null,
    ready: true,
    accuracyLike,
    opponentAccuracy,
    graph,
    classifications: { player: playerCounts, opponent: oppCounts },
    phaseAccuracy: {
      player:   { opening: phaseAccuracy(splitPlayer(1, OPENING_END)), middlegame: phaseAccuracy(splitPlayer(OPENING_END+1, MIDGAME_END)), endgame: phaseAccuracy(splitPlayer(MIDGAME_END+1, 0)) },
      opponent: { opening: phaseAccuracy(splitOpp(1, OPENING_END)),   middlegame: phaseAccuracy(splitOpp(OPENING_END+1, MIDGAME_END)),   endgame: phaseAccuracy(splitOpp(MIDGAME_END+1, 0)) },
    },
  });
}
