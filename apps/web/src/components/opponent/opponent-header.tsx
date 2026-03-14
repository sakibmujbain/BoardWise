'use client';

import { ExternalLink, Clock, Calendar } from 'lucide-react';

interface Props {
  username: string;
  title?: string | null;
  country?: string | null;
  lastOnline?: number | null;
  joined?: number | null;
  currentRating?: number | null;
  winRate?: number;
  totalGames?: number;
}

export function OpponentHeader({
  username, title, country, lastOnline, joined,
  currentRating, winRate, totalGames,
}: Props) {
  const lastOnlineDate = lastOnline ? new Date(lastOnline * 1000) : null;
  const joinedDate = joined ? new Date(joined * 1000) : null;
  const isOnlineRecently = lastOnline ? Date.now() / 1000 - lastOnline < 3600 : false;

  const glassBadge: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '4px 10px', borderRadius: 99, fontSize: 11,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(34,197,94,0.15)',
    color: '#86efac',
  };

  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(34,197,94,0.18)',
      borderRadius: 18,
      padding: '24px 28px',
      display: 'flex', alignItems: 'flex-start', gap: 20,
      flexWrap: 'wrap',
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: 16, flexShrink: 0,
        background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(22,163,74,0.08))',
        border: '2px solid rgba(34,197,94,0.3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 28, color: '#22c55e', fontWeight: 900,
        boxShadow: '0 0 24px rgba(34,197,94,0.15)',
      }}>
        {username.charAt(0).toUpperCase()}
      </div>

      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          {title && (
            <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.3)' }}>{title}</span>
          )}
          <h1 style={{ fontSize: 22, fontWeight: 900, color: '#f0fdf4', margin: 0 }}>{username}</h1>
          {isOnlineRecently && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#22c55e', fontWeight: 600 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e', display: 'inline-block' }} />
              Online
            </span>
          )}
          <a href={`https://www.chess.com/member/${username}`} target="_blank" rel="noopener noreferrer" style={{ color: '#86efac', opacity: 0.45, transition: 'opacity 0.15s' }} onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')} onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.45')}>
            <ExternalLink size={14} />
          </a>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {country && <span style={glassBadge}>🌍 {country}</span>}
          {lastOnlineDate && <span style={glassBadge}><Clock size={11} /> Last seen {lastOnlineDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
          {joinedDate && <span style={glassBadge}><Calendar size={11} /> Joined {joinedDate.getFullYear()}</span>}
        </div>
      </div>

      {totalGames != null && (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {currentRating != null && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#f0fdf4', lineHeight: 1 }}>{currentRating}</div>
              <div style={{ fontSize: 10, color: '#86efac', opacity: 0.5, marginTop: 4, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Rating</div>
            </div>
          )}
          <div style={{ width: 1, background: 'rgba(34,197,94,0.12)', alignSelf: 'stretch' }} />
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#22c55e', lineHeight: 1 }}>{winRate}%</div>
            <div style={{ fontSize: 10, color: '#86efac', opacity: 0.5, marginTop: 4, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Win Rate</div>
          </div>
          <div style={{ width: 1, background: 'rgba(34,197,94,0.12)', alignSelf: 'stretch' }} />
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#f0fdf4', lineHeight: 1 }}>{totalGames}</div>
            <div style={{ fontSize: 10, color: '#86efac', opacity: 0.5, marginTop: 4, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Games</div>
          </div>
        </div>
      )}
    </div>
  );
}
