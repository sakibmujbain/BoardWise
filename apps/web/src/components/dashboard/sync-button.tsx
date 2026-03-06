'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SyncButton({ onSyncComplete }: { onSyncComplete?: () => void }) {
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSync() {
    setSyncing(true);
    setStatus(null);

    try {
      const res = await fetch('/api/sync/run', { method: 'POST' });
      const data = await res.json();

      if (!res.ok) {
        setStatus(data.error || 'Sync failed');
        setSyncing(false);
        return;
      }

      setStatus('Sync queued — games will appear shortly');

      setTimeout(() => {
        setSyncing(false);
        setStatus(null);
        onSyncComplete?.();
      }, 3000);
    } catch {
      setStatus('Failed to start sync');
      setSyncing(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={handleSync}
        disabled={syncing}
        className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        <RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} />
        {syncing ? 'Syncing...' : 'Sync Games'}
      </button>
      {status && <span className="text-sm text-muted-foreground">{status}</span>}
    </div>
  );
}
