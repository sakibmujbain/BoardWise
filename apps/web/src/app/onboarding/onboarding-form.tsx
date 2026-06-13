'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function OnboardingForm({ name }: { name?: string | null }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const firstName = (name ?? '').trim().split(' ')[0] || '';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const u = username.trim();
    if (!u) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/account/chesscom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not link that account. Check the username and try again.');
        setLoading(false);
        return;
      }
      // Kick off the first sync (best-effort) so the dashboard fills in, then go.
      await fetch('/api/sync/run', { method: 'POST' }).catch(() => {});
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#060a08',
        padding: 24,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* subtle grid backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'linear-gradient(rgba(34,197,94,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(34,197,94,0.03) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 460,
          background: 'rgba(255,255,255,0.035)',
          border: '1px solid rgba(34,197,94,0.18)',
          borderRadius: 20,
          padding: '40px 36px',
          backdropFilter: 'blur(24px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 8px 40px rgba(0,0,0,0.4)',
        }}
      >
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'linear-gradient(135deg,#22c55e,#16a34a)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              color: '#000',
              fontWeight: 900,
              boxShadow: '0 0 20px rgba(34,197,94,0.4)',
            }}
          >
            ♞
          </div>
          <span style={{ fontWeight: 800, fontSize: 20, color: '#f0fdf4' }}>
            <span style={{ color: '#22c55e' }}>Board</span>Wise
          </span>
        </div>

        <h1 style={{ fontSize: 26, fontWeight: 800, color: '#f0fdf4', marginBottom: 8, lineHeight: 1.2 }}>
          {firstName ? `Welcome, ${firstName}!` : 'Welcome!'} One last step.
        </h1>
        <p style={{ fontSize: 14.5, color: '#86efac', opacity: 0.8, lineHeight: 1.6, marginBottom: 28 }}>
          Connect your Chess.com account so BoardWise can sync your games and start analyzing
          your openings, blunders, and patterns.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: '#86efac', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            Chess.com username
          </label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'rgba(255,255,255,0.05)',
              border: `1px solid ${error ? 'rgba(239,68,68,0.5)' : 'rgba(34,197,94,0.28)'}`,
              borderRadius: 12,
              padding: '0 16px',
            }}
          >
            <span style={{ color: '#86efac', opacity: 0.5, fontSize: 18, marginRight: 4 }}>@</span>
            <input
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your-chesscom-name"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f0fdf4',
                fontSize: 17,
                padding: '14px 0',
              }}
            />
          </div>

          {error && (
            <div style={{ fontSize: 13, color: '#fca5a5', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '10px 14px' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username.trim()}
            style={{
              marginTop: 6,
              padding: '14px 0',
              borderRadius: 12,
              border: 'none',
              fontSize: 16,
              fontWeight: 800,
              cursor: loading || !username.trim() ? 'default' : 'pointer',
              color: '#06250f',
              background: loading || !username.trim() ? 'rgba(34,197,94,0.4)' : 'linear-gradient(135deg,#22c55e,#16a34a)',
              boxShadow: loading || !username.trim() ? 'none' : '0 2px 16px rgba(34,197,94,0.35)',
              transition: 'all 0.15s ease',
            }}
          >
            {loading ? 'Connecting & syncing…' : 'Connect & Sync →'}
          </button>
        </form>

        <p style={{ fontSize: 12, color: '#86efac', opacity: 0.45, marginTop: 18, textAlign: 'center' }}>
          You can change this anytime in Settings.
        </p>
      </div>
    </div>
  );
}
