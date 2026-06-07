import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, chessAccounts, syncRuns } from '@chess/db';
import { eq, and, inArray } from 'drizzle-orm';

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    const [account] = await db
      .select()
      .from(chessAccounts)
      .where(eq(chessAccounts.userId, userId))
      .limit(1);

    if (!account) {
      return NextResponse.json(
        { error: 'No Chess.com account linked. Go to Settings to link one.' },
        { status: 400 },
      );
    }

    // Don't queue a second sync if one is already pending/running
    const existing = await db
      .select({ id: syncRuns.id })
      .from(syncRuns)
      .where(and(eq(syncRuns.userId, userId), inArray(syncRuns.status, ['pending', 'running'])))
      .limit(1);

    if (existing[0]) {
      return NextResponse.json({ jobId: existing[0].id, status: 'queued' });
    }

    // Insert a pending sync_run — the DB-polling worker picks it up
    const [run] = await db
      .insert(syncRuns)
      .values({ userId, status: 'pending' })
      .returning({ id: syncRuns.id });

    return NextResponse.json({ jobId: run!.id, status: 'queued' });
  } catch (err) {
    console.error('Sync trigger error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
