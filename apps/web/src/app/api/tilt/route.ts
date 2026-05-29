import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

// ─── Raw game row from DB ─────────────────────────────────────────────────────

interface RawGame {
  id: string;
  end_time: string;
  result: 'win' | 'draw' | 'loss';
  time_class: string;
  player_rating: number;
  color: string;
}

// ─── Session detection ────────────────────────────────────────────────────────

const SESSION_GAP_MS = 25 * 60 * 1000; // 25 minutes

interface Session {
  startedAt: string;
  endedAt: string;
  gamesCount: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  ratingChange: number;
  durationMin: number;
  games: RawGame[];
}

function computeSessions(games: RawGame[]): Session[] {
  if (!games.length) return [];

  const sessions: Session[] = [];
  let bucket: RawGame[] = [games[0]!];

  for (let i = 1; i < games.length; i++) {
    const prev = new Date(games[i - 1]!.end_time).getTime();
    const curr = new Date(games[i]!.end_time).getTime();
    if (curr - prev > SESSION_GAP_MS) {
      sessions.push(buildSession(bucket));
      bucket = [];
    }
    bucket.push(games[i]!);
  }
  if (bucket.length) sessions.push(buildSession(bucket));

  return sessions.reverse(); // most recent first
}

function buildSession(games: RawGame[]): Session {
  const wins = games.filter((g) => g.result === 'win').length;
  const losses = games.filter((g) => g.result === 'loss').length;
  const draws = games.filter((g) => g.result === 'draw').length;
  const ratingStart = games[0]!.player_rating;
  const ratingEnd = games[games.length - 1]!.player_rating;
  const durationMin = Math.round(
    (new Date(games[games.length - 1]!.end_time).getTime() -
      new Date(games[0]!.end_time).getTime()) /
      60_000
  );
  return {
    startedAt: games[0]!.end_time,
    endedAt: games[games.length - 1]!.end_time,
    gamesCount: games.length,
    wins,
    losses,
    draws,
    winRate: Math.round((wins / games.length) * 100),
    ratingChange: ratingEnd - ratingStart,
    durationMin,
    games,
  };
}

// ─── Consecutive-loss tilt ────────────────────────────────────────────────────

