'use client';

import { useState, useEffect } from 'react';

function winColor(rate: number): string {
  if (rate >= 60) return '#22c55e';
  if (rate >= 50) return '#4ade80';
  if (rate >= 40) return '#eab308';
  if (rate >= 30) return '#f97316';
  return '#ef4444';
}

interface TiltDialProps {
  score?: number;
}

export function TiltDial({ score = 62 }: TiltDialProps) {
  const [animated, setAnimated] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setAnimated(score), 200);
    return () => clearTimeout(t);
  }, [score]);

  const r = 80;
  const cx = 110;
  const cy = 105;
  const arc = 220;
  const startAngle = -110;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const px = (a: number, radius: number) => cx + radius * Math.cos(toRad(a));
  const py = (a: number, radius: number) => cy + radius * Math.sin(toRad(a));

  const zones = [
    { from: 0, to: 35, color: '#22c55e' },
    { from: 35, to: 60, color: '#eab308' },
    { from: 60, to: 80, color: '#f97316' },
    { from: 80, to: 100, color: '#ef4444' },
  ];

  function arcPath(fromPct: number, toPct: number, radius: number, lineWidth = 14) {
    const a1 = startAngle + (fromPct / 100) * arc;
    const a2 = startAngle + (toPct / 100) * arc;
    const large = a2 - a1 > 180 ? 1 : 0;
    const outer = radius + lineWidth / 2;
    const inner = radius - lineWidth / 2;
    return `M ${px(a1, outer)} ${py(a1, outer)}
            A ${outer} ${outer} 0 ${large} 1 ${px(a2, outer)} ${py(a2, outer)}
            L ${px(a2, inner)} ${py(a2, inner)}
            A ${inner} ${inner} 0 ${large} 0 ${px(a1, inner)} ${py(a1, inner)} Z`;
  }

  const needleAngle = startAngle + (animated / 100) * arc;
  const needleLen = 65;
  const label =
    animated < 35 ? 'CALM' : animated < 60 ? 'CAUTION' : animated < 80 ? 'TILTING' : 'DANGER';
  const labelColor =
    animated < 35 ? '#22c55e' : animated < 60 ? '#eab308' : animated < 80 ? '#f97316' : '#ef4444';

  return (
    <svg width="220" height="130" viewBox="0 0 220 130">
      <defs>
        <filter id="tiltDialGlow">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path d={arcPath(0, 100, r, 18)} fill="rgba(255,255,255,0.05)" />
      {zones.map((z, i) => (
        <path key={i} d={arcPath(z.from, z.to, r, 16)} fill={z.color} opacity={0.12} />
      ))}
      <path
        d={arcPath(0, animated, r, 16)}
        fill={labelColor}
        opacity={0.55}
        filter="url(#tiltDialGlow)"
        style={{ transition: 'd 1.2s cubic-bezier(0.34,1.1,0.64,1)' }}
      />
      {[0, 25, 50, 75, 100].map((pct) => {
        const a = startAngle + (pct / 100) * arc;
        return (
          <line
            key={pct}
            x1={px(a, r - 12)}
            y1={py(a, r - 12)}
            x2={px(a, r + 12)}
            y2={py(a, r + 12)}
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1.5"
          />
        );
      })}
      <line
        x1={cx}
        y1={cy}
        x2={cx + needleLen * Math.cos(toRad(needleAngle))}
        y2={cy + needleLen * Math.sin(toRad(needleAngle))}
        stroke={labelColor}
        strokeWidth="3"
        strokeLinecap="round"
        filter="url(#tiltDialGlow)"
        style={{
          transition: 'stroke 1.2s cubic-bezier(0.34,1.1,0.64,1)',
        }}
      />
      <circle cx={cx} cy={cy} r="7" fill={labelColor} filter="url(#tiltDialGlow)" />
      <circle cx={cx} cy={cy} r="3" fill="#060a08" />
      <text
        x={cx}
        y={cy - 20}
        textAnchor="middle"
        fill={labelColor}
        fontSize="28"
        fontWeight="900"
        fontFamily="Georgia, serif"
        style={{ filter: `drop-shadow(0 0 6px ${labelColor}80)` }}
      >
        {Math.round(animated)}
      </text>
      <text
        x={cx}
        y={cy - 6}
        textAnchor="middle"
        fill={labelColor}
        fontSize="10"
        fontWeight="700"
        fontFamily="system-ui"
        letterSpacing="0.12em"
        opacity="0.8"
      >
        {label}
      </text>
    </svg>
  );
}
