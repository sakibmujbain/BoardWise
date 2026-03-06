import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';

export async function GET(_req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const rows = await db.execute(sql`
    SELECT g.id, g.name, g.created_at,
           COUNT(gm.id)::int AS member_count
    FROM groups g
    LEFT JOIN group_members gm ON gm.group_id = g.id
    WHERE g.owner_user_id = ${userId}
    GROUP BY g.id, g.name, g.created_at
    ORDER BY g.created_at DESC
  `);

  return NextResponse.json({ groups: rows as unknown[] });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const body = await req.json().catch(() => ({})) as { name?: string };
  const name = (body.name ?? '').trim();
  if (!name || name.length < 2 || name.length > 60) {
    return NextResponse.json({ error: 'Group name must be 2–60 characters.' }, { status: 422 });
  }

  const rows = await db.execute(sql`
    INSERT INTO groups (id, owner_user_id, name, created_at)
    VALUES (gen_random_uuid(), ${userId}, ${name}, now())
    RETURNING id, name, created_at
  `);

  const group = (rows as unknown as Record<string, unknown>[])[0];
  return NextResponse.json({ group }, { status: 201 });
}
