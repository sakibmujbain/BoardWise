import 'dotenv/config';
import { Worker } from 'bullmq';
import { QUEUE_NAMES, JOB_TYPES } from '@chess/shared';
import { createRedisConnection } from './lib/redis';
import { handleSyncUser } from './jobs/sync-user';
import { handleSyncHistory } from './jobs/sync-history';
import { handleAnalyzeGame } from './jobs/analyze-game';
import { handleAnalyzeOpponent } from './jobs/analyze-opponent';
import { handleHeartbeat } from './jobs/heartbeat';
import { heartbeatQueue } from './lib/queues';

console.log('[worker] Starting BoardWise Worker...');

// Shared tuning — reduces idle Redis polling and stall-check overhead.
const STALLED_INTERVAL = 5 * 60 * 1000;  // check stalled jobs every 5 min (default: 30s)
const DRAIN_DELAY      = 5_000;           // wait 5s when queue is empty (reduces idle BRPOP loops)

// Auto-remove completed/failed jobs so Redis doesn't accumulate job data.
const JOB_RETENTION = { removeOnComplete: { count: 20 }, removeOnFail: { count: 10 } };

const syncWorker = new Worker(
  QUEUE_NAMES.SYNC,
  async (job) => {
    switch (job.name) {
      case JOB_TYPES.SYNC_USER:
        return handleSyncUser(job);
      case JOB_TYPES.SYNC_HISTORY:
        return handleSyncHistory(job);
      case JOB_TYPES.SYNC_GROUP:
        console.log(`[worker] SYNC_GROUP not yet implemented, job ${job.id}`);
        return;
      default:
        console.warn(`[worker] Unknown sync job: ${job.name}`);
    }
  },
  {
    connection: createRedisConnection(),
    concurrency: 2,
    limiter: { max: 1, duration: 1000 },
    stalledInterval: STALLED_INTERVAL,
    drainDelay: DRAIN_DELAY,
  },
);

const analysisWorker = new Worker(
  QUEUE_NAMES.ANALYSIS,
  async (job) => {
    switch (job.name) {
      case JOB_TYPES.ANALYZE_GAME_FAST:
      case JOB_TYPES.ANALYZE_GAME_DEEP:
        return handleAnalyzeGame(job);
      default:
        console.warn(`[worker] Unknown analysis job: ${job.name}`);
    }
  },
  {
    connection: createRedisConnection(),
    concurrency: 1,
    lockDuration: 300_000,
    stalledInterval: STALLED_INTERVAL,
    drainDelay: DRAIN_DELAY,
  },
);

const opponentWorker = new Worker(
  QUEUE_NAMES.OPPONENT,
  async (job) => {
    if (job.name === JOB_TYPES.ANALYZE_OPPONENT) {
      return handleAnalyzeOpponent(job);
    }
    console.warn(`[worker] Unknown opponent job: ${job.name}`);
  },
  {
    connection: createRedisConnection(),
    concurrency: 1,
    stalledInterval: STALLED_INTERVAL,
    drainDelay: DRAIN_DELAY,
  },
);

const heartbeatWorker = new Worker(
  QUEUE_NAMES.HEARTBEAT,
  async (job) => {
    if (job.name === JOB_TYPES.HEARTBEAT) return handleHeartbeat();
  },
  {
    connection: createRedisConnection(),
    concurrency: 1,
    stalledInterval: STALLED_INTERVAL,
    drainDelay: DRAIN_DELAY,
  },
);

// Reduced from 25 min → 45 min. HF Spaces sleep after ~1h of inactivity so
// 45 min keeps the analysis service warm with half as many heartbeat jobs.
heartbeatQueue.add(
  JOB_TYPES.HEARTBEAT,
  {},
  { repeat: { every: 45 * 60 * 1000 }, jobId: 'hf-keepalive', ...JOB_RETENTION },
).catch((err: unknown) => console.error('[heartbeat] Failed to register repeat job:', err));

syncWorker.on('completed', (job) => {
  console.log(`[worker] ${job.name} completed (${job.id})`);
});

syncWorker.on('failed', (job, err) => {
  console.error(`[worker] ${job?.name} failed (${job?.id}):`, err.message);
});

analysisWorker.on('completed', (job) => {
  console.log(`[worker] ${job.name} completed (${job.id})`);
});

analysisWorker.on('failed', (job, err) => {
  console.error(`[worker] ${job?.name} failed (${job?.id}):`, err.message);
});

opponentWorker.on('completed', (job) => {
  console.log(`[worker] ${job.name} completed (${job.id})`);
});

opponentWorker.on('failed', (job, err) => {
  console.error(`[worker] ${job?.name} failed (${job?.id}):`, err.message);
});

async function shutdown() {
  console.log('[worker] Shutting down...');
  await syncWorker.close();
  await analysisWorker.close();
  await opponentWorker.close();
  await heartbeatWorker.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('[worker] Ready — listening on queues:', Object.values(QUEUE_NAMES).join(', '));
