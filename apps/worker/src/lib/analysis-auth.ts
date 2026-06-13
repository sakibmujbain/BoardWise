// Shared secret sent on every call to the analysis service so its /analyze/*
// endpoints aren't publicly callable. Set ANALYSIS_TOKEN on both the worker and
// the analysis service (same value). Empty = no header (local dev).
export function analysisAuthHeaders(): Record<string, string> {
  const token = process.env.ANALYSIS_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
