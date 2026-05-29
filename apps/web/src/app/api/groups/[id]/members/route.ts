import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const { id: groupId } = await params;

  // Verify ownership
  const ownerCheck = await db.execute(sql`
    SELECT id FROM groups WHERE id = ${groupId} AND owner_user_id = ${userId}
  `);
  if (!(ownerCheck as unknown[]).length) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  const VALID_PLATFORMS = ['chesscom'] as const;
  const body = await req.json().catch(() => ({})) as { username?: string; platform?: string };
  const username = (body.username ?? '').trim().toLowerCase();
  const platform = (body.platform ?? 'chesscom').trim();
  if (!username) return NextResponse.json({ error: 'Username is required.' }, { status: 422 });
  if (!(VALID_PLATFORMS as readonly string[]).includes(platform)) {
    return NextResponse.json({ error: `Invalid platform. Allowed: ${VALID_PLATFORMS.join(', ')}` }, { status: 422 });
  }

  // Check duplicate
  const existing = await db.execute(sql`
    SELECT id FROM group_members
    WHERE group_id = ${groupId} AND lower(username) = ${username} AND platform = ${platform}
  `);
  if ((existing as unknown[]).length) {
    return NextResponse.json({ error: 'Member already in group.' }, { status: 409 });
  }

  const rows = await db.execute(sql`
    INSERT INTO group_members (id, group_id, platform, username, added_at)
    VALUES (gen_random_uuid(), ${groupId}, ${platform}, ${username}, now())
    RETURNING id, username, platform, added_at
  `);

  const member = (rows as unknown as Record<string, unknown>[])[0];
  return NextResponse.json({ member }, { status: 201 });
}
