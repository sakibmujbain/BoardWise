import { analysisAuthHeaders } from '../lib/analysis-auth';

const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL;
if (!ANALYSIS_SERVICE_URL) throw new Error('ANALYSIS_SERVICE_URL env var is required');

export async function handleAnalyzeGame(gameId: string, mode: 'fast' | 'deep'): Promise<void> {
  console.log(`[analyze-game] Starting ${mode} analysis for game ${gameId}`);

  // Use /analyze/review/ — stores per-ply positions (analysis_positions) needed for
  // the move-by-move board. /analyze/game/ only stores the summary.
  const deep = mode === 'deep';
  const url = `${ANALYSIS_SERVICE_URL}/analyze/review/${gameId}${deep ? '?deep=true' : ''}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: analysisAuthHeaders(),
    signal: AbortSignal.timeout(210_000),
  });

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
