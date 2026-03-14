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

const GRID_COLS = '52px 1fr 72px 44px 56px 56px';
const GRID_COLS_WIDE = '60px 1fr 90px 60px 70px 70px';

export function SessionRow({ s, compact }: { s: SessionRowData; compact?: boolean }) {
  const [hov, setHov] = useState(false);
  const isGood = s.winRate >= 55;
  const isBad = s.winRate < 40;

  return (
    <div
      className="session-log-grid"
      style={{
        display: 'grid',
        gridTemplateColumns: compact ? GRID_COLS : GRID_COLS_WIDE,
        alignItems: 'center',
        padding: compact ? '8px 12px' : '12px 16px',
        borderBottom: '1px solid rgba(34,197,94,0.07)',
        background: hov ? 'rgba(34,197,94,0.04)' : 'transparent',
        transition: 'background 0.15s',
        cursor: 'default',
        gap: compact ? 6 : 8,
        borderLeft: `3px solid ${isBad ? '#ef4444' : isGood ? '#22c55e' : '#eab308'}`,
        minWidth: compact ? 320 : undefined,
      }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      <span
        className="text-[10px] sm:text-xs shrink-0"
        style={{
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
          className="text-[9px] sm:text-[10px] ml-1 shrink-0"
          style={{
            color: '#86efac',
            opacity: 0.4,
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
        className="text-xs font-bold text-right shrink-0"
        style={{
          color: winColor(s.winRate),
          fontFamily: 'system-ui',
        }}
      >
        {s.winRate}%
      </span>

      <span
        className="text-[10px] sm:text-xs font-semibold text-right shrink-0 tabular-nums"
        style={{
          fontFamily: 'monospace',
          color: s.ratingChange >= 0 ? '#22c55e' : '#ef4444',
        }}
      >
        {s.ratingChange >= 0 ? '+' : ''}
        {s.ratingChange}
      </span>

      <span
        className="text-[9px] sm:text-[11px] text-right shrink-0"
        style={{
          color: '#86efac',
          opacity: 0.4,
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
