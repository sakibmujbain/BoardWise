import IORedis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Worker-side Redis is used only for best-effort cache invalidation. It must
// never retry-storm or spam logs if the host can't reach Redis (the HF Space's
// egress to Upstash can time out). So: connect lazily, fail fast, do NOT
// auto-reconnect, and swallow errors (the caller treats failure as a no-op).
export function createRedisConnection() {
  const redis = new IORedis(REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 4000,
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    enableOfflineQueue: false,
    retryStrategy: () => null, // one attempt, then give up — no reconnect storm
  });
  // Prevent ioredis "Unhandled error event" log spam; the caller handles failure.
  redis.on('error', () => {});
  return redis;
}
