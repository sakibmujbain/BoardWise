import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, gte, lte, desc, sql, SQL } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

function buildConditions(userId: string, params: URLSearchParams): SQL[] {
  const conditions: SQL[] = [eq(games.userId, userId)];
  const timeClass = params.get('timeClass');
  if (timeClass) conditions.push(eq(games.timeClass, timeClass as 'bullet' | 'blitz' | 'rapid' | 'daily'));
  const dateFrom = params.get('dateFrom');
  if (dateFrom) conditions.push(gte(games.endTime, new Date(dateFrom)));
  const dateTo = params.get('dateTo');
  if (dateTo) conditions.push(lte(games.endTime, new Date(dateTo)));
  return conditions;
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const params = request.nextUrl.searchParams;
    const userId = session.user.id;
    const cacheKey = `dashboard:overview:${userId}:${params.toString()}`;
    const cached = await getCached(cacheKey, 300, () => computeOverview(userId, params));
    return NextResponse.json(cached);
  } catch (err) {
    console.error('Dashboard overview error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function computeOverview(userId: string, params: URLSearchParams) {
    const where = and(...buildConditions(userId, params));

    // All five reads are independent — run them in one parallel batch instead
    // of eight sequential round-trips.
    const [resultCounts, latestRatings, [firstGame], [lastGame], recentGames] =
      await Promise.all([
        // W/D/L counts
        db
          .select({
            result: games.result,
            count: sql<number>`count(*)::int`,
          })
          .from(games)
          .where(where)
          .groupBy(games.result),

        // Latest rating per time class — one DISTINCT ON query instead of four
        db
          .selectDistinctOn([games.timeClass], {
            timeClass: games.timeClass,
            playerRating: games.playerRating,
          })
          .from(games)
          .where(eq(games.userId, userId))
          .orderBy(games.timeClass, desc(games.endTime)),

        // Rating delta over filtered period (last rating minus first rating)
        db
          .select({ playerRating: games.playerRating, timeClass: games.timeClass })
          .from(games)
          .where(where)
          .orderBy(games.endTime)
          .limit(1),

        db
          .select({ playerRating: games.playerRating, timeClass: games.timeClass })
          .from(games)
          .where(where)
          .orderBy(desc(games.endTime))
          .limit(1),

        // Recent form: last 20 games
        db
          .select({ result: games.result })
          .from(games)
          .where(eq(games.userId, userId))
          .orderBy(desc(games.endTime))
          .limit(20),
      ]);

    const wins = resultCounts.find((r) => r.result === 'win')?.count ?? 0;
    const draws = resultCounts.find((r) => r.result === 'draw')?.count ?? 0;
    const losses = resultCounts.find((r) => r.result === 'loss')?.count ?? 0;
    const totalGames = wins + draws + losses;

    const ratings: Record<string, number | null> = {
      bullet: null,
      blitz: null,
      rapid: null,
      daily: null,
    };
    for (const row of latestRatings) ratings[row.timeClass] = row.playerRating;

    const ratingDelta =
      firstGame && lastGame ? lastGame.playerRating - firstGame.playerRating : 0;

    const recentWins = recentGames.filter((g) => g.result === 'win').length;
    const recentDraws = recentGames.filter((g) => g.result === 'draw').length;
    const recentLosses = recentGames.filter((g) => g.result === 'loss').length;

    const recentGameResults = recentGames.map((g) => g.result);

    // Win/loss streak (current)
    let currentStreak = 0;
    let streakType: 'win' | 'loss' | null = null;
    for (const g of recentGames) {
      if (streakType === null) {
        if (g.result === 'win' || g.result === 'loss') {
          streakType = g.result;
          currentStreak = 1;
        }
      } else if (g.result === streakType) {
        currentStreak++;
      } else {
        break;
      }
    }

    return {
      ratings,
      totalGames,
      wins,
      draws,
      losses,
      winRate: totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0,
      ratingDelta,
      recentForm: { wins: recentWins, draws: recentDraws, losses: recentLosses },
      recentGameResults,
      currentStreak: { count: currentStreak, type: streakType },
    };
}
