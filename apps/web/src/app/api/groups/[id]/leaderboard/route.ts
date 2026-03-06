import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

function getWeekBounds(weekParam: string | null): { weekStart: Date; weekEnd: Date } {
  let weekStart: Date;
  if (weekParam) {
    weekStart = new Date(weekParam + 'T00:00:00Z');
  } else {
    weekStart = new Date();
    const day = weekStart.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day; // Monday
    weekStart.setUTCDate(weekStart.getUTCDate() + diff);
    weekStart.setUTCHours(0, 0, 0, 0);
  }
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  return { weekStart, weekEnd };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const { id: groupId } = await params;

  // Verify ownership
  const ownerCheck = await db.execute(sql`
    SELECT id FROM groups WHERE id = ${groupId} AND owner_user_id = ${userId}
  `);
  if (!(ownerCheck as unknown[]).length) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const { weekStart, weekEnd } = getWeekBounds(searchParams.get('week'));

  // Compute leaderboard via SQL
  // Joins group_members → chess_accounts → games for the week
  const rows = await db.execute(sql`
    SELECT
      gm.id        AS member_id,
      gm.username,
      gm.platform,
      COALESCE(COUNT(g.id), 0)::int                                         AS games_played,
      COALESCE(SUM(CASE WHEN g.result = 'win'  THEN 1 ELSE 0 END), 0)::int AS wins,
      COALESCE(SUM(CASE WHEN g.result = 'loss' THEN 1 ELSE 0 END), 0)::int AS losses,
      COALESCE(SUM(CASE WHEN g.result = 'draw' THEN 1 ELSE 0 END), 0)::int AS draws,
      COALESCE(
        (array_agg(g.player_rating ORDER BY g.end_time DESC))[1] -
        (array_agg(g.player_rating ORDER BY g.end_time ASC))[1],
        0
      )::int AS rating_delta,
      (ca.user_id IS NOT NULL) AS is_registered
    FROM group_members gm
    LEFT JOIN chess_accounts ca
      ON lower(ca.username) = lower(gm.username) AND ca.platform = gm.platform
    LEFT JOIN games g
      ON g.user_id = ca.user_id
     AND g.end_time >= ${weekStart.toISOString()}
     AND g.end_time <  ${weekEnd.toISOString()}
    WHERE gm.group_id = ${groupId}
    GROUP BY gm.id, gm.username, gm.platform, ca.user_id
    ORDER BY games_played DESC, rating_delta DESC
  `);

  type Row = {
    member_id: string; username: string; platform: string;
    games_played: number; wins: number; losses: number; draws: number;
    rating_delta: number; is_registered: boolean;
  };

  const entries = (rows as unknown as Row[]).map((r, i) => ({
    rank: i + 1,
    memberId: r.member_id,
    username: r.username,
    platform: r.platform,
    gamesPlayed: r.games_played,
    wins: r.wins,
    losses: r.losses,
    draws: r.draws,
    ratingDelta: r.rating_delta,
    winRate: r.games_played > 0 ? Math.round((r.wins / r.games_played) * 100) : null,
    isRegistered: r.is_registered,
  }));

  // Highlights
  const active = entries.filter((e) => e.gamesPlayed > 0);
  const mostImproved = active.length
    ? active.reduce((a, b) => (b.ratingDelta > a.ratingDelta ? b : a))
    : null;
  const mostActive = active.length
    ? active.reduce((a, b) => (b.gamesPlayed > a.gamesPlayed ? b : a))
    : null;

  return NextResponse.json({
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    entries,
    highlights: { mostImproved, mostActive },
  });
}
