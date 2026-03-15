import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = session.user.id;

  // Group only by opponent username to avoid duplicate rows from the LEFT JOIN.
  // Use MAX(op.stockfish_status) so a 'completed' profile is preferred over NULL.
  const rows = await db.execute(sql`
    SELECT
      g.opponent                                           AS username,
      COUNT(*)                                             AS games_played,
      SUM(CASE WHEN g.result = 'win'  THEN 1 ELSE 0 END)  AS wins,
      SUM(CASE WHEN g.result = 'loss' THEN 1 ELSE 0 END)  AS losses,
      MAX(g.end_time)                                      AS last_played,
      MAX(op.stockfish_status)                             AS stockfish_status
    FROM games g
    LEFT JOIN opponent_profiles op
      ON op.platform = 'chesscom'
     AND lower(op.username) = lower(g.opponent)
    WHERE g.user_id = ${userId}
    GROUP BY g.opponent
    ORDER BY games_played DESC
    LIMIT 20
  `);

  const opponents = (rows as unknown as Array<Record<string, unknown>>).map((r) => ({
    username: String(r.username ?? ''),
    gamesPlayed: Number(r.games_played ?? 0),
    wins: Number(r.wins ?? 0),
    losses: Number(r.losses ?? 0),
    lastPlayed: r.last_played ?? null,
    analyzed: r.stockfish_status === 'completed',
    stockfishStatus: (r.stockfish_status as string) ?? 'none',
  }));

  return NextResponse.json({ opponents });
}
