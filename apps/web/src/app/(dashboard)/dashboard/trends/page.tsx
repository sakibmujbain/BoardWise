'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FilterBar } from '@/components/dashboard/filter-bar';
import { WinRateChart } from '@/components/dashboard/winrate-chart';
import { SectionHeader } from '@/components/ui/section-header';
import { StatCard } from '@/components/ui/stat-card';
import { Loader2 } from 'lucide-react';

interface TrendsData {
  weekly: Array<{ week: string; avgRating: number; winRate: number; total: number; wins: number; draws: number; losses: number }>;
  monthly: Array<{ month: string; avgRating: number; winRate: number; total: number }>;
  streaks: { longestWin: number; longestLoss: number };
}

// ── Browser-side cache ────────────────────────────────────────────────────────
const CACHE_TTL = 2 * 60 * 1000;
const trendsCache = new Map<string, { data: TrendsData; fetchedAt: number }>();

function TrendsContent() {
  const searchParams = useSearchParams();
  const [data, setData] = useState<TrendsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [granularity, setGranularity] = useState<'weekly' | 'monthly'>('weekly');

  useEffect(() => {
    const key = searchParams.toString() || 'all';
    const cached = trendsCache.get(key);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
      setData(cached.data); setLoading(false); return;
    }
    setLoading(true);
    fetch(`/api/dashboard/trends?${searchParams.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d); setLoading(false);
        trendsCache.set(key, { data: d, fetchedAt: Date.now() });
      });
  }, [searchParams]);

  const chartData = granularity === 'weekly' ? data?.weekly : data?.monthly;

  const bestWeekRate = data?.weekly.length ? Math.max(...data.weekly.map((w) => w.winRate)) : null;
  const mostActiveTotal = data?.weekly.length ? Math.max(...data.weekly.map((w) => w.total)) : null;

  return (
    <div className="min-w-0 px-2 sm:px-0 space-y-4 md:space-y-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Trends</h1>
        <p className="text-muted-foreground text-xs sm:text-sm">Win rate and rating over time.</p>
      </div>

      <FilterBar />

      {loading && !data ? (
        <div className="flex justify-center py-12 md:py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {/* Mobile: compact 2x2 stat pills */}
          <div className="grid grid-cols-2 gap-2 md:hidden">
            <div className="rounded-xl px-3 py-2.5 text-center min-w-0 border border-border bg-card/80 backdrop-blur-sm">
              <p className="text-[8px] uppercase tracking-wider text-muted-foreground font-semibold">Win Streak</p>
              <p className="text-lg font-black text-foreground leading-tight mt-0.5">{data?.streaks.longestWin ?? '—'}</p>
              <p className="text-[9px] text-muted-foreground truncate">wins</p>
            </div>
            <div className="rounded-xl px-3 py-2.5 text-center min-w-0 border border-border bg-card/80 backdrop-blur-sm">
              <p className="text-[8px] uppercase tracking-wider text-muted-foreground font-semibold">Loss Streak</p>
              <p className="text-lg font-black text-foreground leading-tight mt-0.5">{data?.streaks.longestLoss ?? '—'}</p>
              <p className="text-[9px] text-muted-foreground truncate">losses</p>
            </div>
            <div className="rounded-xl px-3 py-2.5 text-center min-w-0 border border-border bg-card/80 backdrop-blur-sm">
              <p className="text-[8px] uppercase tracking-wider text-muted-foreground font-semibold">Best Week</p>
              <p className="text-lg font-black text-foreground leading-tight mt-0.5">{bestWeekRate != null ? `${bestWeekRate}%` : '—'}</p>
              <p className="text-[9px] text-muted-foreground truncate">win rate</p>
            </div>
            <div className="rounded-xl px-3 py-2.5 text-center min-w-0 border border-border bg-card/80 backdrop-blur-sm">
              <p className="text-[8px] uppercase tracking-wider text-muted-foreground font-semibold">Most Active</p>
              <p className="text-lg font-black text-foreground leading-tight mt-0.5">{mostActiveTotal ?? '—'}</p>
              <p className="text-[9px] text-muted-foreground truncate">games</p>
            </div>
          </div>

          {/* Desktop: full stat cards */}
          <div className="hidden md:grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Longest Win Streak" value={data?.streaks.longestWin ?? '—'} sub="consecutive wins" />
            <StatCard label="Longest Loss Streak" value={data?.streaks.longestLoss ?? '—'} sub="consecutive losses" />
            <StatCard
              label="Best Week"
              value={bestWeekRate != null ? `${bestWeekRate}%` : '—'}
              sub="highest weekly win rate"
            />
            <StatCard
              label="Most Active Week"
              value={mostActiveTotal ?? '—'}
              sub="games in a single week"
            />
          </div>

          {/* Win rate chart */}
          <div className="rounded-xl border border-border bg-card p-3 sm:p-5 space-y-3 sm:space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <SectionHeader title="Win Rate Over Time" />
              <div className="flex rounded-lg border border-border overflow-hidden text-xs shrink-0">
                {(['weekly', 'monthly'] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setGranularity(g)}
                    className={`px-3 py-1.5 capitalize transition-colors ${granularity === g ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-secondary'} ${g !== 'weekly' ? 'border-l border-border' : ''}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <WinRateChart data={chartData ?? []} granularity={granularity} />
          </div>

          {/* Weekly games volume */}
          {data && data.weekly.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-3 sm:p-5 space-y-3 sm:space-y-4 min-w-0">
              <SectionHeader title="Games per Week" description="Activity over time" />
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-xs sm:text-sm min-w-[320px]">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-1.5 sm:py-2 text-left font-medium text-muted-foreground">Week</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">Games</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">W</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">D</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">L</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">Win%</th>
                      <th className="py-1.5 sm:py-2 text-right font-medium text-muted-foreground">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.weekly].reverse().slice(0, 12).map((w) => (
                      <tr key={w.week} className="border-b border-border last:border-0">
                        <td className="py-1.5 sm:py-2 text-muted-foreground whitespace-nowrap">
                          {new Date(w.week).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums">{w.total}</td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums text-win">{w.wins}</td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums text-draw">{w.draws}</td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums text-loss">{w.losses}</td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums font-medium">{w.winRate}%</td>
                        <td className="py-1.5 sm:py-2 text-right tabular-nums text-muted-foreground">{w.avgRating}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TrendsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
      <TrendsContent />
    </Suspense>
  );
}
