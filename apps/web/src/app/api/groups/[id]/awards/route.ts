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

  const ownerCheck = await db.execute(sql`
    SELECT id FROM groups WHERE id = ${groupId} AND owner_user_id = ${userId}
  `);
  if (!(ownerCheck as unknown[]).length) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const weekParamStr = searchParams.get('week') || 'current';
  const forceSync = searchParams.get('sync') === 'true';
  const cacheKey = `group:${groupId}:awards:${weekParamStr}`;

  if (!forceSync) {
    try {
      const redis = getRedis();
      const cached = await redis.get(cacheKey);
      if (cached) {
        return NextResponse.json(JSON.parse(cached));
      }
    } catch (e) {}
  }

  const { weekStart, weekEnd } = getWeekBounds(searchParams.get('week'));

  const membersRes = await db.execute(sql`
    SELECT gm.id as member_id, gm.username, gm.platform, ca.user_id as linked_user_id
    FROM group_members gm
    LEFT JOIN chess_accounts ca ON lower(ca.username) = lower(gm.username) AND ca.platform = gm.platform
    WHERE gm.group_id = ${groupId}
  `);

  const members = membersRes as unknown as Array<{ member_id: string; username: string; platform: string; linked_user_id: string | null }>;
  
  const allGames: any[] = [];
  const playerStats: Record<string, { username: string; gamesPlayed: number; draws: number }> = {};

  for (const m of members) {
    playerStats[m.username.toLowerCase()] = { username: m.username, gamesPlayed: 0, draws: 0 };
  }

    // Get games for linked users
    const linkedMembers = members.filter(m => m.linked_user_id);
    if (linkedMembers.length > 0) {
      const userIds = linkedMembers.map(m => m.linked_user_id);
      const dbGamesRes = await db.execute(sql`
        SELECT g.user_id, g.end_time, g.result, g.player_rating, g.opponent_rating, g.total_moves, g.opponent, ca.username
        FROM games g
        JOIN chess_accounts ca ON g.user_id = ca.user_id
        WHERE g.user_id IN ${sql`(${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`}
          AND g.end_time >= ${weekStart.toISOString()}
          AND g.end_time < ${weekEnd.toISOString()}
      `);
    
    const dbGames = dbGamesRes as unknown as Array<any>;
    for (const g of dbGames) {
      const uname = g.username.toLowerCase();
      playerStats[uname]!.gamesPlayed++;
      if (g.result === 'draw') playerStats[uname]!.draws++;

      allGames.push({
        username: g.username,
        result: g.result,
        playerRating: g.player_rating,
        opponentRating: g.opponent_rating,
        opponent: g.opponent,
        totalMoves: g.total_moves,
      });
    }
  }

  // Live fetch for unlinked users
  const unlinkedMembers = members.filter(m => !m.linked_user_id && m.platform === 'chesscom');
  if (forceSync && unlinkedMembers.length > 0) {
      const months = new Set<string>();
      const start = new Date(weekStart);
      months.add(`${start.getUTCFullYear()}/${String(start.getUTCMonth() + 1).padStart(2, '0')}`);
      const end = new Date(weekEnd.getTime() - 1);
      months.add(`${end.getUTCFullYear()}/${String(end.getUTCMonth() + 1).padStart(2, '0')}`);

      const monthUrls = Array.from(months);
      const startMs = weekStart.getTime();
      const endMs = weekEnd.getTime();

      await Promise.all(
        unlinkedMembers.map(async (m) => {
          try {
            let games: any[] = [];
            for (const ym of monthUrls) {
              const url = `https://api.chess.com/pub/player/${m.username.toLowerCase()}/games/${ym}`;
              try {
                const monthData = await chesscomClient.getMonthlyGames(url);
                if (monthData?.games) {
                  games = games.concat(monthData.games);
                }
              } catch (err) {}
            }

            const weekGames = games.filter((g) => {
              const t = g.end_time * 1000;
              return t >= startMs && t < endMs;
            });

            for (const g of weekGames) {
              const uname = m.username.toLowerCase();
              const isWhite = g.white.username.toLowerCase() === uname;
              const playerObj = isWhite ? g.white : g.black;
              const oppObj = isWhite ? g.black : g.white;
              const res = CHESSCOM_RESULT_MAP[playerObj.result] || 'draw';

              playerStats[uname]!.gamesPlayed++;
              if (res === 'draw') playerStats[uname]!.draws++;

              let totalMoves = null;
              if (g.pgn) {
                const moveMatch = g.pgn.match(/\d+\.\s/g);
                if (moveMatch) totalMoves = moveMatch.length;
              }

              allGames.push({
                username: m.username,
                result: res,
                playerRating: playerObj.rating,
                opponentRating: oppObj.rating,
                opponent: oppObj.username,
                totalMoves: totalMoves,
              });
            }
          } catch (e) {
            console.error('Error fetching live stats for awards', m.username, e);
          }
        })
      );
    }

    const awards: Record<string, any> = {};

    // 1. Giant Slayer
    const wonGames = allGames.filter(g => g.result === 'win' && g.opponentRating && g.playerRating);
    if (wonGames.length > 0) {
      const giantSlayer = wonGames.reduce((prev, curr) => {
        const currDiff = curr.opponentRating - curr.playerRating;
        const prevDiff = prev.opponentRating - prev.playerRating;
        return currDiff > prevDiff ? curr : prev;
      });
      const diff = giantSlayer.opponentRating - giantSlayer.playerRating;
      if (diff > 50) {
        awards.giantSlayer = {
          username: giantSlayer.username,
          description: `Defeated a ${giantSlayer.opponentRating} rated player (rating diff +${diff})`,
        };
      }
    }

    // 2. The Sniper (Shortest Win)
    const wonGamesWithMoves = wonGames.filter(g => g.totalMoves && g.totalMoves > 2);
    if (wonGamesWithMoves.length > 0) {
      const sniper = wonGamesWithMoves.reduce((prev, curr) => curr.totalMoves < prev.totalMoves ? curr : prev);
      awards.sniper = {
        username: sniper.username,
        description: `Won a game in just ${sniper.totalMoves} moves`,
      };
    }

    // 3. The Grinder (Longest Win)
    if (wonGamesWithMoves.length > 0) {
      const grinder = wonGamesWithMoves.reduce((prev, curr) => curr.totalMoves > prev.totalMoves ? curr : prev);
      awards.grinder = {
        username: grinder.username,
        description: `Won a marathon game lasting ${grinder.totalMoves} moves`,
      };
    }

    // 4. The Pacifist (Highest draw rate)
    const eligiblePacifists = Object.values(playerStats).filter(p => p.gamesPlayed >= 5);
    if (eligiblePacifists.length > 0) {
      const pacifist = eligiblePacifists.reduce((prev, curr) => {
        const currRate = curr.draws / curr.gamesPlayed;
        const prevRate = prev.draws / prev.gamesPlayed;
        return currRate > prevRate ? curr : prev;
      });
      const rate = Math.round((pacifist.draws / pacifist.gamesPlayed) * 100);
      if (rate >= 15) {
        awards.pacifist = {
          username: pacifist.username,
          description: `Highest draw rate in the group (${rate}%)`,
        };
      }
    }

  const result = {
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    awards,
  };

  if (forceSync) {
    try {
      const redis = getRedis();
      await redis.setex(cacheKey, 86400 * 30, JSON.stringify(result));
    } catch (e) {}
  }

  return NextResponse.json(result);
}
