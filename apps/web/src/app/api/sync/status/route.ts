import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, syncRuns } from '@chess/db';
import { eq, desc } from 'drizzle-orm';
import { getSyncQueue } from '@/lib/queues';

interface SyncProgress {
  archivesProcessed: number;
  archivesTotal: number;
  gamesProcessed: number;
}

export async function GET(req: NextRequest) {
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

    // If a jobId is provided, attach live BullMQ progress for the active job
    const jobId = req.nextUrl.searchParams.get('jobId');
    let progress: SyncProgress | null = null;
    if (jobId) {
      try {
        const queue = getSyncQueue();
        const job = await queue.getJob(jobId);
        if (job && typeof job.progress === 'object' && job.progress !== null) {
          progress = job.progress as SyncProgress;
        }
      } catch {
        // non-critical — progress just won't show
      }
    }

    return NextResponse.json({ runs, progress });
  } catch (err) {
    console.error('Sync status error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
