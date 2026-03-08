'use client';

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Area, AreaChart,
} from 'recharts';

interface RatingPoint {
  week: string;
  avgRating: number;
  total: number;
}

function formatWeek(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function RatingChart({ data }: { data: RatingPoint[] }) {
  if (!data || data.length < 2) {
    return (
      <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: '#86efac', opacity: 0.4 }}>
        Not enough data to show a chart yet.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="ratingGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#22c55e" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#22c55e" stopOpacity={0}    />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(34,197,94,0.07)" vertical={false} />
        <XAxis
          dataKey="week"
          tickFormatter={formatWeek}
          tick={{ fill: '#86efac', fontSize: 11, opacity: 0.45 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fill: '#86efac', fontSize: 11, opacity: 0.45 }}
          tickLine={false}
          axisLine={false}
          domain={['auto', 'auto']}
        />
        <Tooltip
          contentStyle={{
            background: 'rgba(6,10,8,0.95)',
            border: '1px solid rgba(34,197,94,0.25)',
            borderRadius: 12,
            fontSize: 12,
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            backdropFilter: 'blur(16px)',
          }}
          labelFormatter={(label: unknown) => formatWeek(String(label))}
          labelStyle={{ color: '#86efac', opacity: 0.6, marginBottom: 4 }}
          itemStyle={{ color: '#22c55e', fontWeight: 700 }}
          formatter={(v: number | undefined) => [v ?? 0, 'Avg Rating']}
          cursor={{ stroke: 'rgba(34,197,94,0.3)', strokeWidth: 1, strokeDasharray: '4 4' }}
        />
        <Area
          type="monotone"
          dataKey="avgRating"
          stroke="#22c55e"
          strokeWidth={2.5}
          fill="url(#ratingGradient)"
          dot={false}
          activeDot={{ r: 5, fill: '#22c55e', stroke: '#060a08', strokeWidth: 2, style: { boxShadow: '0 0 12px #22c55e' } }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}