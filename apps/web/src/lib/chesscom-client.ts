import {
  PUBAPI_BASE_URL,
  type ChesscomPlayer,
  type ChesscomArchives,
  type ChesscomMonthlyGames,
} from '@chess/shared';

const USER_AGENT =
  process.env.CHESSCOM_USER_AGENT || 'ChessInsights/1.0 (chess-insights-webapp)';

const etagCache = new Map<string, { etag: string; data: unknown }>();

async function fetchWithRetry(
  url: string,
  opts: { maxRetries?: number; baseDelay?: number } = {},
): Promise<Response> {
  const { maxRetries = 3, baseDelay = 1000 } = opts;
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT };

  const cached = etagCache.get(url);
  if (cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url, { headers });

    if (res.status === 304 && cached) {
      return new Response(JSON.stringify(cached.data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (res.status === 429) {
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    if (res.ok) {
      const etag = res.headers.get('etag');
      if (etag) {
        const data = await res.clone().json();
        etagCache.set(url, { etag, data });
      }
      return res;
    }

    if (res.status >= 500 && attempt < maxRetries) {
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    return res;
  }

  throw new Error(`Failed to fetch ${url} after ${maxRetries + 1} attempts`);
}

export const chesscomClient = {
  async getPlayer(username: string): Promise<ChesscomPlayer | null> {
    const res = await fetchWithRetry(`${PUBAPI_BASE_URL}/player/${username}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`PubAPI error ${res.status}: ${await res.text()}`);
    return res.json();
  },

  async getArchives(username: string): Promise<string[]> {
    const res = await fetchWithRetry(`${PUBAPI_BASE_URL}/player/${username}/games/archives`);
    if (!res.ok) throw new Error(`PubAPI error ${res.status}: ${await res.text()}`);
    const data: ChesscomArchives = await res.json();
    return data.archives;
  },

  async getMonthlyGames(archiveUrl: string): Promise<ChesscomMonthlyGames> {
    const res = await fetchWithRetry(archiveUrl);
    if (!res.ok) throw new Error(`PubAPI error ${res.status}: ${await res.text()}`);
    return res.json();
  },
};
