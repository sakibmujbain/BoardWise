import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { checkRateLimit } from '@/lib/rate-limit';
import { resolveProviderConfig, streamContent } from '@/lib/gemini';

function buildCoachSystemPrompt(
  opponentUsername: string,
  statSummary: Record<string, unknown>,
  stockfishPatterns: Record<string, unknown> | null,
  battlePlan: Record<string, unknown> | null,
) {
  const lines = [
    `You are the BoardWise AI Chess Coach helping a player prepare to face ${opponentUsername}.`,
    `You are direct, specific, and chess-smart. You speak like a knowledgeable trainer — not a chatbot.`,
    `You have deep knowledge of the opponent's patterns. Always reference specific data when it's relevant.`,
    `Keep answers focused and concrete. No filler phrases.`,
    `If asked for opening lines, always give move sequences in SAN notation.`,
    '',
    `=== OPPONENT PROFILE: ${opponentUsername} ===`,
    `Win rate: ${statSummary.winRate ?? 'N/A'}% over ${statSummary.totalGames ?? 'unknown'} games`,
    `Rating: ${statSummary.currentRating ?? 'unknown'} (${(statSummary.ratingDelta as number) > 0 ? '+' : ''}${statSummary.ratingDelta ?? 0} trend)`,
    `Time-pressure losses: ${statSummary.timeoutLossRate ?? 'N/A'}% of their losses`,
  ];

  const weakOpenings = statSummary.weakOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (weakOpenings?.length) {
    lines.push('Weak openings: ' + weakOpenings.map((o) => `${o.name} (${o.winRate}%, n=${o.total})`).join('; '));
  }

  const strongOpenings = statSummary.strongOpenings as Array<{ name: string; winRate: number; total: number }> | undefined;
  if (strongOpenings?.length) {
    lines.push('Strong openings: ' + strongOpenings.map((o) => `${o.name} (${o.winRate}%, n=${o.total})`).join('; '));
  }

  const tiltData = statSummary.tiltData as Array<{ consecutiveLosses: number; winRate: number | null; sampleSize: number }> | undefined;
  if (tiltData?.length) {
    const tiltEntries = tiltData.filter((t) => t.sampleSize >= 3 && t.consecutiveLosses > 0);
    if (tiltEntries.length) {
      lines.push('Tilt: ' + tiltEntries.map((t) => `after ${t.consecutiveLosses}+ losses → ${t.winRate ?? '?'}% WR`).join('; '));
    }
  }

  if (stockfishPatterns) {
    const p = (stockfishPatterns as { phaseAccuracy?: { opening?: number; middlegame?: number; endgame?: number } }).phaseAccuracy;
    if (p) lines.push(`Engine accuracy: Opening ${p.opening}% | Middlegame ${p.middlegame}% | Endgame ${p.endgame}%`);
    const cmr = (stockfishPatterns as { criticalMoveRange?: string }).criticalMoveRange;
    if (cmr) lines.push(`Blunder peak: ${cmr}`);
    const tw = (stockfishPatterns as { topWeaknesses?: Array<{ description: string; frequency: number }> }).topWeaknesses;
    if (tw?.length) lines.push('Tactical weaknesses: ' + tw.map((w) => `${w.description} (${w.frequency}×)`).join('; '));
  }

  if (battlePlan) {
    const openingsToPlay = battlePlan.openingsToPlay as Array<{ name: string; moves: string[] }> | undefined;
    if (openingsToPlay?.length) {
      lines.push('', 'Recommended openings:');
      for (const o of openingsToPlay) {
        lines.push(`  • ${o.name}: ${(o.moves ?? []).join(' ')}`);
      }
    }
    if (battlePlan.gameplan) lines.push(`Game plan: ${battlePlan.gameplan}`);
    if (battlePlan.psychologicalEdge) lines.push(`Psych edge: ${battlePlan.psychologicalEdge}`);
  }

  return lines.join('\n');
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { username } = await params;
  const uname = username.toLowerCase();
  const userId = session.user.id;

  const providerConfig = resolveProviderConfig(req);
  if (!providerConfig) return NextResponse.json({ error: 'No AI provider configured' }, { status: 503 });

  const { allowed } = await checkRateLimit(`chat:${userId}`, 20, 3600);
  if (!allowed) {
    return NextResponse.json({ error: 'Rate limit: 20 chat messages per hour.' }, { status: 429 });
  }

  const { messages, battlePlan } = await req.json() as {
    messages: Array<{ role: 'user' | 'model'; content: string }>;
    battlePlan?: Record<string, unknown> | null;
  };

  if (!messages?.length) return NextResponse.json({ error: 'messages required' }, { status: 400 });

  // Load opponent profile
  const rows = await db.execute(sql`
    SELECT stat_summary, stockfish_patterns
    FROM opponent_profiles
    WHERE platform = 'chesscom' AND lower(username) = ${uname}
  `);
  const profile = (rows as unknown as Array<{ stat_summary: Record<string, unknown>; stockfish_patterns: Record<string, unknown> | null }>)[0] ?? null;

  if (!profile?.stat_summary) {
    return NextResponse.json({ error: 'No opponent data found' }, { status: 404 });
  }

  const systemPrompt = buildCoachSystemPrompt(
    uname,
    profile.stat_summary,
    profile.stockfish_patterns ?? null,
    battlePlan ?? null,
  );

  const result = await streamContent(
    providerConfig,
    systemPrompt,
    messages,
    { maxTokens: 1024, temperature: 0.6 },
  );

  if (result.error) {
    if (result.error === 'quota') return NextResponse.json({ error: 'quota_exceeded' }, { status: 429 });
    console.error('[opponent-chat] provider error');
    return NextResponse.json({ error: 'AI coach unavailable. Please try again.' }, { status: 503 });
  }

  return new Response(result.stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' },
  });
}
