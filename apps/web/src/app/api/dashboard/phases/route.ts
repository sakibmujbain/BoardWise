import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, gte, lte, isNotNull } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

// Heuristic: classify game phase winner based on total moves
// Opening: decided in ≤15 moves
// Middlegame: decided in 16–40 moves
// Endgame: decided in >40 moves
function classifyPhase(totalMoves: number): 'opening' | 'middlegame' | 'endgame' {
  if (totalMoves <= 15) return 'opening';
  if (totalMoves <= 40) return 'middlegame';
  return 'endgame';
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const params = request.nextUrl.searchParams;
    const userId = session.user.id;
    const cacheKey = `dashboard:phases:${userId}:${params.toString()}`;
    return NextResponse.json(await getCached(cacheKey, 300, () => computePhases(userId, params)));
  } catch (err) {
    console.error('Phase performance error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function computePhases(userId: string, params: URLSearchParams) {
    const conditions = [eq(games.userId, userId), isNotNull(games.totalMoves)];
    const timeClass = params.get('timeClass');
    if (timeClass) conditions.push(eq(games.timeClass, timeClass as 'bullet' | 'blitz' | 'rapid' | 'daily'));
    const dateFrom = params.get('dateFrom');
    if (dateFrom) conditions.push(gte(games.endTime, new Date(dateFrom)));
    const dateTo = params.get('dateTo');
    if (dateTo) conditions.push(lte(games.endTime, new Date(dateTo)));

    const rows = await db
      .select({ result: games.result, totalMoves: games.totalMoves })
      .from(games)
      .where(and(...conditions));

    const phases = {
      opening: { wins: 0, draws: 0, losses: 0, total: 0 },
      middlegame: { wins: 0, draws: 0, losses: 0, total: 0 },
      endgame: { wins: 0, draws: 0, losses: 0, total: 0 },
    };

    for (const row of rows) {
      if (!row.totalMoves) continue;
      const phase = classifyPhase(row.totalMoves);
      phases[phase].total++;
      if (row.result === 'win') phases[phase].wins++;
      else if (row.result === 'draw') phases[phase].draws++;
      else phases[phase].losses++;
    }

    return {
      phases: Object.entries(phases).map(([name, stats]) => ({
        name,
        ...stats,
        winRate: stats.total > 0 ? Math.round((stats.wins / stats.total) * 100) : 0,
      })),
      note: 'Phase classified by game length: opening ≤15 moves, middlegame 16–40, endgame 40+',
    };
}
