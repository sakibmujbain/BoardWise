import type { Job } from 'bullmq';
import { PUBAPI_BASE_URL } from '@chess/shared';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL;
if (!ANALYSIS_SERVICE_URL) throw new Error('ANALYSIS_SERVICE_URL env var is required');
const USER_AGENT = process.env.CHESSCOM_USER_AGENT ?? 'BoardWise/1.0';

export interface AnalyzeOpponentJobData {
  username: string;
  platform: string;
  requestedByUserId: string;
  gameCount: number;
}

function extractColorFromPgn(pgn: string, username: string): string {
  const whiteMatch = pgn.match(/\[White\s+"([^"]+)"\]/);
  const white = whiteMatch?.[1] ?? '';
  return white.toLowerCase() === username.toLowerCase() ? 'white' : 'black';
}

async function fetchRecentPgns(
  username: string,
  maxGames: number,
): Promise<{ pgns: string[]; colors: string[] }> {
  const now = new Date();
  const months: string[] = [];
  for (let i = 0; i < 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(
      `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
    );
  }

  const pgns: string[] = [];
  const colors: string[] = [];

  for (const ym of months) {
    if (pgns.length >= maxGames) break;
    const url = `${PUBAPI_BASE_URL}/player/${username.toLowerCase()}/games/${ym}`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) continue;
      const data = await res.json();
      const games: Array<{ pgn?: string; time_class?: string }> = data.games ?? [];
      for (const g of games.reverse()) {
        if (pgns.length >= maxGames) break;
        if (!g.pgn || g.time_class === 'daily') continue;
        pgns.push(g.pgn);
        colors.push(extractColorFromPgn(g.pgn, username));
      }
    } catch {
      // ignore individual month failures
    }
  }

  return { pgns, colors };
}

export async function handleAnalyzeOpponent(job: Job<AnalyzeOpponentJobData>) {
  const { username, platform, gameCount } = job.data;
  console.log(`[worker] ANALYZE_OPPONENT start: ${username}`);

  const { pgns, colors } = await fetchRecentPgns(username, gameCount);
  if (pgns.length === 0) {
    console.warn(`[worker] No PGNs found for opponent ${username}`);
    return;
  }

  console.log(`[worker] Submitting ${pgns.length} PGNs for ${username} to analysis service`);

  const res = await fetch(
    `${ANALYSIS_SERVICE_URL}/analyze/opponent/${encodeURIComponent(username.toLowerCase())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform, pgns, player_colors: colors }),
    },
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Analysis service error ${res.status}: ${err}`);
  }

  const result = await res.json();
  console.log(`[worker] ANALYZE_OPPONENT submitted: ${username} → status=${result.status}`);
}
