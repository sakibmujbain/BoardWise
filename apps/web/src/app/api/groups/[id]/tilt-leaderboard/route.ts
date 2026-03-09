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

const SESSION_GAP_MS = 25 * 60 * 1000; // 25 minutes

interface MemberTiltStats {
  memberId: string;
  username: string;
  platform: string;
  gamesPlayed: number;
  ironMindGames: number;
  ironMindWins: number;
  ironMindRating: number | null;
  biggestTiltDrop: number;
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
  const cacheKey = `group:${groupId}:tilt:${weekParamStr}`;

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

  // Get members
  const membersRes = await db.execute(sql`
    SELECT gm.id as member_id, gm.username, gm.platform, ca.user_id as linked_user_id
    FROM group_members gm
    LEFT JOIN chess_accounts ca ON lower(ca.username) = lower(gm.username) AND ca.platform = gm.platform
    WHERE gm.group_id = ${groupId}
  `);

  const members = membersRes as unknown as Array<{ member_id: string; username: string; platform: string; linked_user_id: string | null }>;
  
  const stats: Record<string, MemberTiltStats> = {};
  for (const m of members) {
    stats[m.username.toLowerCase()] = {
      memberId: m.member_id,
      username: m.username,
      platform: m.platform,
      gamesPlayed: 0,
      ironMindGames: 0,
      ironMindWins: 0,
      ironMindRating: null,
      biggestTiltDrop: 0,
    };
  }

  // Get games for linked users from DB
  const linkedMembers = members.filter(m => m.linked_user_id);
  if (linkedMembers.length > 0) {
    const userIds = linkedMembers.map(m => m.linked_user_id);
    const dbGamesRes = await db.execute(sql`
      SELECT g.user_id, g.end_time, g.result, g.player_rating, ca.username
      FROM games g
      JOIN chess_accounts ca ON g.user_id = ca.user_id
      WHERE g.user_id IN ${sql`(${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`}
        AND g.end_time >= ${weekStart.toISOString()}
        AND g.end_time < ${weekEnd.toISOString()}
      ORDER BY g.user_id, g.end_time ASC
    `);
    
    const dbGames = dbGamesRes as unknown as Array<{ user_id: string; end_time: string | Date; result: string; player_rating: number; username: string }>;
    
    // Group games by username
    const gamesByUser: Record<string, any[]> = {};
    for (const g of dbGames) {
      const uname = g.username.toLowerCase();
      if (!gamesByUser[uname]) gamesByUser[uname] = [];
      gamesByUser[uname].push({
        endTime: new Date(g.end_time).getTime(),
        result: g.result,
        rating: g.player_rating,
      });
    }

      for (const uname in gamesByUser) {
        if (stats[uname] && gamesByUser[uname]) {
          processGamesForTilt(stats[uname], gamesByUser[uname]);
        }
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
            }).sort((a, b) => a.end_time - b.end_time);

            if (weekGames.length > 0) {
              const normalizedGames = weekGames.map(g => {
                const isWhite = g.white.username.toLowerCase() === m.username.toLowerCase();
                const playerObj = isWhite ? g.white : g.black;
                return {
                  endTime: g.end_time * 1000,
                  result: CHESSCOM_RESULT_MAP[playerObj.result] || 'draw',
                  rating: playerObj.rating,
                };
              });
              const unameLower = m.username.toLowerCase();
              if (stats[unameLower]) {
                processGamesForTilt(stats[unameLower], normalizedGames);
              }
            }
          } catch (e) {
            console.error('Error fetching live stats for', m.username, e);
          }
        })
      );
    }

    function processGamesForTilt(statObj: MemberTiltStats, games: any[]) {
      if (!games || games.length === 0) return;
      
      statObj.gamesPlayed += games.length;

      let currentSession: any[] = [];
      let biggestDrop = 0;

      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        
        // Iron mind: game immediately after a loss
        if (i > 0) {
          const prevGame = games[i - 1];
          if (prevGame.result === 'loss' && (g.endTime - prevGame.endTime) <= SESSION_GAP_MS) {
            statObj.ironMindGames++;
            if (g.result === 'win') statObj.ironMindWins++;
          }
        }

        // Session logic
        if (currentSession.length > 0) {
          const prevTime = currentSession[currentSession.length - 1].endTime;
          if (g.endTime - prevTime > SESSION_GAP_MS) {
            // close session
            const startRating = currentSession[0].rating;
            const endRating = currentSession[currentSession.length - 1].rating;
            const drop = startRating - endRating;
            if (drop > biggestDrop) biggestDrop = drop;
            currentSession = [];
          }
        }
        currentSession.push(g);
      }
      
      if (currentSession.length > 0) {
        const startRating = currentSession[0].rating;
        const endRating = currentSession[currentSession.length - 1].rating;
        const drop = startRating - endRating;
        if (drop > biggestDrop) biggestDrop = drop;
      }

      if (biggestDrop > statObj.biggestTiltDrop) {
        statObj.biggestTiltDrop = biggestDrop;
      }

      if (statObj.ironMindGames > 0) {
        statObj.ironMindRating = Math.round((statObj.ironMindWins / statObj.ironMindGames) * 100);
      }
    }

    const entries = Object.values(stats);
    
    // Rank Iron Mind (higher is better, fallback to games played)
    const ironMindEntries = [...entries]
      .filter(e => e.ironMindGames >= 3)
      .sort((a, b) => (b.ironMindRating ?? 0) - (a.ironMindRating ?? 0));

    // Rank Biggest Tilter (higher drop is better for the meme)
    const tilterEntries = [...entries]
      .filter(e => e.biggestTiltDrop > 0)
      .sort((a, b) => b.biggestTiltDrop - a.biggestTiltDrop);

    const result = {
      weekStart: weekStart.toISOString(),
      weekEnd: weekEnd.toISOString(),
      entries,
      ironMindLeaderboard: ironMindEntries,
      tilterLeaderboard: tilterEntries,
    };

    if (forceSync) {
      try {
        const redis = getRedis();
        await redis.setex(cacheKey, 86400 * 30, JSON.stringify(result));
      } catch (e) {}
    }

    return NextResponse.json(result);
}
