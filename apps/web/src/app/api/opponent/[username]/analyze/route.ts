import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getRedis } from '@/lib/redis';
import { Queue } from 'bullmq';
import { QUEUE_NAMES, JOB_TYPES } from '@chess/shared';
import { chesscomClient } from '@/lib/chesscom-client';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { invalidateByPrefix } from '@/lib/cache';

const DAILY_LIMIT = 5;
const CACHE_HOURS = 24;
const GAME_COUNT = 25;

// Singleton — avoid creating a new BullMQ connection on every request
let _opponentQueue: Queue | null = null;
function getOpponentQueue(): Queue {
  if (!_opponentQueue) {
    _opponentQueue = new Queue(QUEUE_NAMES.OPPONENT, { connection: getRedis() });
  }
  return _opponentQueue;
}

function dailyKey(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  return `opponent:daily:${userId}:${today}`;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { username } = await params;
  const uname = username.toLowerCase();
  const userId = session.user.id;

  const player = await chesscomClient.getPlayer(uname);
  if (!player) return NextResponse.json({ error: 'Player not found on Chess.com' }, { status: 404 });

  const redis = getRedis();

  // Distributed lock prevents two simultaneous requests from both passing
  // the in-flight DB check before either has inserted the DB row.
  const lockKey = `opponent:lock:${uname}`;
  const locked = await redis.set(lockKey, '1', 'EX', 30, 'NX');
  if (!locked) {
    return NextResponse.json(
      { error: `Analysis for ${uname} is already being queued. Please wait.`, cooldown: true },
      { status: 409 },
    );
  }

  try {
    // INCR atomically first to avoid race condition on the daily limit.
    const dKey = dailyKey(userId);
    const newCount = await redis.incr(dKey);
    if (newCount === 1) await redis.expire(dKey, 60 * 60 * 26);

    if (newCount > DAILY_LIMIT) {
      await redis.decr(dKey);
      return NextResponse.json(
        {
          error: `Daily limit reached. You can run ${DAILY_LIMIT} opponent analyses per day.`,
          remaining: 0,
        },
        { status: 429 },
      );
    }

    const cooldownKey = `opponent:cooldown:${uname}`;
    const cooldownHit = await redis.get(cooldownKey);
    if (cooldownHit) {
      await redis.decr(dKey);
      return NextResponse.json(
        {
          error: `${uname} was analyzed recently. Refresh available in ${CACHE_HOURS}h.`,
          cooldown: true,
        },
        { status: 429 },
      );
    }

    // Reject if an analysis is already in-flight for this opponent
    const inFlight = await db.execute(sql`
      SELECT stockfish_status FROM opponent_profiles
      WHERE platform = 'chesscom' AND lower(username) = ${uname}
        AND stockfish_status IN ('queued', 'running')
      LIMIT 1
    `);
    if ((inFlight as unknown[]).length) {
      await redis.decr(dKey);
      return NextResponse.json(
        { error: `Analysis for ${uname} is already in progress. Poll status to check.`, cooldown: true },
        { status: 409 },
      );
    }

    await db.execute(sql`
      INSERT INTO opponent_profiles (platform, username, stockfish_status)
      VALUES ('chesscom', ${uname}, 'queued')
      ON CONFLICT (platform, username) DO UPDATE
        SET stockfish_status = 'queued',
            stockfish_error  = NULL,
            updated_at       = NOW()
    `);

    await invalidateByPrefix(`opponent:battleplan:${uname}:`);

    const queue = getOpponentQueue();
    await queue.add(
      JOB_TYPES.ANALYZE_OPPONENT,
      { username: uname, platform: 'chesscom', requestedByUserId: userId, gameCount: GAME_COUNT },
      { attempts: 2, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { count: 10 }, removeOnFail: { count: 5 } },
    );

    await redis.setex(cooldownKey, 60 * 60 * CACHE_HOURS, '1');

    return NextResponse.json({
      queued: true,
      username: uname,
      remaining: Math.max(0, DAILY_LIMIT - newCount),
      message: `Stockfish analysis queued for ${uname}. Poll status to check progress.`,
    });
  } finally {
    await redis.del(lockKey);
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { username } = await params;
    const uname = username.toLowerCase();
    const userId = session.user.id;

    const rows = await db.execute(sql`
      SELECT stockfish_status, stockfish_games_analyzed, last_stockfish_at, stockfish_error
      FROM opponent_profiles
      WHERE platform = 'chesscom' AND lower(username) = ${uname}
    `);
    const profile = (rows as unknown as Array<Record<string, unknown>>)[0] ?? null;

    const dailyCountRaw = await getRedis().get(dailyKey(userId)).catch(() => null);
    const remaining = DAILY_LIMIT - parseInt(dailyCountRaw ?? '0', 10);

    return NextResponse.json({
      status: profile?.stockfish_status ?? 'none',
      gamesAnalyzed: profile?.stockfish_games_analyzed ?? 0,
      lastAnalyzedAt: profile?.last_stockfish_at ?? null,
      error: profile?.stockfish_error ?? null,
      dailyRemaining: Math.max(0, remaining),
    });
  } catch (err) {
    console.error('[opponent-analyze GET]', err);
    return NextResponse.json({
      status: 'none',
      gamesAnalyzed: 0,
      lastAnalyzedAt: null,
      error: null,
      dailyRemaining: DAILY_LIMIT,
    });
  }
}
