import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { chesscomClient } from '@/lib/chesscom-client';
import { db, chessAccounts } from '@chess/db';
import { eq, and } from 'drizzle-orm';
import { attachChessAccountSchema } from '@chess/shared';
import { getRedis } from '@/lib/redis';

const LINK_RATE_LIMIT = 10; // max attempts per minute per user

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Rate limit: max 10 account-link attempts per user per minute
    const redis = getRedis();
    const rateLimitKey = `account:link:rate:${session.user.id}:${new Date().toISOString().slice(0, 16)}`;
    const attempts = await redis.incr(rateLimitKey);
    if (attempts === 1) await redis.expire(rateLimitKey, 60);
    if (attempts > LINK_RATE_LIMIT) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }

    const body = await request.json();
    const { username, platform } = attachChessAccountSchema.parse(body);

    const player = await chesscomClient.getPlayer(username);
    if (!player) {
      return NextResponse.json(
        { error: `Chess.com user "${username}" not found` },
        { status: 404 },
      );
    }

    const [existing] = await db
      .select()
      .from(chessAccounts)
      .where(
        and(eq(chessAccounts.userId, session.user.id), eq(chessAccounts.platform, platform)),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(chessAccounts)
        .set({ username: player.username })
        .where(eq(chessAccounts.id, existing.id))
        .returning();
      return NextResponse.json({ account: updated });
    }

    const [account] = await db
      .insert(chessAccounts)
      .values({
        userId: session.user.id,
        platform,
        username: player.username,
      })
      .returning();

    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    console.error('Account linking error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accounts = await db
      .select()
      .from(chessAccounts)
      .where(eq(chessAccounts.userId, session.user.id));

    return NextResponse.json({ accounts });
  } catch (err) {
    console.error('Account fetch error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
