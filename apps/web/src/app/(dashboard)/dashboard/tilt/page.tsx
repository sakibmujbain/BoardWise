'use client';

import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Cell, ReferenceLine,
} from 'recharts';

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

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">{title}</h2>
      {subtitle && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p>}
    </div>
  );
}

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
        <ReferenceLine y={avg} stroke="#6366f1" strokeDasharray="4 2" strokeWidth={1.5} />
        <Bar dataKey={dataKey} radius={[4, 4, 0, 0]}>
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.games < 3 ? '#e5e7eb' : winRateColor(entry.winRate)} />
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
            const bg = hasData ? winRateColor(h.winRate) : '#e5e7eb';
            const opacity = hasData ? 0.3 + (h.games / max) * 0.7 : 0.4;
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
      <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded" style={{ backgroundColor: '#ef4444', opacity: 0.8 }} />
          Low win rate
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded" style={{ backgroundColor: '#22c55e', opacity: 0.8 }} />
          High win rate
        </span>
        <span className="text-gray-300 dark:text-gray-600">Faded = &lt;3 games</span>
      </div>
    </div>
  );
}

function RecommendationCard({ rec }: { rec: Recommendation }) {
  const borderColor =
    rec.severity === 'danger' ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20'
    : rec.severity === 'warning' ? 'border-yellow-300 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20'
    : 'border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/20';
  const titleColor =
    rec.severity === 'danger' ? 'text-red-700 dark:text-red-400'
    : rec.severity === 'warning' ? 'text-yellow-700 dark:text-yellow-400'
    : 'text-indigo-700 dark:text-indigo-300';

  return (
    <div className={`rounded-xl border p-4 ${borderColor}`}>
      <div className="flex gap-3 items-start">
        <span className="text-xl shrink-0">{rec.icon}</span>
        <div>
          <p className={`font-semibold text-sm ${titleColor}`}>{rec.title}</p>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{rec.body}</p>
        </div>
      </div>
    </div>
  );
}

function SessionsTable({ sessions }: { sessions: SessionRow[] }) {
  if (!sessions.length) return <p className="text-sm text-gray-400">No sessions found.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase">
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
            <tr key={i} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
              <td className="py-2 text-gray-600 dark:text-gray-400">
                {new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </td>
              <td className="py-2 text-center font-medium">{s.gamesCount}</td>
              <td className="py-2 text-center">
                <span className="text-green-600">{s.wins}</span>
                <span className="text-gray-400 mx-0.5">/</span>
                <span className="text-yellow-600">{s.draws}</span>
                <span className="text-gray-400 mx-0.5">/</span>
                <span className="text-red-600">{s.losses}</span>
              </td>
              <td className="py-2 text-center">
                <span
                  className="font-bold text-sm"
                  style={{ color: winRateColor(s.winRate) }}
                >
                  {s.winRate}%
                </span>
              </td>
              <td className={`py-2 text-right font-mono text-sm ${s.ratingChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {s.ratingChange >= 0 ? '+' : ''}{s.ratingChange}
              </td>
              <td className="py-2 text-right text-gray-500 dark:text-gray-400">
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
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (error || !data) {
    return <div className="p-8 text-center text-red-500">{error ?? 'No data'}</div>;
  }

  if (data.totalGames === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-4xl mb-4">🎯</p>
        <h1 className="text-xl font-bold text-gray-800 dark:text-gray-200">No games yet</h1>
        <p className="text-gray-500 mt-2">Sync your Chess.com games to get tilt analysis.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Tilt & Time Coach</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Understand when you play your best chess
          </p>
        </div>
        {/* Format filter */}
        <div className="flex gap-1">
          {TIME_CLASSES.map((tc) => (
            <button
              key={tc.value}
              onClick={() => setTimeClass(tc.value)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                timeClass === tc.value
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
              }`}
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
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <SectionHeader
          title="Smart Stop Rules"
          subtitle="Personalised recommendations based on your patterns"
        />
        <div className="space-y-3">
          {data.recommendations.map((rec, i) => (
            <RecommendationCard key={i} rec={rec} />
          ))}
        </div>
      </div>

      {/* Tilt patterns grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Consecutive loss performance */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <SectionHeader
            title="Tilt Patterns"
            subtitle="Win rate based on prior consecutive losses"
          />
          {data.consecutiveLossStats.every((s) => s.games < 3) ? (
            <p className="text-sm text-gray-400">Not enough data yet.</p>
          ) : (
            <>
              <WinRateBar data={data.consecutiveLossStats} />
              <p className="text-xs text-gray-400 mt-2 text-center">
                Dashed line = your average. Faded bars = &lt;3 games.
              </p>
            </>
          )}
        </div>

        {/* Session position fatigue */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <SectionHeader
            title="Session Fatigue"
            subtitle="Win rate by game number within a session"
          />
          {data.sessionPositionStats.every((s) => s.games < 3) ? (
            <p className="text-sm text-gray-400">Not enough data yet.</p>
          ) : (
            <>
              <WinRateBar data={data.sessionPositionStats} />
              <p className="text-xs text-gray-400 mt-2 text-center">
                Are you sharper at the start or end of a session?
              </p>
            </>
          )}
        </div>
      </div>

      {/* Time analysis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Hour heatmap */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <SectionHeader
            title="Best Hours to Play (UTC)"
            subtitle="Colour = win rate · Brightness = volume"
          />
          <HourHeatmap hourlyStats={data.hourlyStats} />
        </div>

        {/* Day of week */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <SectionHeader
            title="Best Days to Play"
            subtitle="Win rate by day of the week"
          />
          {data.dayStats.every((d) => d.games < 3) ? (
            <p className="text-sm text-gray-400">Not enough data yet.</p>
          ) : (
            <WinRateBar data={data.dayStats} />
          )}
        </div>
      </div>

      {/* Recent sessions */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <SectionHeader
          title="Recent Sessions"
          subtitle="Your last 15 playing sessions"
        />
        <SessionsTable sessions={data.sessions} />
      </div>
    </div>
  );
}