interface ConsecLossStat {
  afterNLosses: number; // 0, 1, 2, 3, 4 (4 = 4+)
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

function computeConsecutiveLossStats(games: RawGame[]): ConsecLossStat[] {
  const buckets: Record<number, { games: number; wins: number }> = {};
  for (let i = 0; i <= 4; i++) buckets[i] = { games: 0, wins: 0 };

  let consec = 0;
  for (const g of games) {
    const key = Math.min(consec, 4);
    buckets[key]!.games++;
    if (g.result === 'win') {
      buckets[key]!.wins++;
      consec = 0;
    } else if (g.result === 'loss') {
      consec++;
    } else {
      consec = 0; // draw resets tilt
    }
  }

  const labels: string[] = ['Fresh start', 'After 1 loss', 'After 2 losses', 'After 3 losses', 'After 4+ losses'];
  return Object.entries(buckets).map(([k, v]) => ({
    afterNLosses: Number(k),
    label: labels[Number(k)] ?? String(k),
    games: v.games,
    wins: v.wins,
    winRate: v.games > 0 ? Math.round((v.wins / v.games) * 100) : 0,
  }));
}

// ─── Session-position fatigue ─────────────────────────────────────────────────

interface SessionPositionStat {
  position: number; // 1, 2, 3, 4, 5+
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

function computeSessionPositionStats(sessions: Session[]): SessionPositionStat[] {
  const buckets: Record<number, { games: number; wins: number }> = {};
  for (let i = 1; i <= 5; i++) buckets[i] = { games: 0, wins: 0 };

  for (const s of sessions) {
    s.games.forEach((g, idx) => {
      const pos = Math.min(idx + 1, 5);
      buckets[pos]!.games++;
      if (g.result === 'win') buckets[pos]!.wins++;
    });
  }

  const labels: string[] = ['Game 1', 'Game 2', 'Game 3', 'Game 4', 'Game 5+'];
  return Object.entries(buckets).map(([k, v]) => ({
    position: Number(k),
    label: labels[Number(k) - 1] ?? String(k),
    games: v.games,
    wins: v.wins,
    winRate: v.games > 0 ? Math.round((v.wins / v.games) * 100) : 0,
  }));
}

// ─── Hourly / day-of-week stats ───────────────────────────────────────────────

interface HourlyStat {
  hour: number;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

interface DayStat {
  day: number; // 0=Mon … 6=Sun
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

function computeHourlyStats(games: RawGame[]): HourlyStat[] {
  const buckets: Record<number, { games: number; wins: number }> = {};
  for (let h = 0; h < 24; h++) buckets[h] = { games: 0, wins: 0 };

  for (const g of games) {
    const h = new Date(g.end_time).getUTCHours();
    buckets[h]!.games++;
    if (g.result === 'win') buckets[h]!.wins++;
  }

  return Object.entries(buckets).map(([k, v]) => ({
    hour: Number(k),
    label: `${String(Number(k)).padStart(2, '0')}:00`,
    games: v.games,
    wins: v.wins,
    winRate: v.games > 0 ? Math.round((v.wins / v.games) * 100) : 0,
  }));
}

function computeDayStats(games: RawGame[]): DayStat[] {
  const dayLabels: string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const buckets: Record<number, { games: number; wins: number }> = {};
  for (let d = 0; d < 7; d++) buckets[d] = { games: 0, wins: 0 };

  for (const g of games) {
    // getUTCDay(): 0=Sun … 6=Sat → convert to Mon=0
    const utcDay = new Date(g.end_time).getUTCDay();
    const d = utcDay === 0 ? 6 : utcDay - 1;
    buckets[d]!.games++;
    if (g.result === 'win') buckets[d]!.wins++;
  }

  return Object.entries(buckets).map(([k, v]) => ({
    day: Number(k),
    label: dayLabels[Number(k)] ?? String(k),
    games: v.games,
    wins: v.wins,
    winRate: v.games > 0 ? Math.round((v.wins / v.games) * 100) : 0,
  }));
}

// ─── Recommendations ──────────────────────────────────────────────────────────

interface Recommendation {
  icon: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'danger';
}

function generateRecommendations(data: {
  consecutiveLossStats: ConsecLossStat[];
  sessionPositionStats: SessionPositionStat[];
  hourlyStats: HourlyStat[];
  dayStats: DayStat[];
}): Recommendation[] {
  const recs: Recommendation[] = [];
  const { consecutiveLossStats, sessionPositionStats, hourlyStats, dayStats } = data;

  // Tilt rule
  const fresh = consecutiveLossStats.find((s) => s.afterNLosses === 0);
  const after2 = consecutiveLossStats.find((s) => s.afterNLosses === 2);
  const after3 = consecutiveLossStats.find((s) => s.afterNLosses === 3);

  if (fresh && after2 && after2.games >= 5 && after2.winRate < fresh.winRate - 15) {
    const drop = fresh.winRate - after2.winRate;
    recs.push({
      icon: '🛑',
      title: 'Stop after 2 consecutive losses',
      body: `Your win rate drops by ${drop}% after 2 losses in a row (${fresh.winRate}% fresh → ${after2.winRate}% tilted). Take a 10-minute break before continuing.`,
      severity: drop > 25 ? 'danger' : 'warning',
    });
  } else if (fresh && after3 && after3.games >= 3 && after3.winRate < fresh.winRate - 10) {
    recs.push({
      icon: '⚠️',
      title: 'Watch out after 3 consecutive losses',
      body: `Performance drops from ${fresh.winRate}% to ${after3.winRate}% after 3 losses. Consider a short break.`,
      severity: 'warning',
    });
  }

  // Session fatigue rule
  const game1 = sessionPositionStats.find((s) => s.position === 1);
  const game5 = sessionPositionStats.find((s) => s.position === 5);
  if (game1 && game5 && game5.games >= 10 && game5.winRate < game1.winRate - 10) {
    recs.push({
      icon: '⏱️',
      title: 'Fatigue sets in after game 4',
      body: `You win ${game1.winRate}% of session openers but only ${game5.winRate}% of games 5+. Keep sessions to 4 games for best results.`,
      severity: 'warning',
    });
  }

  // Best hour
  const activeHours = hourlyStats.filter((h) => h.games >= 5);
  if (activeHours.length >= 3) {
    const best = activeHours.reduce((a, b) => (b.winRate > a.winRate ? b : a));
    const worst = activeHours.reduce((a, b) => (b.winRate < a.winRate ? b : a));
    if (best.winRate - worst.winRate >= 15) {
      recs.push({
        icon: '🕐',
        title: `Play more at ${best.label}`,
        body: `Your best hour is ${best.label} (${best.winRate}% win rate, ${best.games} games). Avoid ${worst.label} (${worst.winRate}% win rate).`,
        severity: 'info',
      });
    }
  }

  // Best day
  const activeDays = dayStats.filter((d) => d.games >= 5);
  if (activeDays.length >= 3) {
    const best = activeDays.reduce((a, b) => (b.winRate > a.winRate ? b : a));
    const worst = activeDays.reduce((a, b) => (b.winRate < a.winRate ? b : a));
    if (best.winRate - worst.winRate >= 15) {
      recs.push({
        icon: '📅',
        title: `${best.label} is your strongest day`,
        body: `You win ${best.winRate}% on ${best.label}s vs ${worst.winRate}% on ${worst.label}s. Schedule serious games accordingly.`,
        severity: 'info',
      });
    }
  }

  if (recs.length === 0) {
    recs.push({
      icon: '✅',
      title: 'Consistent performance',
      body: 'No major tilt patterns detected. Keep playing and tracking to get personalised recommendations.',
      severity: 'info',
    });
  }

  return recs;
}

// ─── Route handler ─────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const VALID_TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily'] as const;
  const { searchParams } = new URL(req.url);
  const timeClassParam = searchParams.get('timeClass');
  if (timeClassParam && !(VALID_TIME_CLASSES as readonly string[]).includes(timeClassParam)) {
    return NextResponse.json({ error: `Invalid timeClass. Allowed: ${VALID_TIME_CLASSES.join(', ')}` }, { status: 400 });
  }
  const timeClass = timeClassParam ?? null;
  const userId = session.user.id;

