// In-memory rate limiter — no Redis commands.
// Per-process, which is fine for a small user base on Vercel (typically 1-2 warm instances).
// Entries are cleaned up automatically when they expire.

interface Entry {
  count: number;
  resetAt: number; // epoch ms
}

const store = new Map<string, Entry>();

function getEntry(key: string, windowSecs: number): Entry {
  const now = Date.now();
  const existing = store.get(key);
  if (existing && now < existing.resetAt) return existing;
  const entry: Entry = { count: 0, resetAt: now + windowSecs * 1000 };
  store.set(key, entry);
  return entry;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSecs: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const entry = getEntry(key, windowSecs);
  if (entry.count >= limit) return { allowed: false, remaining: 0 };
  entry.count++;
  return { allowed: true, remaining: limit - entry.count };
}
