import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { chesscomClient } from '@/lib/chesscom-client';
import { CHESSCOM_RESULT_MAP } from '@chess/shared';

// Parse opening name from PGN just like the worker does
function extractOpening(pgn?: string): string | null {
  if (!pgn) return null;
  let openingName: string | null = null;
  const openingMatch = pgn.match(/\[Opening\s+"([^"]+)"\]/);
  if (openingMatch) openingName = openingMatch[1] ?? null;

  if (!openingName) {
    const ecoUrlMatch = pgn.match(/\[ECOUrl\s+"[^"]*\/([^"/]+)"\]/);
    if (ecoUrlMatch?.[1]) {
      openingName = ecoUrlMatch[1]
        .replace(/-\d.*$/, '')         // strip variation suffix
        .replace(/-/g, ' ')            // hyphens → spaces
        .replace(/\b\w/g, (c) => c.toUpperCase()); // Title Case
    }
  }
  return openingName;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  
  const { id: groupId } = await params;
  const url = new URL(req.url);
  const username = url.searchParams.get('username');

  if (!username) return NextResponse.json({ error: 'Username required' }, { status: 400 });

  // Verify the group belongs to the requester (prevents scouting other users' groups)
  const ownerCheck = await db.execute(sql`
    SELECT id FROM groups WHERE id = ${groupId} AND owner_user_id = ${session.user.id}
  `);
  if (!(ownerCheck as unknown[]).length) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  // Verify membership of group
  const memberCheck = await db.execute(sql`
    SELECT id FROM group_members WHERE group_id = ${groupId} AND lower(username) = ${username.toLowerCase()}
  `);
  if (!(memberCheck as unknown[]).length) {
    return NextResponse.json({ error: 'User not in group' }, { status: 404 });
  }

  try {
    // Fetch last 2 months of games from Chess.com
    const now = new Date();
    const months = [];
    months.push(`${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    months.push(`${lastMonth.getUTCFullYear()}/${String(lastMonth.getUTCMonth() + 1).padStart(2, '0')}`);

    let games: any[] = [];
    for (const ym of months) {
      const fetchUrl = `https://api.chess.com/pub/player/${username.toLowerCase()}/games/${ym}`;
      try {
        const monthData = await chesscomClient.getMonthlyGames(fetchUrl);
        if (monthData?.games) {
          games = games.concat(monthData.games);
        }
      } catch (err) {
        // Ignore 404s
      }
    }

    if (games.length === 0) {
      return NextResponse.json({ insights: [], topOpenings: [] });
    }

    // Process openings
    const openingStats: Record<string, { wins: number; losses: number; draws: number; total: number; asWhite: number; asBlack: number }> = {};

    let timeLosses = 0;
    let totalLosses = 0;

    games.forEach((g) => {
      const isWhite = g.white.username.toLowerCase() === username.toLowerCase();
      const playerObj = isWhite ? g.white : g.black;
      
      const rawResult = playerObj.result;
      const res = CHESSCOM_RESULT_MAP[rawResult] || 'draw';
      
      if (res === 'loss') {
        totalLosses++;
        if (rawResult === 'timeout') timeLosses++;
      }

      const openingName = extractOpening(g.pgn) || g.eco || 'Unknown';
      if (openingName === 'Unknown') return;
      
      // Simplify opening name (e.g. "Sicilian Defense" instead of full variation)
      const baseOpening = openingName.split(':')[0]!.trim();

      if (!openingStats[baseOpening]) {
        openingStats[baseOpening] = { wins: 0, losses: 0, draws: 0, total: 0, asWhite: 0, asBlack: 0 };
      }
      
      openingStats[baseOpening]!.total++;
      if (isWhite) openingStats[baseOpening]!.asWhite++;
      else openingStats[baseOpening]!.asBlack++;

      if (res === 'win') openingStats[baseOpening]!.wins++;
      else if (res === 'loss') openingStats[baseOpening]!.losses++;
      else openingStats[baseOpening]!.draws++;
    });

    const openingsArr = Object.entries(openingStats)
      .filter(([_, stats]) => stats.total >= 3)
      .map(([name, stats]) => ({
        name,
        wins: stats.wins,
        losses: stats.losses,
        draws: stats.draws,
        total: stats.total,
        winRate: Math.round((stats.wins / stats.total) * 100),
      }));

    // Find weaknesses
    const weaknesses = openingsArr
      .filter((o) => o.winRate < 45)
      .sort((a, b) => a.winRate - b.winRate)
      .slice(0, 3);

    // Find strong openings
    const strengths = openingsArr
      .filter((o) => o.winRate >= 55)
      .sort((a, b) => b.winRate - a.winRate)
      .slice(0, 3);

    const insights = [];

    if (totalLosses > 0 && timeLosses / totalLosses > 0.3) {
      insights.push({
        type: 'time',
        text: `Often struggles with time management (${Math.round((timeLosses / totalLosses) * 100)}% of losses are on time).`,
      });
    }

    if (weaknesses.length > 0) {
      weaknesses.forEach((w) => {
        insights.push({
          type: 'opening_weakness',
          text: `Struggles against ${w.name} (${w.winRate}% win rate over ${w.total} games).`,
          opening: w.name,
        });
      });
    } else {
      insights.push({
        type: 'general',
        text: 'No glaring opening weaknesses found in recent games.',
      });
    }

    return NextResponse.json({
      insights,
      strengths,
      weaknesses,
      totalAnalyzed: games.length,
    });
  } catch (err) {
    console.error('Scouting error:', err);
    return NextResponse.json({ error: 'Failed to generate scouting report' }, { status: 500 });
  }
}
