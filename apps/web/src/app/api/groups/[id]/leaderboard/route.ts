import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { chesscomClient } from '@/lib/chesscom-client';
import { CHESSCOM_RESULT_MAP } from '@chess/shared';

import { getRedis } from '@/lib/redis';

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
  const weekParamStr = searchParams.get('week') || 'current';
  const forceSync = searchParams.get('sync') === 'true';
  const cacheKey = `group:${groupId}:leaderboard:${weekParamStr}`;

  if (!forceSync) {
    try {
      const redis = getRedis();
      const cached = await redis.get(cacheKey);
      if (cached) {
        return NextResponse.json(JSON.parse(cached));
      }
    } catch (e) {
      // ignore
    }
  }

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

  // Live fetch for unregistered members
  const unregistered = entries.filter((e) => !e.isRegistered && e.platform === 'chesscom');
  if (forceSync && unregistered.length > 0) {
      const months = new Set<string>();
      const start = new Date(weekStart);
      months.add(`${start.getUTCFullYear()}/${String(start.getUTCMonth() + 1).padStart(2, '0')}`);
      const end = new Date(weekEnd.getTime() - 1);
      months.add(`${end.getUTCFullYear()}/${String(end.getUTCMonth() + 1).padStart(2, '0')}`);

      const monthUrls = Array.from(months);
      const startMs = weekStart.getTime();
      const endMs = weekEnd.getTime();

      await Promise.all(
        unregistered.map(async (entry) => {
          try {
            let games: any[] = [];
            for (const ym of monthUrls) {
              const url = `https://api.chess.com/pub/player/${entry.username.toLowerCase()}/games/${ym}`;
              try {
                const monthData = await chesscomClient.getMonthlyGames(url);
                if (monthData?.games) {
                  games = games.concat(monthData.games);
                }
              } catch (err) {
                // Ignore errors (e.g. 404 if no games that month)
              }
            }

            const weekGames = games.filter((g) => {
              const t = g.end_time * 1000;
              return t >= startMs && t < endMs;
            });

            if (weekGames.length > 0) {
              entry.gamesPlayed = weekGames.length;
              let wins = 0, losses = 0, draws = 0;

              weekGames.sort((a, b) => a.end_time - b.end_time);
              const firstGame = weekGames[0];
              const lastGame = weekGames[weekGames.length - 1];

              weekGames.forEach((g) => {
                const isWhite = g.white.username.toLowerCase() === entry.username.toLowerCase();
                const playerObj = isWhite ? g.white : g.black;
                const res = CHESSCOM_RESULT_MAP[playerObj.result] || 'draw';
                if (res === 'win') wins++;
                else if (res === 'loss') losses++;
                else draws++;
              });

              entry.wins = wins;
              entry.losses = losses;
              entry.draws = draws;
              entry.winRate = Math.round((wins / weekGames.length) * 100);

              const isFirstWhite = firstGame.white.username.toLowerCase() === entry.username.toLowerCase();
              const firstRating = isFirstWhite ? firstGame.white.rating : firstGame.black.rating;

              const isLastWhite = lastGame.white.username.toLowerCase() === entry.username.toLowerCase();
              const lastRating = isLastWhite ? lastGame.white.rating : lastGame.black.rating;

              entry.ratingDelta = lastRating - firstRating;
            }
          } catch (e) {
            console.error('Error fetching live stats for', entry.username, e);
          }
        })
      );

      // Re-sort and re-rank entries
      entries.sort((a, b) => {
        if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
        return b.ratingDelta - a.ratingDelta;
      });
      entries.forEach((e, i) => {
        e.rank = i + 1;
      });
  }

  // Highlights
    const active = entries.filter((e) => e.gamesPlayed > 0);
  const mostImproved = active.length > 0
    ? active.reduce((a, b) => (b.ratingDelta > a.ratingDelta ? b : a))
    : null;
  const mostActive = active.length > 0
    ? active.reduce((a, b) => (b.gamesPlayed > a.gamesPlayed ? b : a))
    : null;

  const result = {
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    entries,
    highlights: { mostImproved: mostImproved || null, mostActive: mostActive || null },
  };

    if (forceSync) {
      try {
        const redis = getRedis();
        await redis.setex(cacheKey, 86400 * 30, JSON.stringify(result));
      } catch (e) {}
    }

    return NextResponse.json(result);
}
