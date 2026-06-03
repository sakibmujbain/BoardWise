'use client';

import { useMemo } from 'react';
import {
  AreaChart, Area, XAxis, ReferenceLine,
  ResponsiveContainer, Tooltip,
} from 'recharts';

interface Props {
  data: Array<{ ply: number; evalCp: number; isMate: boolean }>;
  onPlyClick?: (ply: number) => void;
}

export function GameGraph({ data, onPlyClick }: Props) {
  const chartData = useMemo(() =>
    data.map((d) => {
      // Normalise to [-1, 1] for display, capped at ±1500 cp
      const capped = Math.max(-1500, Math.min(1500, d.evalCp));
      return {
        ply:    d.ply,
        move:   Math.ceil(d.ply / 2),
        eval:   parseFloat((capped / 100).toFixed(2)),
        evalCp: d.evalCp,
        isMate: d.isMate,
      };
    }),
    [data],
  );

  return (
    // Explicit pixel height — ResponsiveContainer needs the parent to have one
    <div style={{ width: '100%', height: 100 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartData}
          margin={{ top: 4, right: 4, bottom: 0, left: -30 }}
          onClick={(e) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const ply = (e as any)?.activePayload?.[0]?.payload?.ply;
            if (ply != null && onPlyClick) onPlyClick(ply as number);
          }}
          style={{ cursor: onPlyClick ? 'pointer' : 'default' }}
        >
          <defs>
            <linearGradient id="evalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor="#f1f5f9" stopOpacity={0.8} />
              <stop offset="50%" stopColor="#94a3b8" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#1e293b" stopOpacity={0.8} />
            </linearGradient>
          </defs>

          <XAxis
            dataKey="move"
            tick={{ fontSize: 9, fill: '#86efac', opacity: 0.4 }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />

          {/* Midline at 0 */}
          <ReferenceLine y={0} stroke="rgba(134,239,172,0.25)" strokeDasharray="3 3" />

          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const d = (payload[0] as any)?.payload as { evalCp: number; isMate: boolean };
              const txt = d?.isMate
                ? (d.evalCp > 0 ? 'White mates' : 'Black mates')
                : `${d?.evalCp > 0 ? '+' : ''}${((d?.evalCp ?? 0) / 100).toFixed(1)}`;
              return (
                <div style={{ background: '#0f172a', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 6, padding: '5px 9px', fontSize: 11, color: '#f0fdf4' }}>
                  <span style={{ color: '#86efac', opacity: 0.6 }}>Move {label} · </span>{txt}
                </div>
              );
            }}
            cursor={{ stroke: 'rgba(34,197,94,0.35)', strokeWidth: 1 }}
          />

          <Area
            type="monotone"
            dataKey="eval"
            stroke="rgba(241,245,249,0.5)"
            strokeWidth={1.5}
            fill="url(#evalGrad)"
            fillOpacity={1}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
