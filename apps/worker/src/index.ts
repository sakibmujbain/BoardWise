import 'dotenv/config';
import { Worker } from 'bullmq';
import { QUEUE_NAMES, JOB_TYPES } from '@chess/shared';
import { createRedisConnection } from './lib/redis';
import { handleSyncUser } from './jobs/sync-user';
import { handleAnalyzeGame } from './jobs/analyze-game';
import { handleAnalyzeOpponent } from './jobs/analyze-opponent';

console.log('[worker] Starting BoardWise Worker...');

const syncWorker = new Worker(
  QUEUE_NAMES.SYNC,
  async (job) => {
    switch (job.name) {
      case JOB_TYPES.SYNC_USER:
        return handleSyncUser(job);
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
    // Analysis can take up to 210s — lock must outlast the job or another worker
    // will pick it up mid-run and execute it twice. 300s gives a comfortable margin.
    lockDuration: 300_000,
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
  { connection: createRedisConnection(), concurrency: 1 },
);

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
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('[worker] Ready — listening on queues:', Object.values(QUEUE_NAMES).join(', '));
