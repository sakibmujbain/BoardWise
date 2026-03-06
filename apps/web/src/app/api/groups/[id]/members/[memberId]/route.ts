import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const { id: groupId, memberId } = await params;

  // Verify ownership
  const ownerCheck = await db.execute(sql`
    SELECT id FROM groups WHERE id = ${groupId} AND owner_user_id = ${userId}
  `);
  if (!(ownerCheck as unknown[]).length) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  await db.execute(sql`
    DELETE FROM group_members WHERE id = ${memberId} AND group_id = ${groupId}
  `);
  return NextResponse.json({ ok: true });
}
