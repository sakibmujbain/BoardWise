import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and } from 'drizzle-orm';
import { getRedis } from '@/lib/redis';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL ?? 'http://localhost:8000';
const DEEP_DAILY_LIMIT = 10; // deep analyses per user per day

async function checkDeepRateLimit(userId: string): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const redis = getRedis();
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const key = `deep_analysis:${userId}:${today}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 86400); // TTL = 24 hours
    return { allowed: count <= DEEP_DAILY_LIMIT, remaining: Math.max(0, DEEP_DAILY_LIMIT - count) };
  } catch {
    return { allowed: true, remaining: DEEP_DAILY_LIMIT }; // fail open
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = session.user.id;
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const deep = searchParams.get('mode') === 'deep';

  // Verify ownership
  const [game] = await db
    .select({ id: games.id, pgn: games.pgn })
    .from(games)
    .where(and(eq(games.id, id), eq(games.userId, userId)))
    .limit(1);

  if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  if (!game.pgn) return NextResponse.json({ error: 'Game has no PGN' }, { status: 422 });

  // Rate-limit deep analyses
  if (deep) {
    const { allowed, remaining } = await checkDeepRateLimit(userId);
    if (!allowed) {
      return NextResponse.json(
        { error: `Deep analysis limit reached (${DEEP_DAILY_LIMIT}/day). Try again tomorrow.` },
        { status: 429 }
      );
    }
    return callAnalysisService(id, true, remaining);
  }

  return callAnalysisService(id, false);
}

async function callAnalysisService(gameId: string, deep: boolean, deepRemaining?: number): Promise<NextResponse> {
  try {
    const url = `${ANALYSIS_SERVICE_URL}/analyze/review/${gameId}${deep ? '?deep=true' : ''}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(deep ? 600_000 : 300_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return NextResponse.json(
        { error: `Analysis service error: ${res.status}`, detail: text.slice(0, 200) },
        { status: 502 }
      );
    }
    const result = await res.json() as Record<string, unknown>;
    const headers: Record<string, string> = {};
    if (deepRemaining !== undefined) headers['X-Deep-Remaining'] = String(deepRemaining);
    return NextResponse.json({ ...result, deep }, { headers });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'Analysis service unreachable', detail: message }, { status: 503 });
  }
}
