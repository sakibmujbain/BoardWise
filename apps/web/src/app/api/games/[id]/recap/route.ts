import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

interface TurningPoint {
  ply: number;
  fen: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  swingCp: number;
  playedMoveUci: string;
  bestMoveUci: string;
  bestLinePv: string | null;
  category: string | null;
}

interface RecapResponse {
  gameId: string;
  openingName: string | null;
  result: string;
  color: string;
  playedAt: string;
  opponentUsername: string | null;
  opponentRating: number | null;
  playerRating: number | null;
  turningPoints: TurningPoint[];
  summary: {
    accuracyLike: number | null;
    keyLessons: string[];
    openingNote: string | null;
    endgameNote: string | null;
  } | null;
  analyzed: boolean;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  // Fetch game + analysis in one query
  const rows = await db.execute(sql`
    SELECT
      g.id,
      g.opening_name,
      g.result,
      g.color,
      g.end_time,
      g.opponent,
      g.opponent_rating,
      g.player_rating,
      asum.accuracy_like,
      asum.key_lessons,
      asum.opening_note,
      asum.endgame_note,
      (
        SELECT json_agg(
          json_build_object(
            'ply',           atp.ply,
            'fen',           atp.fen,
            'evalBeforeCp',  atp.eval_before_cp,
            'evalAfterCp',   atp.eval_after_cp,
            'swingCp',       atp.swing_cp,
            'playedMoveUci', atp.played_move_uci,
            'bestMoveUci',   atp.best_move_uci,
            'bestLinePv',    atp.best_line_pv,
            'category',      atp.category
          ) ORDER BY atp.ply
        )
        FROM analysis_turning_points atp
        WHERE atp.game_id = g.id
      ) AS turning_points
    FROM games g
    LEFT JOIN analysis_summary asum ON asum.game_id = g.id
    WHERE g.id = ${id}
      AND g.user_id = ${session.user.id}
    LIMIT 1
  `);

  const row = (rows as unknown as Record<string, unknown>[])[0];
  if (!row) {
    return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  }

  const recap: RecapResponse = {
    gameId: row.id as string,
    openingName: (row.opening_name as string | null) ?? null,
    result: row.result as string,
    color: row.color as string,
    playedAt: String(row.end_time),
    opponentUsername: (row.opponent as string | null) ?? null,
    opponentRating: (row.opponent_rating as number | null) ?? null,
    playerRating: (row.player_rating as number | null) ?? null,
    turningPoints: (row.turning_points as TurningPoint[] | null) ?? [],
    summary:
      row.accuracy_like !== null || row.key_lessons !== null
        ? {
            accuracyLike: (row.accuracy_like as number | null) ?? null,
            keyLessons: (row.key_lessons as string[]) ?? [],
            openingNote: (row.opening_note as string | null) ?? null,
            endgameNote: (row.endgame_note as string | null) ?? null,
          }
        : null,
    analyzed: row.accuracy_like !== null,
  };

  return NextResponse.json(recap);
}
