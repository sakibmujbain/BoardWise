import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, syncRuns } from '@chess/db';
import { eq, desc } from 'drizzle-orm';

interface SyncProgress {
  archivesProcessed: number;
  archivesTotal: number;
  gamesProcessed: number;
}

export async function GET(_req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const runs = await db
      .select()
      .from(syncRuns)
      .where(eq(syncRuns.userId, session.user.id))
      .orderBy(desc(syncRuns.createdAt))
      .limit(5);

    // Live progress derived from the running sync_run's fetched_games counter
    // (updated by the worker as it processes each archive). No Redis needed.
    const activeRun = runs.find((r) => r.status === 'running' || r.status === 'pending');
    const progress: SyncProgress | null = activeRun
      ? { archivesProcessed: 0, archivesTotal: 0, gamesProcessed: activeRun.fetchedGames }
      : null;

    return NextResponse.json({ runs, progress });
  } catch (err) {
    console.error('Sync status error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
