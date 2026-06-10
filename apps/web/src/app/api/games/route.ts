import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, gte, lte, desc, sql, SQL } from 'drizzle-orm';

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const params = request.nextUrl.searchParams;

    const page = Math.max(1, parseInt(params.get('page') || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(params.get('pageSize') || '20', 10)));
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [eq(games.userId, session.user.id)];

    const timeClass = params.get('timeClass');
    if (timeClass && ['bullet', 'blitz', 'rapid', 'daily'].includes(timeClass)) {
      conditions.push(eq(games.timeClass, timeClass as 'bullet' | 'blitz' | 'rapid' | 'daily'));
    }

    const rated = params.get('rated');
    if (rated === 'true') conditions.push(eq(games.rated, true));
    if (rated === 'false') conditions.push(eq(games.rated, false));

    const color = params.get('color');
    if (color && ['white', 'black'].includes(color)) {
      conditions.push(eq(games.color, color as 'white' | 'black'));
    }

    const result = params.get('result');
    if (result && ['win', 'draw', 'loss'].includes(result)) {
      conditions.push(eq(games.result, result as 'win' | 'draw' | 'loss'));
    }

    const dateFrom = params.get('dateFrom');
    if (dateFrom) conditions.push(gte(games.endTime, new Date(dateFrom)));

    const dateTo = params.get('dateTo');
    if (dateTo) conditions.push(lte(games.endTime, new Date(dateTo)));

    const opponentRatingMin = params.get('opponentRatingMin');
    if (opponentRatingMin) conditions.push(gte(games.opponentRating, parseInt(opponentRatingMin, 10)));

    const opponentRatingMax = params.get('opponentRatingMax');
    if (opponentRatingMax) conditions.push(lte(games.opponentRating, parseInt(opponentRatingMax, 10)));

    const eco = params.get('eco');
    if (eco) conditions.push(eq(games.eco, eco));

    const where = and(...conditions);

    // Count and page query are independent — run in parallel.
    const countQ = db
      .select({ count: sql<number>`count(*)::int` })
      .from(games)
      .where(where);

    const itemsQ = db
      .select({
        id: games.id,
        platformGameId: games.platformGameId,
        gameUrl: games.gameUrl,
        endTime: games.endTime,
        timeClass: games.timeClass,
        timeControl: games.timeControl,
        rated: games.rated,
        color: games.color,
        result: games.result,
        opponent: games.opponent,
        playerRating: games.playerRating,
        opponentRating: games.opponentRating,
        eco: games.eco,
        openingName: games.openingName,
        totalMoves: games.totalMoves,
      })
      .from(games)
      .where(where)
      .orderBy(desc(games.endTime))
      .limit(pageSize)
      .offset(offset);

    const [[countResult], items] = await Promise.all([countQ, itemsQ]);
    const total = countResult?.count ?? 0;

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    console.error('Games list error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
