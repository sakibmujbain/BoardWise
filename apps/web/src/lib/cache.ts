/**
 * Thin Redis-backed cache helper.
 * Falls back gracefully (passes through to fn) if Redis is unavailable.
 */
import { getRedis } from './redis';

export async function getCached<T>(
  key: string,
  ttlSeconds: number,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const redis = getRedis();
    const raw = await redis.get(key);
    if (raw !== null) return JSON.parse(raw) as T;

    const value = await fn();
    await redis.setex(key, ttlSeconds, JSON.stringify(value));
    return value;
  } catch {
    // Redis unavailable — bypass cache
    return fn();
  }
}

export async function invalidateByPrefix(prefix: string): Promise<void> {
  try {
    const redis = getRedis();
    // SCAN instead of KEYS: non-blocking on the server, bounded reply sizes.
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = next;
      if (keys.length > 0) await redis.del(...keys);
    } while (cursor !== '0');
  } catch {
    // ignore
  }
}

export async function invalidateKey(key: string): Promise<void> {
  try {
    await getRedis().del(key);
  } catch {
    // ignore
  }
}
