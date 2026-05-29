'use client';

import { useEffect, useRef, useState } from 'react';

interface SyncProgress {
  archivesProcessed: number;
  archivesTotal: number;
  gamesProcessed: number;
}

export function SyncButton({ onSyncComplete }: { onSyncComplete?: () => void }) {
  const [syncing, setSyncing]     = useState(false);
  const [status, setStatus]       = useState<'idle' | 'success' | 'error'>('idle');
  const [msg, setMsg]             = useState('');
  const [progress, setProgress]   = useState<SyncProgress | null>(null);
  const pollRef                   = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  useEffect(() => () => stopPolling(), []);

  function startPolling(jobId: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res  = await fetch(`/api/sync/status?jobId=${encodeURIComponent(jobId)}`);
        const data = await res.json() as { runs?: Array<{ status: string }>; progress?: SyncProgress | null };

        if (data.progress) setProgress(data.progress);

        const latestRun = data.runs?.[0];
        if (latestRun?.status === 'completed') {
          stopPolling();
          setProgress(null);
          setStatus('success');
          setMsg('Sync complete');
          setSyncing(false);
          onSyncComplete?.();
          setTimeout(() => { setStatus('idle'); setMsg(''); }, 4000);
        } else if (latestRun?.status === 'failed') {
          stopPolling();
          setProgress(null);
          setStatus('error');
          setMsg('Sync failed — check worker logs');
          setSyncing(false);
        }
      } catch {
        // ignore transient poll errors
      }
    }, 2000);
  }

  async function handleSync() {
    setSyncing(true);
    setStatus('idle');
    setMsg('');
    setProgress(null);
    try {
      const res  = await fetch('/api/sync/run', { method: 'POST' });
      const data = await res.json() as { jobId?: string; error?: string };
      if (!res.ok) {
        setMsg(data.error ?? 'Sync failed');
        setStatus('error');
        setSyncing(false);
        return;
      }
      if (data.jobId) startPolling(data.jobId);
    } catch {
      setMsg('Failed to start sync');
      setStatus('error');
      setSyncing(false);
    }
  }

  const progressLabel = progress
    ? progress.archivesTotal > 0
      ? `Archive ${progress.archivesProcessed}/${progress.archivesTotal} · ${progress.gamesProcessed} games found`
      : `${progress.gamesProcessed} games found…`
    : 'Syncing…';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {(msg || (syncing && progress)) && (
        <span style={{
          fontSize: 12,
          color: status === 'error' ? '#ef4444' : '#22c55e',
          opacity: 0.8,
          background: status === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)',
          border: `1px solid ${status === 'error' ? 'rgba(239,68,68,0.25)' : 'rgba(34,197,94,0.25)'}`,
          padding: '5px 12px', borderRadius: 99,
        }}>
          {status === 'success' ? '✓ ' : status === 'error' ? '✕ ' : ''}{msg || progressLabel}
        </span>
      )}

      <button
        onClick={handleSync}
        disabled={syncing}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 20px', borderRadius: 12,
          background: syncing
            ? 'rgba(34,197,94,0.15)'
            : 'linear-gradient(135deg,#22c55e,#16a34a)',
          border: syncing
            ? '1px solid rgba(34,197,94,0.3)'
            : '1px solid transparent',
          color: syncing ? '#22c55e' : '#000',
          fontSize: 13, fontWeight: 700, cursor: syncing ? 'not-allowed' : 'pointer',
          fontFamily: 'inherit',
          boxShadow: syncing ? 'none' : '0 0 20px rgba(34,197,94,0.3), 0 2px 8px rgba(0,0,0,0.3)',
          transition: 'all 0.2s ease',
          opacity: syncing ? 0.8 : 1,
        }}
        onMouseEnter={e => {
          if (!syncing) {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 0 28px rgba(34,197,94,0.45), 0 4px 12px rgba(0,0,0,0.4)';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
          }
        }}
        onMouseLeave={e => {
          if (!syncing) {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 0 20px rgba(34,197,94,0.3), 0 2px 8px rgba(0,0,0,0.3)';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
          }
        }}
      >
        <span style={{
          display: 'inline-block',
          animation: syncing ? 'spin 0.8s linear infinite' : 'none',
          fontSize: 14,
        }}>
          {syncing ? '↻' : '⟳'}
        </span>
        {syncing ? progressLabel : 'Sync Games'}
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </button>
    </div>
  );
}
