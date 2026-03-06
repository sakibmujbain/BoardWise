import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { games } from '@chess/db';
import { eq, and } from 'drizzle-orm';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL ?? 'http://localhost:8000';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  // Verify the game belongs to this user
  const [game] = await db
    .select({ id: games.id, pgn: games.pgn })
    .from(games)
    .where(and(eq(games.id, id), eq(games.userId, session.user.id)))
    .limit(1);

  if (!game) {
    return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  }

  if (!game.pgn) {
    return NextResponse.json({ error: 'Game has no PGN — cannot analyze' }, { status: 422 });
  }

  try {
    const res = await fetch(`${ANALYSIS_SERVICE_URL}/analyze/game/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'fast' }),
      signal: AbortSignal.timeout(180_000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return NextResponse.json(
        { error: `Analysis service error: ${res.status}`, detail: text.slice(0, 200) },
        { status: 502 }
      );
    }

    const result = await res.json();
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'Analysis service unreachable', detail: message }, { status: 503 });
  }
}
