'use client';

import { useMemo } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ReferenceLine, ResponsiveContainer,
} from 'recharts';

interface Props {
  data: Array<{ ply: number; evalCp: number; isMate: boolean }>;
  onPlyClick?: (ply: number) => void;
}

// Convert eval to a 0-1 white advantage percentage for display
function evalToAdv(cp: number): number {
  const capped = Math.max(-1500, Math.min(1500, cp));
  return 50 + (capped / 1500) * 50;
}

export function GameGraph({ data, onPlyClick }: Props) {
  const chartData = useMemo(() =>
    data.map((d) => ({
      ply:   d.ply,
      move:  Math.ceil(d.ply / 2),
      adv:   evalToAdv(d.evalCp),
      evalCp: d.evalCp,
      isMate: d.isMate,
    })),
    [data],
  );

  return (
    <div style={{ width: '100%', height: 140 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartData}
          margin={{ top: 4, right: 4, bottom: 0, left: -24 }}
          onClick={(e) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const ply = (e as any)?.activePayload?.[0]?.payload?.ply;
            if (ply != null && onPlyClick) onPlyClick(ply as number);
          }}
          style={{ cursor: onPlyClick ? 'pointer' : 'default' }}
        >
          <defs>
            <linearGradient id="whiteAdv" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f0fdf4" stopOpacity={0.9} />
              <stop offset="100%" stopColor="#f0fdf4" stopOpacity={0.1} />
            </linearGradient>
            <linearGradient id="blackAdv" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e293b" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#1e293b" stopOpacity={0.3} />
            </linearGradient>
          </defs>

          <XAxis dataKey="move" tick={{ fontSize: 9, fill: '#86efac', opacity: 0.4 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis domain={[0, 100]} hide />

          <ReferenceLine y={50} stroke="rgba(134,239,172,0.2)" strokeDasharray="3 3" />

          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0]?.payload as { evalCp: number; isMate: boolean };
              const evalLabel = d?.isMate
                ? (d.evalCp > 0 ? 'Mate (W)' : 'Mate (B)')
                : `${d?.evalCp > 0 ? '+' : ''}${((d?.evalCp ?? 0) / 100).toFixed(1)}`;
              return (
                <div style={{ background: '#0f172a', border: '1px solid rgba(34,197,94,0.25)', borderRadius: 8, padding: '6px 10px', fontSize: 12, color: '#f0fdf4' }}>
                  <div style={{ color: '#86efac', opacity: 0.6, marginBottom: 2 }}>Move {label}</div>
                  <div style={{ fontWeight: 700 }}>{evalLabel}</div>
                </div>
              );
            }}
            cursor={{ stroke: 'rgba(34,197,94,0.4)', strokeWidth: 1 }}
          />

          {/* Black background fill (below 50) */}
          <Area
            type="monotone"
            dataKey="adv"
            stroke="none"
            fill="#1e293b"
            fillOpacity={0.85}
            baseLine={0}
            isAnimationActive={false}
          />
          {/* White fill (above 50) — we invert by drawing from 100 down */}
          <Area
            type="monotone"
            dataKey="adv"
            stroke="rgba(134,239,172,0.6)"
            strokeWidth={1.5}
            fill="url(#whiteAdv)"
            fillOpacity={1}
            baseLine={50}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, paddingInline: 4 }}>
        <span style={{ fontSize: 10, color: '#86efac', opacity: 0.35 }}>⬛ Black advantage</span>
        <span style={{ fontSize: 10, color: '#86efac', opacity: 0.35 }}>White advantage ⬜</span>
      </div>
    </div>
  );
}
