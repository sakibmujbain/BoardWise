import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { getAnalysisQueue } from '@/lib/queues';
import { JOB_TYPES } from '@chess/shared';
import { checkRateLimit } from '@/lib/rate-limit';

const DEEP_DAILY_LIMIT = 10;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = session.user.id;
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const deep = searchParams.get('mode') === 'deep';

  // Verify ownership and PGN exists
  const [game] = await db
    .select({ id: games.id, pgn: games.pgn })
    .from(games)
    .where(and(eq(games.id, id), eq(games.userId, userId)))
    .limit(1);

  if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  if (!game.pgn) return NextResponse.json({ error: 'Game has no PGN' }, { status: 422 });

  // Rate-limit deep analyses
  if (deep) {
    const today = new Date().toISOString().slice(0, 10);
    const { allowed, remaining } = await checkRateLimit(`deep_analysis:${userId}:${today}`, DEEP_DAILY_LIMIT, 86400);
    if (!allowed) {
      return NextResponse.json(
        { error: `Deep analysis limit reached (${DEEP_DAILY_LIMIT}/day). Try again tomorrow.` },
        { status: 429 },
      );
    }
    // Queue deep job via BullMQ — worker on HF processes it
    await getAnalysisQueue().add(
      JOB_TYPES.ANALYZE_GAME_DEEP,
      { gameId: id, mode: 'deep' as const },
      { attempts: 2, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 10 }, removeOnFail: { count: 5 } },
    );
    return NextResponse.json({ queued: true, mode: 'deep', deepRemaining: remaining });
  }

  // Check if analysis already exists or is in progress
  const existingRows = await db.execute(sql`
    SELECT status FROM analysis_jobs
    WHERE game_id = ${id} AND mode = 'fast'
    ORDER BY created_at DESC LIMIT 1
  `);
  const existing = (existingRows as unknown as Array<{ status: string }>)[0];

  if (existing?.status === 'completed') {
    return NextResponse.json({ queued: false, mode: 'fast', status: 'already_complete' });
  }
  if (existing?.status === 'queued' || existing?.status === 'running') {
    return NextResponse.json({ queued: false, mode: 'fast', status: 'in_progress' });
  }

  // Pre-create analysis_jobs row so the summary page sees 'queued' immediately
  // (worker would only create it when it picks up the job seconds/minutes later)
  await db.execute(sql`
    INSERT INTO analysis_jobs (id, game_id, mode, status)
    VALUES (gen_random_uuid(), ${id}, 'fast', 'queued')
    ON CONFLICT (game_id, mode) DO UPDATE
      SET status = 'queued', error = NULL, finished_at = NULL
  `);

  // Queue fast analysis via BullMQ — returns instantly, worker processes async
  await getAnalysisQueue().add(
    JOB_TYPES.ANALYZE_GAME_FAST,
    { gameId: id, mode: 'fast' as const },
    { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 20 }, removeOnFail: { count: 10 } },
  );

  return NextResponse.json({ queued: true, mode: 'fast' });
}
