'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface WinRatePoint {
  week?: string;
  month?: string;
  winRate: number;
  total: number;
}

interface WinRateChartProps {
  data: WinRatePoint[];
  granularity?: 'weekly' | 'monthly';
}

export function WinRateChart({ data, granularity = 'weekly' }: WinRateChartProps) {
  if (!data || data.length < 2) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
        Not enough data to show a chart yet.
      </div>
    );
  }

  const key = granularity === 'weekly' ? 'week' : 'month';
  const formatLabel = (v: string) =>
    new Date(v).toLocaleDateString('en-US', { month: 'short', day: granularity === 'weekly' ? 'numeric' : undefined });

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="winGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.2} />
            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
        <XAxis
          dataKey={key}
          tickFormatter={formatLabel}
          tick={{ fill: '#a1a1aa', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fill: '#a1a1aa', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          domain={[0, 100]}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: '#0a0a0c',
            border: '1px solid #27272a',
            borderRadius: '8px',
            fontSize: '12px',
          }}
          labelFormatter={(label: unknown) => formatLabel(String(label))}
          labelStyle={{ color: '#a1a1aa' }}
          formatter={(v: number | undefined, _: unknown, props: { payload?: { total?: number } }) => [
            `${v ?? 0}% (${props.payload?.total ?? 0} games)`,
            'Win Rate',
          ]}
          itemStyle={{ color: '#22c55e' }}
        />
        <Area
          type="monotone"
          dataKey="winRate"
          stroke="#22c55e"
          strokeWidth={2}
          fill="url(#winGrad)"
          dot={false}
          activeDot={{ r: 4, fill: '#22c55e' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
