import { getRedis } from './redis';

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSecs: number,
): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const redis = getRedis();
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSecs);
    if (count > limit) {
      await redis.decr(key);
      return { allowed: false, remaining: 0 };
    }
    return { allowed: true, remaining: limit - count };
  } catch {
    return { allowed: false, remaining: 0 }; // fail closed
  }
}
