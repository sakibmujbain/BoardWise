import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const { id } = await params;

  const groupRows = await db.execute(sql`
    SELECT id, name, created_at, owner_user_id
    FROM groups WHERE id = ${id} AND owner_user_id = ${userId}
  `);
  const group = (groupRows as unknown as Record<string, unknown>[])[0];
  if (!group) return NextResponse.json({ error: 'Group not found' }, { status: 404 });

  const memberRows = await db.execute(sql`
    SELECT id, username, platform, added_at
    FROM group_members WHERE group_id = ${id}
    ORDER BY added_at ASC
  `);

  return NextResponse.json({ group, members: memberRows as unknown[] });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const { id } = await params;

  await db.execute(sql`
    DELETE FROM groups WHERE id = ${id} AND owner_user_id = ${userId}
  `);
  return NextResponse.json({ ok: true });
}
