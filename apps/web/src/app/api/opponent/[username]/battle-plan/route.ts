import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

const BATTLE_PLAN_TTL = 60 * 60 * 12; // 12h cache

function parseBattlePlanJson(raw: string): Record<string, unknown> {
  let text = raw.trim();
  // Strip markdown code fence
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/g, '').trim();

  const attempts: string[] = [text];
  // Remove trailing comma before } or ] (invalid JSON Gemini sometimes returns)
  const noTrailingComma = text.replace(/,(\s*[}\]])/g, '$1');
  if (noTrailingComma !== text) attempts.push(noTrailingComma);

  for (const s of attempts) {
    try { return JSON.parse(s) as Record<string, unknown>; } catch { /* continue */ }
  }

  // Repair truncated JSON: close open string, then arrays, then braces
  let repair = text;
  if (repair.includes('"') && (repair.match(/"/g) ?? []).length % 2 !== 0) {
    repair = repair.replace(/\s*$/, '') + '"';
  }
  const openArrays = (repair.match(/\[/g) ?? []).length - (repair.match(/\]/g) ?? []).length;
  const openBraces = (repair.match(/\{/g) ?? []).length - (repair.match(/\}/g) ?? []).length;
  for (let i = 0; i < openArrays; i++) repair += ']';
  for (let i = 0; i < openBraces; i++) repair += '}';
  try { return JSON.parse(repair) as Record<string, unknown>; } catch { /* continue */ }

  // Last resort: trim from end and close brackets (handles truncation mid-token)
  for (let trim = 1; trim <= 600 && trim < repair.length; trim++) {
    const trimmed = repair.slice(0, -trim).replace(/,(\s*)$/, ''); // drop trailing comma
    const addBraces = (trimmed.match(/\{/g) ?? []).length - (trimmed.match(/\}/g) ?? []).length;
    const addArrays = (trimmed.match(/\[/g) ?? []).length - (trimmed.match(/\]/g) ?? []).length;
    if (addBraces < 0 || addArrays < 0) continue;
    const close = ']'.repeat(addArrays) + '}'.repeat(addBraces);
    try {
      return JSON.parse(trimmed + close) as Record<string, unknown>;
    } catch { /* continue */ }
  }

  console.error('[battle-plan] Parse failed. Response length:', raw.length, 'last 150 chars:', raw.slice(-150));
  throw new Error('Battle plan response was incomplete. Please try again.');
}

function buildSystemPrompt() {
  return `You are BoardWise's elite chess preparation AI. Given opponent data, generate a rich, deeply specific battle plan.

You MUST respond with a single valid JSON object. No markdown, no preamble, no trailing text.
Required JSON schema:
{
  "openingsToPlay": [
    {
      "name": "string — full opening name",
      "reason": "string — 2-3 sentences, cite actual stats (win rates, move numbers)",
      "moves": ["string", "string"],
      "keyIdea": "string — the strategic concept in 1 sentence",
      "criticalMoveRange": "string — e.g. 'moves 14-20 — keep tension here'"
    }
  ],
  "openingsToAvoid": [
    {
      "name": "string",
      "reason": "string — why it's dangerous based on their data",
      "moves": ["string", "string"]
    }
  ],
  "tacticalTargets": [
    {
      "pattern": "string — specific tactical motif",
      "advice": "string — how to set it up, cite frequency from data",
      "moveRange": "string — approximate move number range"
    }
  ],
  "gameplan": "string — 3-4 sentences: concrete style directive (open/closed, material balance, endgame target)",
  "psychologicalEdge": "string — 2-3 sentences with specific numbers from tilt/time data",
  "keyWarning": "string — single most important threat to watch for",
  "prepChecklist": ["string", "string", "string", "string", "string"],
  "coachNote": "string — a personal, direct pre-game message from your AI coach. Motivating, specific, chess-smart. 3-5 sentences."
}

Rules:
- moves arrays use SAN notation (e.g. ["d4", "Nf6", "c4", "e6", "g3", "d5", "Bg2"])
- openingsToPlay: exactly 2-3 items
- openingsToAvoid: exactly 1-2 items
- tacticalTargets: exactly 2-3 items
- prepChecklist: exactly 5 items — concrete, actionable homework tasks
- Be specific: always reference actual numbers from the data
- coachNote: write as "you" addressing the player directly, not "the user"`;
}

function buildUserPrompt(
  opponentUsername: string,
  statSummary: Record<string, unknown>,
  stockfishPatterns: Record<string, unknown> | null,
  userOpenings: string[],
) {
  const lines: string[] = [
    `=== OPPONENT: ${opponentUsername} ===`,
    `Games analyzed: ${statSummary.totalGames}`,
    `Win rate: ${statSummary.winRate}% (${statSummary.totalWins}W / ${statSummary.totalDraws}D / ${statSummary.totalLosses}L)`,
    `Current rating: ${statSummary.currentRating ?? 'unknown'}`,
    `Rating trend: ${(statSummary.ratingDelta as number) > 0 ? '+' : ''}${statSummary.ratingDelta} over analyzed period`,
    `Timeout loss rate: ${statSummary.timeoutLossRate}% of their losses`,
    '',
    '--- OPENING WEAKNESSES (sorted by win rate, ascending) ---',
  ];

  const weakOpenings = statSummary.weakOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (weakOpenings?.length) {
    for (const o of weakOpenings) lines.push(`  ${o.name}: ${o.winRate}% win rate over ${o.total} games`);
  } else lines.push('  None detected');

  lines.push('', '--- OPENING STRENGTHS ---');
  const strongOpenings = statSummary.strongOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (strongOpenings?.length) {
    for (const o of strongOpenings) lines.push(`  ${o.name}: ${o.winRate}% over ${o.total} games`);
  } else lines.push('  None detected');

  lines.push('', '--- TILT PATTERN ---');
  const tiltData = statSummary.tiltData as Array<{ consecutiveLosses: number; winRate: number | null; sampleSize: number }> | undefined;
  if (tiltData?.length) {
    for (const t of tiltData) {
      if (t.sampleSize >= 3) lines.push(`  After ${t.consecutiveLosses}+ losses: ${t.winRate ?? 'N/A'}% win rate (n=${t.sampleSize})`);
    }
  }

  lines.push('', '--- SESSION FATIGUE ---');
  const sessionFatigue = statSummary.sessionFatigue as Array<{ gameInSession: number; winRate: number | null; sampleSize: number }> | undefined;
  if (sessionFatigue?.length) {
    for (const s of sessionFatigue) {
      if (s.sampleSize >= 3) lines.push(`  Game ${s.gameInSession} in session: ${s.winRate ?? 'N/A'}% win rate (n=${s.sampleSize})`);
    }
  }

  if (stockfishPatterns) {
    lines.push('', '--- STOCKFISH ENGINE ANALYSIS ---');
    lines.push(`  Avg accuracy: ${(stockfishPatterns as { avgAccuracy?: number }).avgAccuracy}%`);
    const p = (stockfishPatterns as { phaseAccuracy?: { opening?: number; middlegame?: number; endgame?: number } }).phaseAccuracy;
    if (p) lines.push(`  Phase: Opening ${p.opening}% | Middlegame ${p.middlegame}% | Endgame ${p.endgame}%`);
    const cmr = (stockfishPatterns as { criticalMoveRange?: string }).criticalMoveRange;
    if (cmr) lines.push(`  Blunder peak: ${cmr}`);
    const tw = (stockfishPatterns as { topWeaknesses?: Array<{ description: string; frequency: number }> }).topWeaknesses;
    if (tw?.length) {
      lines.push('  Tactical blind spots:');
      for (const w of tw) lines.push(`    • ${w.description} (${w.frequency} games)`);
    }
  } else {
    lines.push('', '--- STOCKFISH ENGINE ANALYSIS ---');
    lines.push('  Not available — use statistical data only');
  }

  if (userOpenings.length > 0) {
    lines.push('', '--- MY OWN REPERTOIRE (cross-reference to find overlaps) ---');
    lines.push(`  I most often play: ${userOpenings.slice(0, 8).join(', ')}`);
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
  if (!apiKey) return NextResponse.json({ error: 'GEMINI_API_KEY not configured' }, { status: 503 });

  const rows = await db.execute(sql`
    SELECT stat_summary, stockfish_patterns
    FROM opponent_profiles
    WHERE platform = 'chesscom' AND lower(username) = ${uname}
  `);
  const profile = (rows as unknown as Array<{ stat_summary: Record<string, unknown>; stockfish_patterns: Record<string, unknown> | null }>)[0] ?? null;

  if (!profile?.stat_summary) {
    return NextResponse.json({ error: 'No opponent data found. Load the opponent profile first.' }, { status: 404 });
  }

  const userOpeningRows = await db.execute(sql`
    SELECT opening_name, COUNT(*) as cnt
    FROM games WHERE user_id = ${userId} AND opening_name IS NOT NULL
    GROUP BY opening_name ORDER BY cnt DESC LIMIT 8
  `);
  const userOpenings = (userOpeningRows as unknown as Array<{ opening_name: string }>).map((r) => r.opening_name).filter(Boolean);

  const cacheKey = `opponent:battleplan:${uname}:${userId}`;

  let battlePlan: Record<string, unknown>;
  try {
    battlePlan = await getCached(cacheKey, BATTLE_PLAN_TTL, async () => {
      const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
            contents: [{ parts: [{ text: buildUserPrompt(uname, profile.stat_summary, profile.stockfish_patterns ?? null, userOpenings) }] }],
            generationConfig: { maxOutputTokens: 4096, temperature: 0.5, responseMimeType: 'application/json' },
          }),
        },
      );
      if (!response.ok) throw new Error(`Gemini API error ${response.status}: ${await response.text()}`);
      const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
      if (data.error?.message) throw new Error(data.error.message);
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return parseBattlePlanJson(text);
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate battle plan';
    console.error('[battle-plan]', message, err instanceof Error ? err.cause : '');
    return NextResponse.json({ error: message }, { status: 503 });
  }

  // Attach blunder positions from stockfish_patterns for the drill
  const blunderPositions = (profile.stockfish_patterns as Record<string, unknown> | null)?.blunderPositions ?? [];

  return NextResponse.json({ battlePlan, blunderPositions });
}
