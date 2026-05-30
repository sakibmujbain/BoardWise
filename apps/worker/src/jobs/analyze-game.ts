import { Job } from 'bullmq';
import type { AnalyzeGameJobData } from '../lib/queues';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL;
if (!ANALYSIS_SERVICE_URL) throw new Error('ANALYSIS_SERVICE_URL env var is required');

export async function handleAnalyzeGame(job: Job<AnalyzeGameJobData>): Promise<void> {
  const { gameId, mode } = job.data;
  console.log(`[analyze-game] Starting ${mode} analysis for game ${gameId}`);

  const response = await fetch(
    `${ANALYSIS_SERVICE_URL}/analyze/game/${gameId}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
      signal: AbortSignal.timeout(210_000), // 3.5 min hard timeout
    },
  );

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Analysis service responded ${response.status} for game ${gameId}: ${body.slice(0, 200)}`,
    );
  }

  const result = await response.json();
  console.log(
    `[analyze-game] ${mode} analysis done for game ${gameId} — ` +
      `${result.positions_analyzed} positions, ${result.turning_points?.length ?? 0} turning points`,
  );
}
