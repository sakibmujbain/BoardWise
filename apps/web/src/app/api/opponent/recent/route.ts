import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = session.user.id;

  const rows = await db.execute(sql`
    SELECT
      opponent                                        AS username,
      COUNT(*)                                        AS games_played,
      SUM(CASE WHEN result = 'win'  THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN result = 'loss' THEN 1 ELSE 0 END) AS losses,
      MAX(end_time)                                   AS last_played,
      op.stockfish_status
    FROM games g
    LEFT JOIN opponent_profiles op
      ON op.platform = 'chesscom' AND lower(op.username) = lower(g.opponent)
    WHERE g.user_id = ${userId}
    GROUP BY g.opponent, op.stockfish_status
    ORDER BY games_played DESC
    LIMIT 20
  `);

  const opponents = (rows as unknown as Array<Record<string, unknown>>).map((r) => ({
    username: r.username,
    gamesPlayed: Number(r.games_played),
    wins: Number(r.wins),
    losses: Number(r.losses),
    lastPlayed: r.last_played,
    analyzed: r.stockfish_status === 'completed',
    stockfishStatus: r.stockfish_status ?? 'none',
  }));

  return NextResponse.json({ opponents });
}
