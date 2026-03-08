'use client';

import { useState } from 'react';

export interface DayRadialStat {
  label: string;
  games: number;
  winRate: number;
}

function winColor(rate: number): string {
  if (rate >= 60) return '#22c55e';
  if (rate >= 50) return '#4ade80';
  if (rate >= 40) return '#eab308';
  if (rate >= 30) return '#f97316';
  return '#ef4444';
}

export function DayRadial({ stats }: { stats: DayRadialStat[] }) {
  const days = stats.length;
  const cx = 110;
  const cy = 100;
  const r = 70;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const [hovered, setHovered] = useState<number | null>(null);

  const points = stats.map((d, i) => {
    const angle = -90 + (i / days) * 360;
    const len = (d.games >= 3 ? d.winRate / 100 : 0.15) * r;
    return {
      ...d,
      x: cx + len * Math.cos(toRad(angle)),
      y: cy + len * Math.sin(toRad(angle)),
      ox: cx + r * Math.cos(toRad(angle)),
      oy: cy + r * Math.sin(toRad(angle)),
      angle,
    };
  });

  const polyPath =
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

  return (
    <div
      style={{
        display: 'flex',
        gap: 20,
        alignItems: 'center',
      }}
    >
      <svg width="220" height="200" style={{ background: 'transparent' }}>
        <defs>
          <radialGradient id="radarGrad">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
          </radialGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((pct) => (
          <circle
            key={pct}
            cx={cx}
            cy={cy}
            r={r * pct}
            fill="none"
            stroke="rgba(34,197,94,0.08)"
            strokeWidth="1"
          />
        ))}
        {points.map((p, i) => (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={p.ox}
            y2={p.oy}
            stroke="rgba(34,197,94,0.1)"
            strokeWidth="1"
          />
        ))}
        <path
          d={polyPath}
          fill="url(#radarGrad)"
          stroke="rgba(34,197,94,0.3)"
          strokeWidth="1.5"
        />
        {points.map((p, i) => {
          const col = winColor(p.winRate);
          const isHov = hovered === i;
          return (
            <g
              key={i}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={isHov ? 7 : 5}
                fill={col}
                stroke="#060a08"
                strokeWidth="2"
                style={{
                  filter: `drop-shadow(0 0 ${isHov ? 8 : 4}px ${col})`,
                  cursor: 'default',
                  transition: 'r 0.15s',
                }}
              />
              <text
                x={p.ox + (p.ox - cx) * 0.15}
                y={p.oy + (p.oy - cy) * 0.15 + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#86efac"
                fontSize="9"
                fontFamily="system-ui"
                opacity="0.6"
              >
                {p.label}
              </text>
            </g>
          );
        })}
        {hovered !== null && stats[hovered] && (
          <>
            <text
              x={cx}
              y={cy - 8}
              textAnchor="middle"
              fill={winColor(stats[hovered].winRate)}
              fontSize="20"
              fontWeight="900"
              fontFamily="Georgia, serif"
            >
              {stats[hovered].winRate}%
            </text>
            <text
              x={cx}
              y={cy + 10}
              textAnchor="middle"
              fill="#86efac"
              fontSize="9"
              fontFamily="system-ui"
              opacity="0.6"
            >
              {stats[hovered].games} games
            </text>
          </>
        )}
      </svg>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          flex: 1,
        }}
      >
        {stats.map((d, i) => (
          <div
            key={d.label}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span
              style={{
                fontSize: 11,
                color: '#86efac',
                opacity: 0.5,
                width: 26,
                fontFamily: 'system-ui',
              }}
            >
              {d.label}
            </span>
            <div
              style={{
                flex: 1,
                height: 5,
                background: 'rgba(255,255,255,0.06)',
                borderRadius: 99,
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${d.winRate}%`,
                  borderRadius: 99,
                  background: winColor(d.winRate),
                  transition: 'width 0.6s ease',
                  boxShadow: `0 0 6px ${winColor(d.winRate)}60`,
                }}
              />
            </div>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: winColor(d.winRate),
                width: 30,
                textAlign: 'right',
                fontFamily: 'system-ui',
              }}
            >
              {d.winRate}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
