'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Target } from 'lucide-react';

export function OpponentSearch() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = query.trim();
    if (!val) return;
    setQuery('');
    router.push(`/dashboard/opponent/${val.toLowerCase()}`);
  }

  const cardStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(34,197,94,0.2)',
    borderRadius: 16,
    padding: '24px 28px',
    backdropFilter: 'blur(24px)',
  };

  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: 'linear-gradient(135deg,#22c55e,#16a34a)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 16px rgba(34,197,94,0.35)',
        }}>
          <Target size={18} color="#fff" />
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#f0fdf4' }}>Scout Any Opponent</div>
          <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6 }}>
            Enter a Chess.com username to generate a full scouting report
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#86efac', opacity: 0.5 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Chess.com username…"
            autoComplete="off"
            style={{
              width: '100%',
              padding: '12px 48px 12px 40px',
              borderRadius: 12,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(34,197,94,0.2)',
              color: '#f0fdf4',
              fontSize: 14,
              outline: 'none',
              boxSizing: 'border-box',
              fontFamily: 'inherit',
            }}
          />
          <button
            type="submit"
            disabled={!query.trim()}
            style={{
              position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
              padding: '6px 14px', borderRadius: 8,
              background: query.trim() ? 'linear-gradient(135deg,#22c55e,#16a34a)' : 'rgba(255,255,255,0.06)',
              border: 'none', color: query.trim() ? '#fff' : '#86efac',
              fontSize: 12, fontWeight: 700, cursor: query.trim() ? 'pointer' : 'not-allowed',
              opacity: query.trim() ? 1 : 0.5, fontFamily: 'inherit',
              transition: 'all 0.15s',
            }}
          >
            Scout
          </button>
        </div>
      </form>
    </div>
  );
}
