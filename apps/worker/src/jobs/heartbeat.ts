const ANALYSIS_SERVICE_URL = process.env.ANALYSIS_SERVICE_URL ?? 'http://localhost:8000';

export async function handleHeartbeat(): Promise<void> {
  const res = await fetch(`${ANALYSIS_SERVICE_URL}/health`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Analysis service health check failed: ${res.status}`);
  console.log('[heartbeat] Analysis service is alive');
}
