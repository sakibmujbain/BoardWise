'use client';

import { useState } from 'react';

function winColor(rate: number): string {
  if (rate >= 60) return '#22c55e';
  if (rate >= 50) return '#4ade80';
  if (rate >= 40) return '#eab308';
  if (rate >= 30) return '#f97316';
  return '#ef4444';
}

export interface SessionRowData {
  date: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  ratingChange: number;
  duration: number;
}

export function SessionRow({ s }: { s: SessionRowData }) {
  const [hov, setHov] = useState(false);
  const isGood = s.winRate >= 55;
  const isBad = s.winRate < 40;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '60px 1fr 90px 60px 70px 70px',
        alignItems: 'center',
        padding: '12px 16px',
        borderBottom: '1px solid rgba(34,197,94,0.07)',
        background: hov ? 'rgba(34,197,94,0.04)' : 'transparent',
        transition: 'background 0.15s',
        cursor: 'default',
        gap: 8,
        borderLeft: `3px solid ${isBad ? '#ef4444' : isGood ? '#22c55e' : '#eab308'}`,
      }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      <span
        style={{
          fontSize: 11,
          color: '#86efac',
          opacity: 0.5,
          fontFamily: 'system-ui',
        }}
      >
        {s.date}
      </span>

      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        {Array.from({ length: Math.min(s.wins, 8) }).map((_, j) => (
          <div
            key={`w${j}`}
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: '#22c55e',
              opacity: 0.8,
            }}
          />
        ))}
        {Array.from({ length: Math.min(s.draws, 8) }).map((_, j) => (
          <div
            key={`d${j}`}
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: '#eab308',
              opacity: 0.8,
            }}
          />
        ))}
        {Array.from({ length: Math.min(s.losses, 8) }).map((_, j) => (
          <div
            key={`l${j}`}
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: '#ef4444',
              opacity: 0.8,
            }}
          />
        ))}
        <span
          style={{
            fontSize: 10,
            color: '#86efac',
            opacity: 0.4,
            marginLeft: 4,
            fontFamily: 'system-ui',
          }}
        >
          {s.games} games
        </span>
      </div>

      <div
        style={{
          height: 5,
          background: 'rgba(255,255,255,0.06)',
          borderRadius: 99,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${s.winRate}%`,
            borderRadius: 99,
            background: winColor(s.winRate),
          }}
        />
      </div>

      <span
        style={{
          fontSize: 12,
          fontWeight: 800,
          color: winColor(s.winRate),
          textAlign: 'right',
          fontFamily: 'system-ui',
        }}
      >
        {s.winRate}%
      </span>

      <span
        style={{
          fontSize: 12,
          fontWeight: 700,
          textAlign: 'right',
          fontFamily: 'monospace',
          color: s.ratingChange >= 0 ? '#22c55e' : '#ef4444',
        }}
      >
        {s.ratingChange >= 0 ? '+' : ''}
        {s.ratingChange}
      </span>

      <span
        style={{
          fontSize: 11,
          color: '#86efac',
          opacity: 0.4,
          textAlign: 'right',
          fontFamily: 'system-ui',
        }}
      >
        {s.duration >= 60
          ? `${Math.floor(s.duration / 60)}h${s.duration % 60}m`
          : `${s.duration}m`}
      </span>
    </div>
  );
}
