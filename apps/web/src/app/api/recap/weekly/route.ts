import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

function getWeekBounds(weekParam: string | null) {
  let weekStart: Date;
  if (weekParam) {
    weekStart = new Date(weekParam + 'T00:00:00Z');
  } else {
    weekStart = new Date();
    const day = weekStart.getUTCDay();
    weekStart.setUTCDate(weekStart.getUTCDate() + (day === 0 ? -6 : 1 - day));
    weekStart.setUTCHours(0, 0, 0, 0);
  }
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const prevStart = new Date(weekStart);
  prevStart.setUTCDate(prevStart.getUTCDate() - 7);
  return { weekStart, weekEnd, prevStart };
}

type RawGame = {
  id: string; result: 'win' | 'draw' | 'loss'; time_class: string;
  player_rating: number; end_time: string; opening_name: string | null; eco: string | null;
};

function weekStats(games: RawGame[]) {
  const wins = games.filter((g) => g.result === 'win').length;
  const losses = games.filter((g) => g.result === 'loss').length;
  const draws = games.filter((g) => g.result === 'draw').length;
  const winRate = games.length ? Math.round((wins / games.length) * 100) : null;
  const ratingStart = games[0]?.player_rating ?? null;
  const ratingEnd = games[games.length - 1]?.player_rating ?? null;
  const ratingDelta = ratingStart !== null && ratingEnd !== null ? ratingEnd - ratingStart : null;

  // Top opening
  const openingMap: Record<string, number> = {};
  for (const g of games) {
    const key = g.opening_name || g.eco || 'Unknown';
    openingMap[key] = (openingMap[key] ?? 0) + 1;
  }
  const topOpening = Object.entries(openingMap).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // Max consecutive losses
  let maxConsec = 0, consec = 0;
  for (const g of games) {
    if (g.result === 'loss') { consec++; maxConsec = Math.max(maxConsec, consec); }
    else consec = 0;
  }

  // By time class
  const byClass: Record<string, { games: number; wins: number }> = {};
  for (const g of games) {
    if (!byClass[g.time_class]) byClass[g.time_class] = { games: 0, wins: 0 };
    byClass[g.time_class]!.games++;
    if (g.result === 'win') byClass[g.time_class]!.wins++;
  }

  return { wins, losses, draws, winRate, ratingStart, ratingEnd, ratingDelta, topOpening, maxConsec, byClass };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const { searchParams } = new URL(req.url);
  const { weekStart, weekEnd, prevStart } = getWeekBounds(searchParams.get('week'));

  // Current week games
  const weekRows = await db.execute(sql`
    SELECT id, result, time_class, player_rating, end_time, opening_name, eco
    FROM games
    WHERE user_id = ${userId}
      AND end_time >= ${weekStart.toISOString()}
      AND end_time <  ${weekEnd.toISOString()}
    ORDER BY end_time ASC
  `);

  // Previous week games
  const prevRows = await db.execute(sql`
    SELECT id, result, time_class, player_rating, end_time
    FROM games
    WHERE user_id = ${userId}
      AND end_time >= ${prevStart.toISOString()}
      AND end_time <  ${weekStart.toISOString()}
    ORDER BY end_time ASC
  `);

  // Biggest blunder of the week
  const blunderRows = await db.execute(sql`
    SELECT atp.played_move_uci, atp.best_move_uci, atp.swing_cp, atp.ply,
           g.opening_name, g.end_time, g.result
    FROM analysis_turning_points atp
    JOIN games g ON g.id = atp.game_id
    WHERE g.user_id  = ${userId}
      AND g.end_time >= ${weekStart.toISOString()}
      AND g.end_time <  ${weekEnd.toISOString()}
      AND atp.category = 'blunder'
    ORDER BY atp.swing_cp DESC
    LIMIT 1
  `);

  // Best performance of the week
  const bestRows = await db.execute(sql`
    SELECT atp.played_move_uci, atp.best_move_uci, atp.swing_cp, atp.ply,
           g.opening_name, g.end_time
    FROM analysis_turning_points atp
    JOIN games g ON g.id = atp.game_id
    WHERE g.user_id  = ${userId}
      AND g.end_time >= ${weekStart.toISOString()}
      AND g.end_time <  ${weekEnd.toISOString()}
      AND atp.category IN ('best', 'excellent')
    ORDER BY atp.swing_cp ASC
    LIMIT 1
  `);

  const weekGames = weekRows as unknown as RawGame[];
  const prevGames = prevRows as unknown as RawGame[];
  const current = weekStats(weekGames);
  const previous = weekStats(prevGames);

  // Generate weekly summary notes
  const notes: string[] = [];
  if (weekGames.length === 0) {
    notes.push('No games played this week yet.');
  } else {
    if (current.winRate !== null && previous.winRate !== null) {
      const delta = current.winRate - previous.winRate;
      if (delta > 5) notes.push(`Win rate improved by ${delta}% vs last week — great week!`);
      else if (delta < -5) notes.push(`Win rate dropped ${Math.abs(delta)}% vs last week — analyse your blunders.`);
      else notes.push(`Consistent performance: ${current.winRate}% win rate (±${Math.abs(delta)}% vs last week).`);
    }
    if (current.maxConsec >= 3) {
      notes.push(`You hit ${current.maxConsec} losses in a row this week — consider stopping earlier when on tilt.`);
    }
    if (current.topOpening) {
      notes.push(`Most played opening this week: ${current.topOpening}.`);
    }
    if (current.ratingDelta !== null) {
      if (current.ratingDelta > 0) notes.push(`Rating gained: +${current.ratingDelta} this week.`);
      else if (current.ratingDelta < 0) notes.push(`Rating lost: ${current.ratingDelta} this week.`);
    }
  }

  return NextResponse.json({
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    gamesPlayed: weekGames.length,
    ...current,
    previousWeek: {
      gamesPlayed: prevGames.length,
      winRate: previous.winRate,
      ratingDelta: previous.ratingDelta,
    },
    biggestBlunder: (blunderRows as unknown as Record<string, unknown>[])[0] ?? null,
    bestMoment: (bestRows as unknown as Record<string, unknown>[])[0] ?? null,
    notes,
  });
}
