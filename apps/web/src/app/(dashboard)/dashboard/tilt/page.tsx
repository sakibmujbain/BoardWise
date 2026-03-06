'use client';

import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Cell, ReferenceLine,
} from 'recharts';
import { StatCard } from '@/components/ui/stat-card';
import { SectionHeader } from '@/components/ui/section-header';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ConsecLossStat {
  afterNLosses: number;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}
interface SessionPositionStat {
  position: number;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}
interface HourlyStat {
  hour: number;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}
interface DayStat {
  day: number;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}
interface SessionRow {
  startedAt: string;
  endedAt: string;
  gamesCount: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  ratingChange: number;
  durationMin: number;
}
interface Recommendation {
  icon: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'danger';
}
interface TiltData {
  totalGames: number;
  totalSessions: number;
  avgSessionLength: number;
  longestSession: number;
  sessions: SessionRow[];
  consecutiveLossStats: ConsecLossStat[];
  sessionPositionStats: SessionPositionStat[];
  hourlyStats: HourlyStat[];
  dayStats: DayStat[];
  recommendations: Recommendation[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function winRateColor(rate: number): string {
  if (rate >= 60) return '#22c55e';
  if (rate >= 50) return '#6366f1';
  if (rate >= 40) return '#f59e0b';
  return '#ef4444';
}

const TIME_CLASSES = [
  { value: '', label: 'All formats' },
  { value: 'bullet', label: 'Bullet' },
  { value: 'blitz', label: 'Blitz' },
  { value: 'rapid', label: 'Rapid' },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function WinRateBar({ data, dataKey = 'winRate', xKey = 'label' }: {
  data: { label: string; winRate: number; games: number }[];
  dataKey?: string;
  xKey?: string;
}) {
  const avg = data.filter((d) => d.games > 0).reduce((a, b) => a + b.winRate, 0) /
    (data.filter((d) => d.games > 0).length || 1);

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
        <Tooltip
          formatter={(v: number | undefined, _n: unknown, props: { payload?: { games?: number } }) => [`${v ?? 0}% (${props.payload?.games ?? 0} games)`, 'Win rate']}
        />
        <ReferenceLine y={avg} stroke="var(--color-primary)" strokeDasharray="4 2" strokeWidth={1.5} />
        <Bar dataKey={dataKey} radius={[4, 4, 0, 0]}>
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.games < 3 ? 'var(--color-muted)' : winRateColor(entry.winRate)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function HourHeatmap({ hourlyStats }: { hourlyStats: HourlyStat[] }) {
  const max = Math.max(...hourlyStats.filter((h) => h.games > 0).map((h) => h.games), 1);

  return (
    <div className="space-y-2">
      {/* 24-cell grid: 2 rows of 12 */}
      {[0, 12].map((offset) => (
        <div key={offset} className="flex gap-1">
          {hourlyStats.slice(offset, offset + 12).map((h) => {
            const hasData = h.games >= 3;
            const bg = hasData ? winRateColor(h.winRate) : 'var(--color-muted)';
            const opacity = hasData ? 0.3 + (h.games / max) * 0.7 : 0.5;
            return (
              <div
                key={h.hour}
                className="flex-1 rounded flex flex-col items-center justify-center py-2 cursor-default transition-transform hover:scale-105"
                style={{ backgroundColor: bg, opacity, minWidth: 0 }}
                title={`${h.label}: ${h.games} games, ${h.winRate}% win rate`}
              >
                <span className="text-[9px] font-bold text-white/90 drop-shadow">{h.label.slice(0, 2)}</span>
                {h.games >= 3 && (
                  <span className="text-[8px] text-white/80 drop-shadow">{h.winRate}%</span>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-1">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded bg-loss opacity-80" />
          Low win rate
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded bg-win opacity-80" />
          High win rate
        </span>
        <span>Faded = &lt;3 games</span>
      </div>
    </div>
  );
}

function RecommendationCard({ rec }: { rec: Recommendation }) {
  const borderColor =
    rec.severity === 'danger'
      ? 'border-destructive/50 bg-destructive/10'
      : rec.severity === 'warning'
        ? 'border-draw/50 bg-draw/10'
        : 'border-primary/50 bg-primary/10';
  const titleColor =
    rec.severity === 'danger'
      ? 'text-destructive'
      : rec.severity === 'warning'
        ? 'text-draw'
        : 'text-primary';

  return (
    <div className={cn('rounded-xl border p-4', borderColor)}>
      <div className="flex gap-3 items-start">
        <span className="text-xl shrink-0">{rec.icon}</span>
        <div>
          <p className={cn('font-semibold text-sm', titleColor)}>{rec.title}</p>
          <p className="text-sm text-muted-foreground mt-1">{rec.body}</p>
        </div>
      </div>
    </div>
  );
}

function SessionsTable({ sessions }: { sessions: SessionRow[] }) {
  if (!sessions.length) return <p className="text-sm text-muted-foreground">No sessions found.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground uppercase">
            <th className="pb-2 text-left font-medium">Date</th>
            <th className="pb-2 text-center font-medium">Games</th>
            <th className="pb-2 text-center font-medium">W/D/L</th>
            <th className="pb-2 text-center font-medium">Win%</th>
            <th className="pb-2 text-right font-medium">Rating Δ</th>
            <th className="pb-2 text-right font-medium">Duration</th>
          </tr>
        </thead>
        <tbody>
          {sessions.slice(0, 15).map((s, i) => (
            <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
              <td className="py-2 text-muted-foreground">
                {new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </td>
              <td className="py-2 text-center font-medium text-foreground">{s.gamesCount}</td>
              <td className="py-2 text-center">
                <span className="text-win">{s.wins}</span>
                <span className="text-muted-foreground mx-0.5">/</span>
                <span className="text-draw">{s.draws}</span>
                <span className="text-muted-foreground mx-0.5">/</span>
                <span className="text-loss">{s.losses}</span>
              </td>
              <td className="py-2 text-center">
                <span
                  className="font-bold text-sm"
                  style={{ color: winRateColor(s.winRate) }}
                >
                  {s.winRate}%
                </span>
              </td>
              <td className={cn('py-2 text-right font-mono text-sm', s.ratingChange >= 0 ? 'text-win' : 'text-loss')}>
                {s.ratingChange >= 0 ? '+' : ''}{s.ratingChange}
              </td>
              <td className="py-2 text-right text-muted-foreground">
                {s.durationMin >= 60
                  ? `${Math.floor(s.durationMin / 60)}h ${s.durationMin % 60}m`
                  : s.durationMin <= 1 ? '< 1 min' : `${s.durationMin}m`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function TiltCoachPage() {
  const [data, setData] = useState<TiltData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeClass, setTimeClass] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const url = timeClass ? `/api/tilt?timeClass=${timeClass}` : '/api/tilt';
    fetch(url)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); })
      .catch(() => { setError('Failed to load tilt data.'); setLoading(false); });
  }, [timeClass]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error || !data) {
    return <div className="p-8 text-center text-destructive">{error ?? 'No data'}</div>;
  }

  if (data.totalGames === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-4xl mb-4">🎯</p>
        <h1 className="text-xl font-bold text-foreground">No games yet</h1>
        <p className="text-muted-foreground mt-2">Sync your Chess.com games to get tilt analysis.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Tilt & Time Coach</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Understand when you play your best chess
          </p>
        </div>
        {/* Format filter */}
        <div className="flex gap-1">
          {TIME_CLASSES.map((tc) => (
            <button
              key={tc.value}
              onClick={() => setTimeClass(tc.value)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                timeClass === tc.value
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card border border-border text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {tc.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Games" value={data.totalGames.toLocaleString()} />
        <StatCard label="Sessions" value={data.totalSessions} sub="25-min gap" />
        <StatCard label="Avg Session" value={`${data.avgSessionLength} games`} />
        <StatCard label="Longest Session" value={`${data.longestSession} games`} />
      </div>

      {/* Smart recommendations */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-4">
          <SectionHeader
            title="Smart Stop Rules"
            description="Personalised recommendations based on your patterns"
          />
        </div>
        <div className="space-y-3">
          {data.recommendations.map((rec, i) => (
            <RecommendationCard key={i} rec={rec} />
          ))}
        </div>
      </div>

      {/* Tilt patterns grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Consecutive loss performance */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <SectionHeader
              title="Tilt Patterns"
              description="Win rate based on prior consecutive losses"
            />
          </div>
          {data.consecutiveLossStats.every((s) => s.games < 3) ? (
            <p className="text-sm text-muted-foreground">Not enough data yet.</p>
          ) : (
            <>
              <WinRateBar data={data.consecutiveLossStats} />
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Dashed line = your average. Faded bars = &lt;3 games.
              </p>
            </>
          )}
        </div>

        {/* Session position fatigue */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <SectionHeader
              title="Session Fatigue"
              description="Win rate by game number within a session"
            />
          </div>
          {data.sessionPositionStats.every((s) => s.games < 3) ? (
            <p className="text-sm text-muted-foreground">Not enough data yet.</p>
          ) : (
            <>
              <WinRateBar data={data.sessionPositionStats} />
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Are you sharper at the start or end of a session?
              </p>
            </>
          )}
        </div>
      </div>

      {/* Time analysis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Hour heatmap */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <SectionHeader
              title="Best Hours to Play (UTC)"
              description="Colour = win rate · Brightness = volume"
            />
          </div>
          <HourHeatmap hourlyStats={data.hourlyStats} />
        </div>

        {/* Day of week */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <SectionHeader
              title="Best Days to Play"
              description="Win rate by day of the week"
            />
          </div>
          {data.dayStats.every((d) => d.games < 3) ? (
            <p className="text-sm text-muted-foreground">Not enough data yet.</p>
          ) : (
            <WinRateBar data={data.dayStats} />
          )}
        </div>
      </div>

      {/* Recent sessions */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-4">
          <SectionHeader
            title="Recent Sessions"
            description="Your last 15 playing sessions"
          />
        </div>
        <SessionsTable sessions={data.sessions} />
      </div>
    </div>
  );
}
