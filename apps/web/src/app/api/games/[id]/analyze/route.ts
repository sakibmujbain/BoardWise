import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, sql } from 'drizzle-orm';
import { getAnalysisQueue } from '@/lib/queues';
import { JOB_TYPES } from '@chess/shared';
import { checkRateLimit } from '@/lib/rate-limit';

const DEEP_DAILY_LIMIT = 10;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const userId = session.user.id;
  const deep = new URL(req.url).searchParams.get('mode') === 'deep';

  // Verify game ownership + PGN
  const [game] = await db
    .select({ id: games.id, pgn: games.pgn })
    .from(games)
    .where(and(eq(games.id, id), eq(games.userId, userId)))
    .limit(1);

  if (!game)      return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  if (!game.pgn)  return NextResponse.json({ error: 'Game has no PGN' }, { status: 422 });

  if (deep) {
    const today = new Date().toISOString().slice(0, 10);
    const { allowed, remaining } = await checkRateLimit(`deep:${userId}:${today}`, DEEP_DAILY_LIMIT, 86400);
    if (!allowed) return NextResponse.json({ error: `Deep analysis limit: ${DEEP_DAILY_LIMIT}/day` }, { status: 429 });

    // Reset positions so review page treats the game as needing re-analysis
    await db.execute(sql`DELETE FROM analysis_positions WHERE game_id = ${id}`);
    await db.execute(sql`
      INSERT INTO analysis_jobs (id, game_id, mode, status)
      VALUES (gen_random_uuid(), ${id}, 'fast', 'queued')
      ON CONFLICT (game_id, mode) DO UPDATE SET status = 'queued', error = NULL, finished_at = NULL
    `);
    await getAnalysisQueue().add(
      JOB_TYPES.ANALYZE_GAME_DEEP,
      { gameId: id, mode: 'deep' as const },
      { attempts: 2, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 5 }, removeOnFail: { count: 5 } },
    );
    return NextResponse.json({ queued: true, mode: 'deep', remaining });
  }

  // Fast analysis — pre-insert job row so summary page sees 'queued' immediately
  await db.execute(sql`
    INSERT INTO analysis_jobs (id, game_id, mode, status)
    VALUES (gen_random_uuid(), ${id}, 'fast', 'queued')
    ON CONFLICT (game_id, mode) DO UPDATE SET status = 'queued', error = NULL, finished_at = NULL
  `);
  // Clear any stale positions from old analyze_game() runs
  await db.execute(sql`DELETE FROM analysis_positions WHERE game_id = ${id}`);

  await getAnalysisQueue().add(
    JOB_TYPES.ANALYZE_GAME_FAST,
    { gameId: id, mode: 'fast' as const },
    { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 20 }, removeOnFail: { count: 10 } },
  );

  return NextResponse.json({ queued: true, mode: 'fast' });
}
