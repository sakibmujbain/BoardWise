import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

// Phase boundaries by ply (1 ply = half a move)
const OPENING_END_PLY  = 20;  // moves 1-10
const MIDGAME_END_PLY  = 60;  // moves 11-30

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
           g.opening_name, g.eco, g.end_time, g.time_class, g.total_moves,
           asm.accuracy_like, asm.key_lessons, asm.opening_note
    FROM games g
    LEFT JOIN analysis_summary asm ON asm.game_id = g.id
    WHERE g.id = ${id} AND g.user_id = ${userId}
    LIMIT 1
  `);
  const game = (gameRows as unknown as Record<string, unknown>[])[0];
  if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 });

  // ── Analysis job status ──────────────────────────────────────────────────────
  const jobRows = await db.execute(sql`
    SELECT status, error FROM analysis_jobs
    WHERE game_id = ${id} AND mode = 'fast'
    ORDER BY created_at DESC LIMIT 1
  `);
  const job = (jobRows as unknown as Array<{ status: string; error: string | null }>)[0] ?? null;

  const analysisStatus = job?.status ?? 'none';

  // If analysis isn't complete, return early with just status
  if (analysisStatus !== 'completed') {
    return NextResponse.json({
      game,
      analysisStatus,
      analysisError: job?.error ?? null,
      graph: [],
      classifications: null,
      phaseAccuracy: null,
    });
  }

  // ── Position data (graph + classifications + phases) ─────────────────────────
  const posRows = await db.execute(sql`
    SELECT ply, eval_cp, is_mate, classification
    FROM analysis_positions
    WHERE game_id = ${id}
    ORDER BY ply ASC
  `);
  const positions = posRows as unknown as Array<{
    ply: number;
    eval_cp: number;
    is_mate: boolean;
    classification: string | null;
  }>;

  // Graph: one point per ply, capped at ±1500cp for display
  const graph = positions.map((p) => ({
    ply: p.ply,
    evalCp: Math.max(-1500, Math.min(1500, p.eval_cp)),
    isMate: p.is_mate,
  }));

  // Classification counts — split by player color
  const playerIsWhite = game.color === 'white';
  const CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
  type ClassKey = typeof CLASSES[number];

  const playerCounts  = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<ClassKey, number>;
  const opponentCounts = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<ClassKey, number>;

  for (const p of positions) {
    if (!p.classification || p.ply === 0) continue;
    const cls = p.classification as ClassKey;
    if (!CLASSES.includes(cls)) continue;
    // ply 1 = white's first move; odd plies = white, even plies = black
    const isWhitePly = p.ply % 2 === 1;
    const isPlayerPly = playerIsWhite ? isWhitePly : !isWhitePly;
    if (isPlayerPly) playerCounts[cls]++;
    else opponentCounts[cls]++;
  }

  // Phase accuracy — ratio of good moves (best/excellent/good) per phase
  function phaseAccuracy(plies: typeof positions): number | null {
    const relevant = plies.filter((p) => p.classification !== null && p.ply > 0);
    if (relevant.length === 0) return null;
    const good = relevant.filter((p) =>
      ['brilliant', 'great', 'best', 'excellent', 'good'].includes(p.classification ?? ''),
    ).length;
    return Math.round((good / relevant.length) * 100);
  }

  function splitByPhase(isPlayer: boolean) {
    const filter = (p: typeof positions[number]) => {
      const isWhitePly = p.ply % 2 === 1;
      return isPlayer
        ? (playerIsWhite ? isWhitePly : !isWhitePly)
        : (playerIsWhite ? !isWhitePly : isWhitePly);
    };
    const all = positions.filter(filter);
    return {
      opening:    phaseAccuracy(all.filter((p) => p.ply <= OPENING_END_PLY)),
      middlegame: phaseAccuracy(all.filter((p) => p.ply > OPENING_END_PLY && p.ply <= MIDGAME_END_PLY)),
      endgame:    phaseAccuracy(all.filter((p) => p.ply > MIDGAME_END_PLY)),
    };
  }

  return NextResponse.json({
    game,
    analysisStatus,
    analysisError: null,
    graph,
    classifications: { player: playerCounts, opponent: opponentCounts },
    phaseAccuracy: {
      player:   splitByPhase(true),
      opponent: splitByPhase(false),
    },
  });
}
