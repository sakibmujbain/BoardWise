import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, gte, lte, sql } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const params = request.nextUrl.searchParams;
    const userId = session.user.id;
    const cacheKey = `dashboard:trends:${userId}:${params.toString()}`;
    const cached = await getCached(cacheKey, 300, () => computeTrends(userId, params));
    return NextResponse.json(cached);
  } catch (err) {
    console.error('Dashboard trends error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function computeTrends(userId: string, params: URLSearchParams) {

    const conditions = [eq(games.userId, userId)];
    const timeClass = params.get('timeClass');
    if (timeClass) conditions.push(eq(games.timeClass, timeClass as 'bullet' | 'blitz' | 'rapid' | 'daily'));
    const dateFrom = params.get('dateFrom');
    if (dateFrom) conditions.push(gte(games.endTime, new Date(dateFrom)));
    const dateTo = params.get('dateTo');
    if (dateTo) conditions.push(lte(games.endTime, new Date(dateTo)));

    const where = and(...conditions);

    // Win rate by week
    const weeklyStatsQ = db
      .select({
        week: sql<string>`date_trunc('week', end_time)::date::text`,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
        avgRating: sql<number>`round(avg(player_rating))::int`,
        minRating: sql<number>`min(player_rating)::int`,
        maxRating: sql<number>`max(player_rating)::int`,
      })
      .from(games)
      .where(where)
      .groupBy(sql`date_trunc('week', end_time)`)
      .orderBy(sql`date_trunc('week', end_time)`);

    // Win rate by month (for longer ranges)
    const monthlyStatsQ = db
      .select({
        month: sql<string>`date_trunc('month', end_time)::date::text`,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
        avgRating: sql<number>`round(avg(player_rating))::int`,
      })
      .from(games)
      .where(where)
      .groupBy(sql`date_trunc('month', end_time)`)
      .orderBy(sql`date_trunc('month', end_time)`);

    // Longest win/loss streak
    const allResultsQ = db
      .select({ result: games.result })
      .from(games)
      .where(where)
      .orderBy(games.endTime);

    // Three independent queries — run in parallel.
    const [weeklyStats, monthlyStats, allResults] = await Promise.all([
      weeklyStatsQ,
      monthlyStatsQ,
      allResultsQ,
    ]);

    let longestWinStreak = 0;
    let longestLossStreak = 0;
    let curWin = 0;
    let curLoss = 0;

    for (const g of allResults) {
      if (g.result === 'win') {
        curWin++;
        curLoss = 0;
        longestWinStreak = Math.max(longestWinStreak, curWin);
      } else if (g.result === 'loss') {
        curLoss++;
        curWin = 0;
        longestLossStreak = Math.max(longestLossStreak, curLoss);
      } else {
        curWin = 0;
        curLoss = 0;
      }
    }

    return {
      weekly: weeklyStats.map((w) => ({
        ...w,
        winRate: w.total > 0 ? Math.round((w.wins / w.total) * 100) : 0,
      })),
      monthly: monthlyStats.map((m) => ({
        ...m,
        winRate: m.total > 0 ? Math.round((m.wins / m.total) * 100) : 0,
      })),
      streaks: { longestWin: longestWinStreak, longestLoss: longestLossStreak },
    };
}
