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
    const cacheKey = `dashboard:breakdowns:${userId}:${params.toString()}`;
    return NextResponse.json(await getCached(cacheKey, 300, () => computeBreakdowns(userId, params)));
  } catch (err) {
    console.error('Dashboard breakdowns error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function computeBreakdowns(userId: string, params: URLSearchParams) {
    const conditions = [eq(games.userId, userId)];
    const timeClass = params.get('timeClass');
    if (timeClass) conditions.push(eq(games.timeClass, timeClass as 'bullet' | 'blitz' | 'rapid' | 'daily'));
    const dateFrom = params.get('dateFrom');
    if (dateFrom) conditions.push(gte(games.endTime, new Date(dateFrom)));
    const dateTo = params.get('dateTo');
    if (dateTo) conditions.push(lte(games.endTime, new Date(dateTo)));

    const where = and(...conditions);

    // Four independent aggregations — run in parallel.
    const byColorQ = db
      .select({
        color: games.color,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(games)
      .where(where)
      .groupBy(games.color);

    // By time class
    const byTimeClassQ = db
      .select({
        timeClass: games.timeClass,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
        avgRating: sql<number>`round(avg(player_rating))::int`,
      })
      .from(games)
      .where(and(eq(games.userId, userId)))
      .groupBy(games.timeClass)
      .orderBy(sql`count(*) desc`);

    // By opponent rating band (200-point buckets)
    const byOpponentBandQ = db
      .select({
        band: sql<string>`((opponent_rating / 200) * 200)::text || '-' || (((opponent_rating / 200) * 200) + 199)::text`,
        bandMin: sql<number>`(opponent_rating / 200) * 200`,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(games)
      .where(where)
      .groupBy(sql`(opponent_rating / 200) * 200`)
      .orderBy(sql`(opponent_rating / 200) * 200`);

    // Top openings (by frequency, min 3 games)
    const topOpeningsQ = db
      .select({
        openingName: games.openingName,
        eco: games.eco,
        color: games.color,
        wins: sql<number>`count(*) filter (where result = 'win')::int`,
        draws: sql<number>`count(*) filter (where result = 'draw')::int`,
        losses: sql<number>`count(*) filter (where result = 'loss')::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(games)
      .where(and(where, sql`opening_name is not null`))
      .groupBy(games.openingName, games.eco, games.color)
      .orderBy(sql`count(*) desc`)
      .limit(10);

    const [byColor, byTimeClass, byOpponentBand, topOpenings] = await Promise.all([
      byColorQ,
      byTimeClassQ,
      byOpponentBandQ,
      topOpeningsQ,
    ]);

    return {
      byColor: byColor.map((c) => ({
        ...c,
        winRate: c.total > 0 ? Math.round((c.wins / c.total) * 100) : 0,
      })),
      byTimeClass: byTimeClass.map((t) => ({
        ...t,
        winRate: t.total > 0 ? Math.round((t.wins / t.total) * 100) : 0,
      })),
      byOpponentBand: byOpponentBand.map((b) => ({
        ...b,
        winRate: b.total > 0 ? Math.round((b.wins / b.total) * 100) : 0,
      })),
      topOpenings: topOpenings.map((o) => ({
        ...o,
        winRate: o.total > 0 ? Math.round((o.wins / o.total) * 100) : 0,
      })),
    };
}
