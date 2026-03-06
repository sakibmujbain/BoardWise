import { NextResponse } from 'next/server';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { getRedis } from '@/lib/redis';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL ?? 'http://localhost:8000';

interface ServiceHealth {
  status: 'ok' | 'degraded' | 'down';
  latencyMs?: number;
  detail?: string;
}

async function checkDatabase(): Promise<ServiceHealth> {
  const t = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    return { status: 'ok', latencyMs: Date.now() - t };
  } catch (err) {
    return { status: 'down', detail: err instanceof Error ? err.message : String(err) };
  }
}

async function checkRedis(): Promise<ServiceHealth> {
  const t = Date.now();
  try {
    const redis = getRedis();
    await redis.ping();
    return { status: 'ok', latencyMs: Date.now() - t };
  } catch (err) {
    return { status: 'degraded', detail: err instanceof Error ? err.message : String(err) };
  }
}

async function checkAnalysisService(): Promise<ServiceHealth> {
  const t = Date.now();
  try {
    const res = await fetch(`${ANALYSIS_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - t;
    if (!res.ok) return { status: 'degraded', latencyMs, detail: `HTTP ${res.status}` };
    const body = await res.json() as { status?: string; stockfish?: string };
    return {
      status: body.status === 'ok' ? 'ok' : 'degraded',
      latencyMs,
      detail: body.stockfish ? `Stockfish: ${body.stockfish}` : undefined,
    };
  } catch (err) {
    return { status: 'down', detail: err instanceof Error ? err.message : String(err) };
  }
}

export async function GET() {
  const [database, redis, analysis] = await Promise.all([
    checkDatabase(),
    checkRedis(),
    checkAnalysisService(),
  ]);

  const services = { database, redis, analysis };
  const allOk = Object.values(services).every((s) => s.status === 'ok');
  const anyDown = Object.values(services).some((s) => s.status === 'down');
  const overall = allOk ? 'ok' : anyDown ? 'degraded' : 'degraded';

  return NextResponse.json(
    {
      status: overall,
      timestamp: new Date().toISOString(),
      services,
    },
    { status: overall === 'ok' ? 200 : 503 }
  );
}
