import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export interface BlunderDrillPosition {
  fen: string;
  playedMoveUci: string;
  bestMoveUci: string;
  swingCp: number;
  moveNumber: number;
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const timeClass = searchParams.get('timeClass') ?? null;
  const userId = session.user.id;
  const limit = Math.min(Number(searchParams.get('limit')) || 50, 100);

  const rows = await db.execute(sql`
    SELECT
      atp.fen,
      atp.played_move_uci AS "playedMoveUci",
      atp.best_move_uci AS "bestMoveUci",
      atp.swing_cp AS "swingCp",
      (FLOOR(atp.ply / 2)::int + 1) AS "moveNumber"
    FROM analysis_turning_points atp
    INNER JOIN games g ON g.id = atp.game_id
    WHERE g.user_id = ${userId}
      ${timeClass ? sql`AND g.time_class = ${timeClass}` : sql``}
    ORDER BY atp.swing_cp DESC
    LIMIT ${limit}
  `);

  const positions: BlunderDrillPosition[] = (rows as unknown as BlunderDrillPosition[]).map((r) => ({
    fen: r.fen,
    playedMoveUci: r.playedMoveUci,
    bestMoveUci: r.bestMoveUci,
    swingCp: Number(r.swingCp),
    moveNumber: Number(r.moveNumber),
  }));

  return NextResponse.json({ positions });
}
