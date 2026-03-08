'use client';

import { useState } from 'react';

export function SyncButton({ onSyncComplete }: { onSyncComplete?: () => void }) {
  const [syncing, setSyncing] = useState(false);
  const [status,  setStatus]  = useState<'idle' | 'success' | 'error'>('idle');
  const [msg,     setMsg]     = useState('');

  async function handleSync() {
    setSyncing(true);
    setStatus('idle');
    setMsg('');
    try {
      const res  = await fetch('/api/sync/run', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || 'Sync failed');
        setStatus('error');
        setSyncing(false);
        return;
      }
      setStatus('success');
      setMsg('Queued — games will appear shortly');
      setTimeout(() => {
        setSyncing(false);
        setStatus('idle');
        setMsg('');
        onSyncComplete?.();
      }, 3000);
    } catch {
      setMsg('Failed to start sync');
      setStatus('error');
      setSyncing(false);
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {msg && (
        <span style={{
          fontSize: 12,
          color: status === 'error' ? '#ef4444' : '#22c55e',
          opacity: 0.8,
          background: status === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)',
          border: `1px solid ${status === 'error' ? 'rgba(239,68,68,0.25)' : 'rgba(34,197,94,0.25)'}`,
          padding: '5px 12px', borderRadius: 99,
        }}>
          {status === 'success' ? '✓ ' : '✕ '}{msg}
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
        {syncing ? 'Syncing…' : 'Sync Games'}
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </button>
    </div>
  );
}