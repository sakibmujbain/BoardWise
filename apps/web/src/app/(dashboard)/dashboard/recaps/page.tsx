'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface WeeklyRecap {
  weekStart: string;
  weekEnd: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
  ratingDelta: number | null;
  ratingStart: number | null;
  ratingEnd: number | null;
  topOpening: string | null;
  maxConsec: number;
  byClass: Record<string, { games: number; wins: number }>;
  previousWeek: { gamesPlayed: number; winRate: number | null; ratingDelta: number | null };
  biggestBlunder: {
    played_move_uci: string; best_move_uci: string; swing_cp: number;
    ply: number; opening_name: string | null; end_time: string; result: string;
  } | null;
  bestMoment: {
    played_move_uci: string; best_move_uci: string; ply: number;
    opening_name: string | null; end_time: string;
  } | null;
  notes: string[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getWeekStart(offset = 0): string {
  const d = new Date();
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (day === 0 ? -6 : 1 - day) + offset * 7);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function formatWeekRange(start: string): string {
  const s = new Date(start);
  const e = new Date(s);
  e.setUTCDate(e.getUTCDate() + 6);
  return `${s.toLocaleDateString('en', { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function movePly(ply: number) {
  return `Move ${Math.ceil(ply / 2)}${ply % 2 === 1 ? '' : '…'}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatBlock({ label, value, sub, color }: {
  label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4">
      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-2xl font-bold ${color ?? 'text-gray-900 dark:text-gray-100'}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function DeltaBadge({ current, previous, label }: { current: number | null; previous: number | null; label: string }) {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  const color = diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-500' : 'text-gray-400';
  return (
    <span className={`text-xs font-medium ${color}`}>
      {diff > 0 ? '↑' : diff < 0 ? '↓' : '→'} {Math.abs(diff)}% vs last week {label}
    </span>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function RecapsPage() {
  const [recap, setRecap] = useState<WeeklyRecap | null>(null);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);

  const weekParam = getWeekStart(weekOffset);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/recap/weekly?week=${weekParam}`)
      .then((r) => r.json())
      .then((d) => { setRecap(d as WeeklyRecap); setLoading(false); })
      .catch(() => setLoading(false));
  }, [weekParam]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!recap) {
    return <div className="p-8 text-center text-gray-400">Failed to load recap.</div>;
  }

  const winRateColor = recap.winRate !== null
    ? recap.winRate >= 60 ? 'text-green-600' : recap.winRate >= 50 ? 'text-indigo-600'
    : recap.winRate >= 40 ? 'text-yellow-600' : 'text-red-500'
    : 'text-gray-400';

  const ratingColor = recap.ratingDelta === null ? 'text-gray-400'
    : recap.ratingDelta > 0 ? 'text-green-600' : recap.ratingDelta < 0 ? 'text-red-500' : 'text-gray-400';

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Header + week navigator */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Weekly Recap</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {formatWeekRange(recap.weekStart)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setWeekOffset((o) => o - 1)}
            className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800">
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm text-gray-500 dark:text-gray-400 min-w-[90px] text-center">
            {weekOffset === 0 ? 'This week' : weekOffset === -1 ? 'Last week' : `${Math.abs(weekOffset)} weeks ago`}
          </span>
          <button onClick={() => setWeekOffset((o) => Math.min(0, o + 1))}
            disabled={weekOffset >= 0}
            className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {recap.gamesPlayed === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-10 text-center">
          <p className="text-4xl mb-3">📭</p>
          <p className="text-lg font-semibold text-gray-700 dark:text-gray-300">No games this week</p>
          <p className="text-sm text-gray-400 mt-1">Sync your games and come back after playing.</p>
        </div>
      ) : (
        <>
          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatBlock label="Games Played" value={recap.gamesPlayed}
              sub={`${recap.previousWeek.gamesPlayed} last week`} />
            <StatBlock label="Win Rate" value={recap.winRate !== null ? `${recap.winRate}%` : '—'}
              color={winRateColor} />
            <StatBlock label="W / D / L" value={`${recap.wins} / ${recap.draws} / ${recap.losses}`} />
            <StatBlock
              label="Rating Change"
              value={recap.ratingDelta !== null ? (recap.ratingDelta >= 0 ? `+${recap.ratingDelta}` : `${recap.ratingDelta}`) : '—'}
              color={ratingColor}
              sub={recap.ratingStart && recap.ratingEnd ? `${recap.ratingStart} → ${recap.ratingEnd}` : undefined}
            />
          </div>

          {/* Comparison */}
          {recap.previousWeek.winRate !== null && recap.winRate !== null && (
            <div className="text-sm text-center">
              <DeltaBadge current={recap.winRate} previous={recap.previousWeek.winRate} label="win rate" />
            </div>
          )}

          {/* Notes / insights */}
          {recap.notes.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">
                This Week&apos;s Insights
              </h2>
              <ul className="space-y-2">
                {recap.notes.map((note, i) => (
                  <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <span className="text-indigo-400 mt-0.5 shrink-0">•</span>
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* By time class */}
          {Object.keys(recap.byClass).length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-3">
                By Time Control
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.entries(recap.byClass).map(([tc, s]) => {
                  const wr = Math.round((s.wins / s.games) * 100);
                  return (
                    <div key={tc} className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3">
                      <p className="text-xs capitalize font-semibold text-gray-500 dark:text-gray-400 mb-1">{tc}</p>
                      <p className="text-lg font-bold text-gray-900 dark:text-gray-100">{s.games} games</p>
                      <p className={`text-sm font-medium ${wr >= 50 ? 'text-green-600' : 'text-red-500'}`}>
                        {wr}% win rate
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Biggest blunder & Best moment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {recap.biggestBlunder && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-red-500 dark:text-red-400 mb-2">
                  🚨 Biggest Blunder
                </p>
                <p className="text-sm text-red-800 dark:text-red-300">
                  <strong>{recap.biggestBlunder.played_move_uci}</strong> when best was{' '}
                  <strong className="text-green-700 dark:text-green-400">{recap.biggestBlunder.best_move_uci}</strong>
                </p>
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                  -{recap.biggestBlunder.swing_cp} cp · {movePly(recap.biggestBlunder.ply)}
                  {recap.biggestBlunder.opening_name ? ` · ${recap.biggestBlunder.opening_name}` : ''}
                </p>
              </div>
            )}

            {recap.bestMoment && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-green-600 dark:text-green-400 mb-2">
                  ✨ Best Moment
                </p>
                <p className="text-sm text-green-800 dark:text-green-300">
                  Played <strong>{recap.bestMoment.played_move_uci}</strong> — the engine&apos;s top choice
                </p>
                <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                  {movePly(recap.bestMoment.ply)}
                  {recap.bestMoment.opening_name ? ` · ${recap.bestMoment.opening_name}` : ''}
                </p>
              </div>
            )}
          </div>

          {/* Top opening */}
          {recap.topOpening && (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-center gap-4">
              <span className="text-3xl">♟</span>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide mb-0.5">Most played opening this week</p>
                <p className="font-semibold text-gray-900 dark:text-gray-100">{recap.topOpening}</p>
              </div>
            </div>
          )}

          {/* Tilt warning */}
          {recap.maxConsec >= 2 && (
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-4">
              <p className="font-medium text-yellow-800 dark:text-yellow-300">
                ⚠️ Tilt warning: {recap.maxConsec} consecutive losses in one stretch
              </p>
              <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-1">
                Next time you hit {recap.maxConsec >= 3 ? '3' : '2'} losses in a row, consider taking a break.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
