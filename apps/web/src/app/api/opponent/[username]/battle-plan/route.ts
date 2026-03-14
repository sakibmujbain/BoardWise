import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

const BATTLE_PLAN_TTL = 60 * 60 * 12; // 12h cache

function parseBattlePlanJson(raw: string): Record<string, unknown> {
  const text = raw.trim();
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/g, '').trim();

  for (const s of [text, cleaned]) {
    try {
      return JSON.parse(s) as Record<string, unknown>;
    } catch {
      // continue
    }
  }

  // Try to repair truncated JSON (e.g. unterminated string then close braces)
  let repair = text;
  if (repair.includes('"') && (repair.match(/"/g) ?? []).length % 2 !== 0) {
    repair = repair.replace(/\s*$/, '') + '"';
  }
  const openBraces = (repair.match(/\{/g) ?? []).length - (repair.match(/\}/g) ?? []).length;
  for (let i = 0; i < openBraces; i++) repair += '}';

  try {
    return JSON.parse(repair) as Record<string, unknown>;
  } catch {
    throw new Error('Battle plan response was incomplete or invalid. Please try again.');
  }
}

function buildSystemPrompt() {
  return `You are BoardWise's AI chess strategist. Given statistical and engine data about an opponent, 
generate a concise, actionable battle plan for the user preparing to play against them.

You MUST respond with a single valid JSON object. No markdown, no preamble, no trailing text.
The JSON must have exactly these keys:
{
  "openingsToPlay": [
    { "name": "string", "reason": "string (1-2 sentences, specific to data)" }
  ],
  "openingsToAvoid": [
    { "name": "string", "reason": "string" }
  ],
  "tacticalTargets": [
    { "pattern": "string", "advice": "string" }
  ],
  "gameplan": "string (2-3 sentences: style directive — open/closed, tactical/positional, endgame steering)",
  "psychologicalEdge": "string (1-2 sentences based on tilt/time data)",
  "keyWarning": "string (1 sentence: the one thing to watch out for)"
}

Rules:
- Be specific — reference actual numbers from the data (win rates, move ranges, etc.)
- openingsToPlay: 2-3 items, chosen to exploit detected weaknesses
- openingsToAvoid: 1-2 items, their strongest lines
- tacticalTargets: 2-3 specific patterns from engine data
- Keep each field concise — this is a pre-game cheat sheet, not an essay
- If Stockfish data is unavailable, base everything on statistical data only`;
}

function buildUserPrompt(
  opponentUsername: string,
  statSummary: Record<string, unknown>,
  stockfishPatterns: Record<string, unknown> | null,
  userOpenings: string[],
) {
  const lines: string[] = [
    `Opponent: ${opponentUsername}`,
    `Total games analyzed: ${statSummary.totalGames}`,
    `Win rate: ${statSummary.winRate}% (${statSummary.totalWins}W / ${statSummary.totalDraws}D / ${statSummary.totalLosses}L)`,
    `Current rating: ${statSummary.currentRating ?? 'unknown'}`,
    `Rating trend: ${(statSummary.ratingDelta as number) > 0 ? '+' : ''}${statSummary.ratingDelta} over analyzed period`,
    `Time-out loss rate: ${statSummary.timeoutLossRate}% of losses are on time`,
    '',
    '── Opening Weaknesses ──',
  ];

  const weakOpenings = statSummary.weakOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (weakOpenings?.length) {
    for (const o of weakOpenings) {
      lines.push(`  ${o.name}: ${o.winRate}% win rate over ${o.total} games`);
    }
  } else {
    lines.push('  No clear opening weaknesses detected');
  }

  lines.push('', '── Opening Strengths ──');
  const strongOpenings = statSummary.strongOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (strongOpenings?.length) {
    for (const o of strongOpenings) {
      lines.push(`  ${o.name}: ${o.winRate}% win rate over ${o.total} games`);
    }
  } else {
    lines.push('  No dominant openings detected');
  }

  lines.push('', '── Tilt Profile ──');
  const tiltData = statSummary.tiltData as Array<{ consecutiveLosses: number; winRate: number | null; sampleSize: number }> | undefined;
  if (tiltData?.length) {
    for (const t of tiltData) {
      if (t.sampleSize >= 3) {
        lines.push(`  After ${t.consecutiveLosses}+ consecutive losses: ${t.winRate ?? 'N/A'}% win rate (n=${t.sampleSize})`);
      }
    }
  }

  lines.push('', '── Session Fatigue ──');
  const sessionFatigue = statSummary.sessionFatigue as Array<{ gameInSession: number; winRate: number | null; sampleSize: number }> | undefined;
  if (sessionFatigue?.length) {
    for (const s of sessionFatigue) {
      if (s.sampleSize >= 3) {
        lines.push(`  Game ${s.gameInSession} in session: ${s.winRate ?? 'N/A'}% win rate (n=${s.sampleSize})`);
      }
    }
  }

  if (stockfishPatterns) {
    lines.push('', '── Stockfish Engine Analysis ──');
    lines.push(`  Overall accuracy: ${(stockfishPatterns as { avgAccuracy?: number }).avgAccuracy}%`);
    const p = (stockfishPatterns as { phaseAccuracy?: { opening?: number; middlegame?: number; endgame?: number } }).phaseAccuracy;
    if (p) {
      lines.push(`  Phase accuracy — Opening: ${p.opening}% | Middlegame: ${p.middlegame}% | Endgame: ${p.endgame}%`);
    }
    if ((stockfishPatterns as { criticalMoveRange?: string }).criticalMoveRange) {
      lines.push(`  Blunder peak: ${(stockfishPatterns as { criticalMoveRange: string }).criticalMoveRange}`);
    }
    const topWeaknesses = (stockfishPatterns as { topWeaknesses?: Array<{ description: string; frequency: number }> }).topWeaknesses;
    if (topWeaknesses?.length) {
      lines.push('  Recurring tactical blind spots:');
      for (const w of topWeaknesses) {
        lines.push(`    - ${w.description} (seen in ${w.frequency} game${w.frequency !== 1 ? 's' : ''})`);
      }
    }
  } else {
    lines.push('', '── Stockfish Engine Analysis ──');
    lines.push('  Not yet available — base plan on statistical data only');
  }

  if (userOpenings.length > 0) {
    lines.push('', "── User's Own Opening Repertoire (for cross-referencing) ──");
    lines.push(`  Most played: ${userOpenings.slice(0, 6).join(', ')}`);
  }

  return lines.join('\n');
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { username } = await params;
  const uname = username.toLowerCase();
  const userId = session.user.id;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'GEMINI_API_KEY not configured' }, { status: 503 });
  }

  const rows = await db.execute(sql`
    SELECT stat_summary, stockfish_patterns
    FROM opponent_profiles
    WHERE platform = 'chesscom' AND lower(username) = ${uname}
  `);
  const profile = (rows as unknown as Array<{ stat_summary: Record<string, unknown>; stockfish_patterns: Record<string, unknown> | null }>)[0] ?? null;

  if (!profile?.stat_summary) {
    return NextResponse.json(
      { error: 'No opponent data found. Fetch the opponent profile first.' },
      { status: 404 },
    );
  }

  const userOpeningRows = await db.execute(sql`
    SELECT opening_name, COUNT(*) as cnt
    FROM games
    WHERE user_id = ${userId}
      AND opening_name IS NOT NULL
    GROUP BY opening_name
    ORDER BY cnt DESC
    LIMIT 8
  `);
  const userOpenings = (userOpeningRows as unknown as Array<{ opening_name: string }>).map((r) => r.opening_name).filter(Boolean);

  const cacheKey = `opponent:battleplan:${uname}:${userId}`;

  const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
  const userPrompt = buildUserPrompt(
    uname,
    profile.stat_summary,
    profile.stockfish_patterns ?? null,
    userOpenings,
  );

  let battlePlan: Record<string, unknown>;
  try {
    battlePlan = await getCached(cacheKey, BATTLE_PLAN_TTL, async () => {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: buildSystemPrompt() }],
            },
            contents: [
              {
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig: {
              maxOutputTokens: 2048,
              temperature: 0.4,
              responseMimeType: 'application/json',
            },
          }),
        },
      );

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Gemini API error ${response.status}: ${err}`);
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (data.error?.message) {
        throw new Error(data.error.message);
      }
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return parseBattlePlanJson(text);
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate battle plan';
    return NextResponse.json({ error: message }, { status: 503 });
  }

  return NextResponse.json({ battlePlan });
}