  const cacheKey = `tilt:${userId}:${timeClass ?? 'all'}`;
  const result = await getCached(cacheKey, 3600, async () => {
    const rows = await db.execute(sql`
      SELECT id, end_time, result, time_class, player_rating, color
      FROM games
      WHERE user_id = ${userId}
        ${timeClass ? sql`AND time_class = ${timeClass}` : sql``}
      ORDER BY end_time ASC
    `);

    const games = rows as unknown as RawGame[];

    if (games.length === 0) {
      return {
        totalGames: 0,
        sessions: [],
        consecutiveLossStats: [],
        sessionPositionStats: [],
        hourlyStats: [],
        dayStats: [],
        recommendations: [],
      };
    }

    const sessions = computeSessions(games);
    const consecutiveLossStats = computeConsecutiveLossStats(games);
    const sessionPositionStats = computeSessionPositionStats(sessions);
    const hourlyStats = computeHourlyStats(games);
    const dayStats = computeDayStats(games);

    const recommendations = generateRecommendations({
      consecutiveLossStats,
      sessionPositionStats,
      hourlyStats,
      dayStats,
    });

    const recentSessions = sessions.slice(0, 30).map(({ games: _g, ...s }) => s);
    const avgSessionLength =
      sessions.length > 0
        ? Math.round(sessions.reduce((a, s) => a + s.gamesCount, 0) / sessions.length)
        : 0;
    const longestSession = sessions.reduce((a, s) => (s.gamesCount > a ? s.gamesCount : a), 0);

    return {
      totalGames: games.length,
      totalSessions: sessions.length,
      avgSessionLength,
      longestSession,
      sessions: recentSessions,
      consecutiveLossStats,
      sessionPositionStats,
      hourlyStats,
      dayStats,
      recommendations,
    };
  });

  return NextResponse.json(result);
}
