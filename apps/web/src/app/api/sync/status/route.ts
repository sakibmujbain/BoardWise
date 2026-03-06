import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, syncRuns } from '@chess/db';
import { eq, desc } from 'drizzle-orm';

export async function GET() {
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

    return NextResponse.json({ runs });
  } catch (err) {
    console.error('Sync status error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
