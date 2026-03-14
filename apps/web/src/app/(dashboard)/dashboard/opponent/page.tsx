'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Target, ChevronRight, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { OpponentSearch } from '@/components/opponent/opponent-search';

interface RecentOpponent {
  username: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  analyzed: boolean;
  stockfishStatus: string;
}

export default function OpponentIndexPage() {
  const router = useRouter();
  const [recent, setRecent] = useState<RecentOpponent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/opponent/recent')
      .then((r) => r.json())
      .then((d) => setRecent(d.opponents ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function navigate(username: string) {
    router.push(`/dashboard/opponent/${username.toLowerCase()}`);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12,
            background: 'linear-gradient(135deg,#22c55e,#16a34a)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 20px rgba(34,197,94,0.35)',
          }}>
            <Target size={20} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 900, color: '#f0fdf4', margin: 0 }}>
              Opponent Analyzer
            </h1>
            <p style={{ fontSize: 13, color: '#86efac', opacity: 0.55, margin: 0 }}>
              Know your opponent. Win with intent.
            </p>
          </div>
        </div>
      </div>

      <OpponentSearch />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 14,
          isolation: 'isolate',
        }}
      >
        {[
          { step: '01', icon: '📊', title: 'Statistical Analysis', desc: 'Opening repertoire, win rates, tilt patterns, time pressure data — computed in seconds from Chess.com.' },
          { step: '02', icon: '⚙️', title: 'Stockfish Engine', desc: 'Run 20–30 opponent games through Stockfish to detect phase weaknesses, blunder patterns and tactical blind spots.' },
          { step: '03', icon: '⚔️', title: 'AI Battle Plan', desc: 'Claude synthesizes everything into a personalized game plan: openings to play, targets to set, and psychological edges.' },
        ].map((card) => (
          <div key={card.step} style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(34,197,94,0.12)',
            borderRadius: 14, padding: '18px 20px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span style={{ fontSize: 22 }}>{card.icon}</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#22c55e', opacity: 0.6, letterSpacing: '0.12em' }}>
                STEP {card.step}
              </span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4', marginBottom: 6 }}>{card.title}</div>
            <div style={{ fontSize: 12, color: '#86efac', opacity: 0.55, lineHeight: 1.6 }}>{card.desc}</div>
          </div>
        ))}
      </div>

      {!loading && recent.length > 0 && (
        <div style={{ isolation: 'isolate', position: 'relative', zIndex: 1 }}>
          <div style={{
            fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4,
            letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 12,
          }}>
            Your Frequent Opponents
          </div>
          <div style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(34,197,94,0.15)',
            borderRadius: 16, overflow: 'hidden',
          }}>
            {recent.map((o, i) => {
              const winRate = o.gamesPlayed > 0 ? Math.round((o.wins / o.gamesPlayed) * 100) : 0;
              const isWinning = winRate >= 55;
              const isLosing = winRate < 45;
              return (
                <button
                  key={o.username}
                  onClick={() => navigate(o.username)}
                  type="button"
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, width: '100%',
                    padding: '13px 18px', background: 'transparent', border: 'none',
                    borderBottom: i < recent.length - 1 ? '1px solid rgba(34,197,94,0.06)' : 'none',
                    cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(34,197,94,0.05)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{
                    width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                    background: 'rgba(34,197,94,0.08)',
                    border: '1px solid rgba(34,197,94,0.18)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 15, color: '#86efac', fontWeight: 700,
                  }}>
                    {o.username.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#f0fdf4' }}>{o.username}</div>
                    <div style={{ fontSize: 11, color: '#86efac', opacity: 0.5 }}>
                      {o.gamesPlayed} game{o.gamesPlayed !== 1 ? 's' : ''} · {o.wins}W / {o.losses}L
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    {isWinning ? <TrendingUp size={14} style={{ color: '#22c55e' }} /> : isLosing ? <TrendingDown size={14} style={{ color: '#ef4444' }} /> : <Minus size={14} style={{ color: '#eab308' }} />}
                    <span style={{ fontSize: 13, fontWeight: 700, color: isWinning ? '#22c55e' : isLosing ? '#ef4444' : '#eab308' }}>{winRate}%</span>
                  </div>
                  {o.analyzed && (
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
                      background: 'rgba(34,197,94,0.1)', color: '#22c55e',
                      border: '1px solid rgba(34,197,94,0.25)', flexShrink: 0,
                    }}>Analyzed</span>
                  )}
                  <ChevronRight size={14} style={{ color: '#86efac', opacity: 0.35, flexShrink: 0 }} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
