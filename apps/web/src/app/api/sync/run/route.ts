import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSyncQueue } from '@/lib/queues';
import { db, chessAccounts } from '@chess/db';
import { eq } from 'drizzle-orm';
import { JOB_TYPES } from '@chess/shared';

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [account] = await db
      .select()
      .from(chessAccounts)
      .where(eq(chessAccounts.userId, session.user.id))
      .limit(1);

    if (!account) {
      return NextResponse.json(
        { error: 'No Chess.com account linked. Go to Settings to link one.' },
        { status: 400 },
      );
    }

    const queue = getSyncQueue();
    const job = await queue.add(
      JOB_TYPES.SYNC_USER,
      { userId: session.user.id, username: account.username },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 10000 },
        jobId: `sync-${session.user.id}-${Date.now()}`,
        removeOnComplete: { count: 5 },
        removeOnFail: { count: 5 },
      },
    );

    return NextResponse.json({ jobId: job.id, status: 'queued' });
  } catch (err) {
    console.error('Sync trigger error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
