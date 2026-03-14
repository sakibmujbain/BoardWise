'use client';

import { useSession } from 'next-auth/react';
import { useState, useEffect, useCallback } from 'react';
import { LinkIcon, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { SyncButton } from '@/components/dashboard/sync-button';

interface ChessAccount {
  id: string;
  platform: string;
  username: string;
  lastSyncAt: string | null;
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [accounts, setAccounts] = useState<ChessAccount[]>([]);
  const [fetchingAccounts, setFetchingAccounts] = useState(true);

  const fetchAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/account/chesscom');
      const data = await res.json();
      setAccounts(data.accounts || []);
    } catch {
      /* ignore */
    } finally {
      setFetchingAccounts(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  async function handleLink(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/account/chesscom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Failed to link account');
      } else {
        setSuccess(`Successfully linked Chess.com account: ${data.account.username}`);
        setUsername('');
        fetchAccounts();
      }
    } catch {
      setError('Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">Manage your account and linked chess platforms.</p>
      </div>

      {/* Profile */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-lg font-semibold">Profile</h2>
        <div className="grid gap-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Email</span>
            <span>{session?.user?.email}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Name</span>
            <span>{session?.user?.name || '—'}</span>
          </div>
        </div>
      </section>

      {/* Linked Accounts */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Linked Chess Accounts</h2>
          <SyncButton />
        </div>

        {fetchingAccounts ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading accounts...
          </div>
        ) : accounts.length > 0 ? (
          <div className="space-y-3">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between rounded-lg border border-border bg-background p-3"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-sm font-medium">{acc.username}</p>
                    <p className="text-xs text-muted-foreground">
                      Chess.com
                      {acc.lastSyncAt
                        ? ` · Last synced ${new Date(acc.lastSyncAt).toLocaleDateString()}`
                        : ' · Never synced'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleLink} className="space-y-3">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 p-3 text-sm text-primary">
              <CheckCircle className="h-4 w-4 shrink-0" />
              {success}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Chess.com username"
              className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={loading || !username.trim()}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LinkIcon className="h-4 w-4" />
              )}
              {accounts.length > 0 ? 'Update' : 'Link'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
