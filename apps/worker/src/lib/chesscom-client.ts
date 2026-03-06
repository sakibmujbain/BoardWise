import {
  PUBAPI_BASE_URL,
  type ChesscomPlayer,
  type ChesscomArchives,
  type ChesscomMonthlyGames,
} from '@chess/shared';

const USER_AGENT =
  process.env.CHESSCOM_USER_AGENT || 'ChessInsights/1.0 (chess-insights-webapp)';

const RATE_LIMIT_DELAY_MS = 500;
let lastRequestTime = 0;

async function rateLimitedFetch(url: string, maxRetries = 3): Promise<Response> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const now = Date.now();
    const wait = RATE_LIMIT_DELAY_MS - (now - lastRequestTime);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestTime = Date.now();

    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
    });

    if (res.status === 429) {
      const delay = 1000 * Math.pow(2, attempt);
      console.warn(`[chesscom] 429 on ${url}, retrying in ${delay}ms`);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    if (res.status >= 500 && attempt < maxRetries) {
      const delay = 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    return res;
  }

  throw new Error(`Failed to fetch ${url} after ${maxRetries + 1} attempts`);
}

export const chesscomClient = {
  async getPlayer(username: string): Promise<ChesscomPlayer | null> {
    const res = await rateLimitedFetch(`${PUBAPI_BASE_URL}/player/${username}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`PubAPI error ${res.status}`);
    return res.json();
  },

  async getArchives(username: string): Promise<string[]> {
    const res = await rateLimitedFetch(`${PUBAPI_BASE_URL}/player/${username}/games/archives`);
    if (!res.ok) throw new Error(`PubAPI error ${res.status}`);
    const data: ChesscomArchives = await res.json();
    return data.archives;
  },

  async getMonthlyGames(archiveUrl: string): Promise<ChesscomMonthlyGames> {
    const res = await rateLimitedFetch(archiveUrl);
    if (!res.ok) throw new Error(`PubAPI error ${res.status}`);
    return res.json();
  },
};
