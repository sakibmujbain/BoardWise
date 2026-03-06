'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface BreakdownItem {
  label: string;
  wins: number;
  draws: number;
  losses: number;
  total: number;
  winRate: number;
}

interface BreakdownChartProps {
  data: BreakdownItem[];
  title: string;
}

export function BreakdownChart({ data, title }: BreakdownChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        No data yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <ResponsiveContainer width="100%" height={140}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#a1a1aa', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: '#a1a1aa', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => `${v}%`}
            domain={[0, 100]}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0a0a0c',
              border: '1px solid #27272a',
              borderRadius: '8px',
              fontSize: '12px',
            }}
            formatter={(v: number | undefined, _: unknown, props: { payload?: BreakdownItem }) => {
              const d = props.payload;
              return [`${v ?? 0}% (${d?.wins ?? 0}W ${d?.draws ?? 0}D ${d?.losses ?? 0}L)`, 'Win Rate'];
            }}
            itemStyle={{ color: '#22c55e' }}
            labelStyle={{ color: '#a1a1aa' }}
          />
          <Bar dataKey="winRate" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {data.map((entry, index) => (
              <Cell
                key={index}
                fill={entry.winRate >= 55 ? '#22c55e' : entry.winRate >= 45 ? '#eab308' : '#ef4444'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
