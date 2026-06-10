import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const userId = session.user.id;

  // Game metadata (ownership check) + per-ply positions in parallel.
  // Positions are only returned if the ownership check passes below.
  const [gameRows, positionRows] = await Promise.all([
    db.execute(sql`
      SELECT g.id, g.color, g.result, g.opponent, g.player_rating, g.opponent_rating,
             g.opening_name, g.end_time, g.eco,
             asm.accuracy_like, asm.key_lessons, asm.opening_note
      FROM games g
      LEFT JOIN analysis_summary asm ON asm.game_id = g.id
      WHERE g.id = ${id} AND g.user_id = ${userId}
      LIMIT 1
    `),
    db.execute(sql`
      SELECT ply, fen, move_played, eval_cp, is_mate, mate_in,
             best_move_uci, best_line_pv, classification
      FROM analysis_positions
      WHERE game_id = ${id}
      ORDER BY ply ASC
    `),
  ]);

  const game = (gameRows as unknown as Record<string, unknown>[])[0];
  if (!game) {
    return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  }

  const positions = (positionRows as unknown as Record<string, unknown>[]).map((r) => ({
    ply: r.ply as number,
    fen: r.fen as string,
    movePlayed: r.move_played as string | null,
    evalCp: r.eval_cp as number,
    isMate: r.is_mate as boolean,
    mateIn: r.mate_in as number | null,
    bestMoveUci: r.best_move_uci as string | null,
    bestLinePv: r.best_line_pv as string | null,
    classification: r.classification as string | null,
  }));

  return NextResponse.json({
    gameId: id,
    playerColor: game.color as string,
    result: game.result as string,
    opponent: game.opponent as string,
    playerRating: game.player_rating as number,
    opponentRating: game.opponent_rating as number,
    openingName: game.opening_name as string | null,
    eco: game.eco as string | null,
    playedAt: String(game.end_time),
    summary: game.accuracy_like !== null
      ? {
          accuracyLike: game.accuracy_like as number,
          keyLessons: (game.key_lessons as string[]) ?? [],
          openingNote: game.opening_note as string | null,
        }
      : null,
    positions,
    analyzed: positions.length > 0,
  });
}
