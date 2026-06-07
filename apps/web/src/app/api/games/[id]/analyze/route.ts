import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, games } from '@chess/db';
import { eq, and, sql } from 'drizzle-orm';
import { checkRateLimit } from '@/lib/rate-limit';

const DEEP_DAILY_LIMIT = 10;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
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

    if (!game)     return NextResponse.json({ error: 'Game not found' }, { status: 404 });
    if (!game.pgn) return NextResponse.json({ error: 'Game has no PGN' }, { status: 422 });

    if (deep) {
      const today = new Date().toISOString().slice(0, 10);
      const { allowed, remaining } = await checkRateLimit(`deep:${userId}:${today}`, DEEP_DAILY_LIMIT, 86400);
      if (!allowed) return NextResponse.json({ error: `Deep analysis limit: ${DEEP_DAILY_LIMIT}/day` }, { status: 429 });

      await resetAndQueue(id, 'deep');
      return NextResponse.json({ queued: true, mode: 'deep', remaining });
    }

    await resetAndQueue(id, 'fast');
    return NextResponse.json({ queued: true, mode: 'fast' });

  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[analyze] POST failed:', message);
    return NextResponse.json({ error: 'Failed to queue analysis', detail: message }, { status: 503 });
  }
}

async function resetAndQueue(gameId: string, mode: 'fast' | 'deep') {
  // The analysis_jobs row IS the queue — the DB-polling worker claims rows
  // with status='queued' and reads `mode` to decide depth. No Redis/BullMQ.
  //
  // We keep a single row per game keyed on mode='fast' (the table's unique
  // constraint and the summary query both use 'fast'). The `mode` value stored
  // carries the requested depth for the poller.
  await db.execute(sql`
    INSERT INTO analysis_jobs (id, game_id, mode, status)
    VALUES (gen_random_uuid(), ${gameId}, ${mode}, 'queued')
    ON CONFLICT (game_id, mode) DO UPDATE
      SET status = 'queued', error = NULL, finished_at = NULL
  `);

  // Clear stale positions so the summary page won't think it's already complete
  await db.execute(sql`DELETE FROM analysis_positions WHERE game_id = ${gameId}`);
}
