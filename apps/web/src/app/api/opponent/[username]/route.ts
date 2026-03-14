import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { chesscomClient } from '@/lib/chesscom-client';
import { getCached } from '@/lib/cache';
import { PUBAPI_BASE_URL } from '@chess/shared';
import { CHESSCOM_RESULT_MAP } from '@chess/shared';

const STAT_CACHE_TTL = 60 * 60 * 6; // 6 hours

function extractOpening(pgn?: string): string | null {
  if (!pgn) return null;
  const m = pgn.match(/\[Opening\s+"([^"]+)"\]/);
  if (m?.[1]) return m[1].split(':')[0]!.trim();
  const eco = pgn.match(/\[ECOUrl\s+"[^"]*\/([^"/]+)"\]/);
  if (eco?.[1]) {
    return eco[1]
      .replace(/-\d.*$/, '')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return null;
}

function extractTimeControl(pgn?: string): string {
  if (!pgn) return 'unknown';
  const m = pgn.match(/\[TimeControl\s+"([^"]+)"\]/);
  const tc = m?.[1] ?? '';
  if (!tc || tc === '-') return 'unknown';
  const base = parseInt(tc.split('+')[0] ?? '0', 10);
  if (base < 60) return 'bullet';
  if (base < 600) return 'blitz';
  return 'rapid';
}

async function fetchLastNGames(username: string, maxGames: number) {
  const now = new Date();
  const games: Array<{ pgn?: string; end_time?: number; white?: { username?: string }; black?: { username?: string }; time_class?: string; eco?: string }> = [];

  for (let i = 0; i < 4 && games.length < maxGames; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const url = `${PUBAPI_BASE_URL}/player/${username.toLowerCase()}/games/${ym}`;
    try {
      const data = await chesscomClient.getMonthlyGames(url);
      if (data?.games) games.push(...data.games);
    } catch {
      /* ignore missing months */
    }
  }

  return games.slice(-maxGames);
}

function buildStatSummary(
  username: string,
  games: Array<{
    pgn?: string;
    end_time?: number;
    white?: { username?: string; rating?: number; result?: string };
    black?: { username?: string; rating?: number; result?: string };
    time_class?: string;
    eco?: string;
  }>,
) {
  const uname = username.toLowerCase();

  const openingStats: Record<
    string,
    { wins: number; losses: number; draws: number; total: number; asWhite: number; asBlack: number }
  > = {};

  const tcStats: Record<string, { wins: number; losses: number; draws: number; total: number }> = {};
  const ratingHistory: Array<{ t: number; r: number }> = [];
  let timeoutLosses = 0;
  let totalLosses = 0;
  let totalWins = 0;
  let totalDraws = 0;

  const streakWinRates: Record<number, { wins: number; total: number }> = {
    0: { wins: 0, total: 0 },
    1: { wins: 0, total: 0 },
    2: { wins: 0, total: 0 },
    3: { wins: 0, total: 0 },
  };
  let streak = 0;
  let sessionGames = 0;
  let lastGameTime = 0;
  const sessionFatigue: Record<number, { wins: number; total: number }> = {};

  for (const g of games) {
    const isWhite = g.white?.username?.toLowerCase() === uname;
    const player = isWhite ? g.white : g.black;
    const rawResult = player?.result ?? '';
    const result = (CHESSCOM_RESULT_MAP as Record<string, 'win' | 'draw' | 'loss'>)[rawResult] ?? 'draw';

    const openingName = extractOpening(g.pgn) ?? (g.eco ? 'ECO ' + g.eco : null);
    if (openingName) {
      if (!openingStats[openingName]) {
        openingStats[openingName] = { wins: 0, losses: 0, draws: 0, total: 0, asWhite: 0, asBlack: 0 };
      }
      const o = openingStats[openingName]!;
      o.total++;
      if (isWhite) o.asWhite++;
      else o.asBlack++;
      if (result === 'win') o.wins++;
      else if (result === 'loss') o.losses++;
      else o.draws++;
    }

    const tc = extractTimeControl(g.pgn ?? '') ?? g.time_class ?? 'unknown';
    if (!tcStats[tc]) tcStats[tc] = { wins: 0, losses: 0, draws: 0, total: 0 };
    const t = tcStats[tc]!;
    t.total++;
    if (result === 'win') t.wins++;
    else if (result === 'loss') t.losses++;
    else t.draws++;

    const rating = player?.rating;
    if (rating != null && g.end_time) ratingHistory.push({ t: g.end_time, r: rating });

    if (result === 'loss') {
      totalLosses++;
      if (rawResult === 'timeout') timeoutLosses++;
    } else if (result === 'win') totalWins++;
    else totalDraws++;

    const bucketKey = Math.min(streak, 3) as 0 | 1 | 2 | 3;
    if (!streakWinRates[bucketKey]) streakWinRates[bucketKey] = { wins: 0, total: 0 };
    streakWinRates[bucketKey]!.total++;
    if (result === 'win') {
      streakWinRates[bucketKey]!.wins++;
      streak = 0;
    } else if (result === 'loss') {
      streak++;
    }

    const endTime = (g.end_time ?? 0) * 1000;
    if (lastGameTime > 0 && endTime - lastGameTime > 30 * 60 * 1000) sessionGames = 0;
    sessionGames++;
    lastGameTime = endTime;
    const sKey = Math.min(sessionGames, 6);
    if (!sessionFatigue[sKey]) sessionFatigue[sKey] = { wins: 0, total: 0 };
    sessionFatigue[sKey]!.total++;
    if (result === 'win') sessionFatigue[sKey]!.wins++;
  }

  const totalGames = totalWins + totalDraws + totalLosses;

  const openingsArr = Object.entries(openingStats)
    .filter(([, s]) => s.total >= 2)
    .map(([name, s]) => ({
      name,
      wins: s.wins,
      losses: s.losses,
      draws: s.draws,
      total: s.total,
      asWhite: s.asWhite,
      asBlack: s.asBlack,
      winRate: Math.round((s.wins / s.total) * 100),
    }))
    .sort((a, b) => b.total - a.total);

  const weakOpenings = [...openingsArr]
    .filter((o) => o.winRate <= 40 && o.total >= 3)
    .sort((a, b) => a.winRate - b.winRate)
    .slice(0, 5);

  const strongOpenings = [...openingsArr]
    .filter((o) => o.winRate >= 60 && o.total >= 3)
    .sort((a, b) => b.winRate - a.winRate)
    .slice(0, 5);

  const tiltData = Object.entries(streakWinRates).map(([losses, d]) => ({
    consecutiveLosses: Number(losses),
    winRate: d.total > 0 ? Math.round((d.wins / d.total) * 100) : null,
    sampleSize: d.total,
  }));

  const fatigueData = Object.entries(sessionFatigue)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([gameNum, d]) => ({
      gameInSession: Number(gameNum),
      winRate: d.total > 0 ? Math.round((d.wins / d.total) * 100) : null,
      sampleSize: d.total,
    }));

  const sortedRatings = ratingHistory.sort((a, b) => a.t - b.t);
  const ratingDelta = sortedRatings.length >= 2 ? (sortedRatings.at(-1)!.r - sortedRatings[0]!.r) : 0;
  const currentRating = sortedRatings.at(-1)?.r ?? null;
  const timeControlBreakdown = Object.entries(tcStats)
    .map(([timeControl, s]) => ({
      timeControl,
      wins: s.wins,
      losses: s.losses,
      draws: s.draws,
      total: s.total,
      winRate: Math.round((s.wins / s.total) * 100),
    }))
    .sort((a, b) => b.total - a.total);

  return {
    totalGames,
    totalWins,
    totalDraws,
    totalLosses,
    winRate: totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
    currentRating,
    ratingDelta,
    ratingHistory: sortedRatings.slice(-30).map((p) => ({ t: p.t, r: p.r })),
    timeoutLossRate: totalLosses > 0 ? Math.round((timeoutLosses / totalLosses) * 100) : 0,
    timeoutLosses,
    openings: openingsArr.slice(0, 20),
    weakOpenings,
    strongOpenings,
    tiltData,
    sessionFatigue: fatigueData,
    timeControlBreakdown,
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { username } = await params;
  const uname = username.toLowerCase();

  const player = await chesscomClient.getPlayer(uname);
  if (!player) return NextResponse.json({ error: 'Player not found on Chess.com' }, { status: 404 });

  const cacheKey = `opponent:stats:${uname}`;
  const statSummary = await getCached(cacheKey, STAT_CACHE_TTL, async () => {
    const games = await fetchLastNGames(uname, 80);
    return buildStatSummary(uname, games);
  });

  // Persist stat summary so battle-plan can read it
  await db.execute(sql`
    INSERT INTO opponent_profiles (platform, username, stat_summary, games_analyzed, last_stat_at, updated_at)
    VALUES ('chesscom', ${uname}, ${JSON.stringify(statSummary)}::jsonb, ${statSummary.totalGames}, now(), now())
    ON CONFLICT (platform, username) DO UPDATE SET
      stat_summary = EXCLUDED.stat_summary,
      games_analyzed = EXCLUDED.games_analyzed,
      last_stat_at = now(),
      updated_at = now()
  `);

  const rows = await db.execute(sql`
    SELECT stockfish_patterns, stockfish_status, stockfish_games_analyzed, last_stockfish_at
    FROM opponent_profiles
    WHERE platform = 'chesscom' AND lower(username) = ${uname}
  `);
  const profile = (rows as unknown as Array<Record<string, unknown>>)[0] ?? null;

  return NextResponse.json({
    username: player.username,
    title: player.title ?? null,
    country: player.country?.split('/').pop() ?? null,
    lastOnline: player.last_online,
    joined: player.joined,
    statSummary,
    stockfish: profile
      ? {
          status: profile.stockfish_status,
          patterns: profile.stockfish_patterns ?? null,
          gamesAnalyzed: profile.stockfish_games_analyzed,
          lastAnalyzedAt: profile.last_stockfish_at,
        }
      : { status: 'none', patterns: null, gamesAnalyzed: 0, lastAnalyzedAt: null },
  });
}
