/**
 * DB-polling job runner — replaces BullMQ to eliminate Redis usage.
 *
 * Instead of 4 BullMQ workers holding ~17 idle Redis connections and polling
 * Redis every few seconds (which burned the Upstash free tier), this polls
 * three Postgres tables for queued work using `FOR UPDATE SKIP LOCKED` for
 * atomic claims. Zero Redis commands.
 *
 *   analysis_jobs        status: queued → running → completed/failed
 *   sync_runs            status: pending → running → completed/failed
 *   opponent_profiles    stockfish_status: queued → running → completed/failed
 */
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { handleSyncUser } from './jobs/sync-user';
import { handleAnalyzeGame } from './jobs/analyze-game';
import { handleAnalyzeOpponent } from './jobs/analyze-opponent';
import { handleHeartbeat } from './jobs/heartbeat';

const POLL_INTERVAL_MS = 4000;
const HEARTBEAT_INTERVAL_MS = 45 * 60 * 1000;
const OPPONENT_GAME_COUNT = 25;

let running = true;
let lastHeartbeat = 0;

// ── Atomic claim helpers ───────────────────────────────────────────────────────

/** Claim the oldest queued analysis job. Returns null if none. */
async function claimAnalysisJob(): Promise<{ gameId: string; mode: 'fast' | 'deep' } | null> {
  const rows = await db.execute(sql`
    UPDATE analysis_jobs SET status = 'running'
    WHERE id = (
      SELECT id FROM analysis_jobs
      WHERE status = 'queued'
      ORDER BY created_at ASC
      LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING game_id, mode
  `);
  const row = (rows as unknown as Array<{ game_id: string; mode: 'fast' | 'deep' }>)[0];
  return row ? { gameId: row.game_id, mode: row.mode } : null;
}

/** Claim the oldest pending sync run. Returns null if none. */
async function claimSyncJob(): Promise<{ id: string; userId: string } | null> {
  const rows = await db.execute(sql`
    UPDATE sync_runs SET status = 'running', started_at = NOW()
    WHERE id = (
      SELECT id FROM sync_runs
      WHERE status = 'pending'
      ORDER BY created_at ASC
      LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING id, user_id
  `);
  const row = (rows as unknown as Array<{ id: string; user_id: string }>)[0];
  return row ? { id: row.id, userId: row.user_id } : null;
}

/** Claim the oldest queued opponent analysis. Returns null if none. */
async function claimOpponentJob(): Promise<{ username: string; platform: string } | null> {
  const rows = await db.execute(sql`
    UPDATE opponent_profiles SET stockfish_status = 'running', updated_at = NOW()
    WHERE id = (
      SELECT id FROM opponent_profiles
      WHERE stockfish_status = 'queued'
      ORDER BY updated_at ASC
      LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING username, platform
  `);
  const row = (rows as unknown as Array<{ username: string; platform: string }>)[0];
  return row ? { username: row.username, platform: row.platform } : null;
}

// ── Job processors ──────────────────────────────────────────────────────────────

async function processAnalysisJob(): Promise<boolean> {
  const job = await claimAnalysisJob();
  if (!job) return false;
  try {
    await handleAnalyzeGame(job.gameId, job.mode);
    // Python /analyze/review/ sets status='completed' itself on success.
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[poller] analysis job failed for game ${job.gameId}:`, msg);
    await db.execute(sql`
      UPDATE analysis_jobs SET status = 'failed', error = ${msg}, finished_at = NOW()
      WHERE game_id = ${job.gameId} AND mode = ${job.mode}
    `);
  }
  return true;
}

async function processSyncJob(): Promise<boolean> {
  const job = await claimSyncJob();
  if (!job) return false;

  // Resolve username from the linked chess.com account
  const accRows = await db.execute(sql`
    SELECT username FROM chess_accounts
    WHERE user_id = ${job.userId} AND platform = 'chesscom'
    LIMIT 1
  `);
  const username = (accRows as unknown as Array<{ username: string }>)[0]?.username;

  if (!username) {
    await db.execute(sql`
      UPDATE sync_runs SET status = 'failed', error = 'No chess.com account linked', finished_at = NOW()
      WHERE id = ${job.id}
    `);
    return true;
  }

  try {
    await handleSyncUser(job.id, job.userId, username);
  } catch (err) {
    // handleSyncUser already marks the row failed; just log here
    console.error('[poller] sync job error:', err instanceof Error ? err.message : err);
  }
  return true;
}

async function processOpponentJob(): Promise<boolean> {
  const job = await claimOpponentJob();
  if (!job) return false;
  try {
    await handleAnalyzeOpponent(job.username, job.platform, OPPONENT_GAME_COUNT);
    // Python opponent service manages stockfish_status → completed/failed.
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[poller] opponent job failed for ${job.username}:`, msg);
    await db.execute(sql`
      UPDATE opponent_profiles
      SET stockfish_status = 'failed', stockfish_error = ${msg}, updated_at = NOW()
      WHERE lower(username) = lower(${job.username}) AND platform = ${job.platform}
    `);
  }
  return true;
}

async function maybeHeartbeat(): Promise<void> {
  if (Date.now() - lastHeartbeat < HEARTBEAT_INTERVAL_MS) return;
  lastHeartbeat = Date.now();
  try {
    await handleHeartbeat();
  } catch (err) {
    console.error('[poller] heartbeat failed:', err instanceof Error ? err.message : err);
  }
}

// ── Main loop ─────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Fast lane: user-facing sync (+ heartbeat). Kept off the engine lane so an
// onboarding sync is never stuck behind a backlog of slow analysis jobs.
async function syncLane(): Promise<void> {
  while (running) {
    try {
      await maybeHeartbeat();
      const didWork = await processSyncJob();
      if (!didWork) await sleep(POLL_INTERVAL_MS);
    } catch (err) {
      console.error('[poller] sync lane error:', err instanceof Error ? err.message : err);
      await sleep(POLL_INTERVAL_MS);
    }
  }
}

// Slow lane: engine-bound work (game review + opponent analysis). These share a
// single lane so we never fire two requests at the single Stockfish engine at
// once; analysis is prioritized over opponent within the lane.
async function workLane(): Promise<void> {
  while (running) {
    try {
      const didWork = (await processAnalysisJob()) || (await processOpponentJob());
      if (!didWork) await sleep(POLL_INTERVAL_MS);
    } catch (err) {
      console.error('[poller] work lane error:', err instanceof Error ? err.message : err);
      await sleep(POLL_INTERVAL_MS);
    }
  }
}

export async function runPoller(): Promise<void> {
  console.log('[poller] DB-polling job runner started (sync + work lanes)');
  // Fire an immediate heartbeat to wake the analysis service on boot
  lastHeartbeat = 0;

  // Two concurrent lanes in one process. Analysis is an awaited HTTP call, so
  // the event loop stays free during it — a pending sync is claimed and run
  // within a poll tick even while the analysis queue is draining. Claims use
  // FOR UPDATE SKIP LOCKED, so the lanes can never grab the same row.
  await Promise.all([syncLane(), workLane()]);
}

export function stopPoller(): void {
  running = false;
}
