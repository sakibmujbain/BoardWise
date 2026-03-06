'use client';

import { useEffect, useState } from 'react';
import { StatCard } from '@/components/ui/stat-card';
import { WdlBar } from '@/components/ui/wdl-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { RatingChart } from '@/components/dashboard/rating-chart';
import { SyncButton } from '@/components/dashboard/sync-button';
import { FilterBar } from '@/components/dashboard/filter-bar';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import Link from 'next/link';

interface OverviewData {
  ratings: Record<string, number | null>;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  ratingDelta: number;
  recentForm: { wins: number; draws: number; losses: number };
  currentStreak: { count: number; type: 'win' | 'loss' | null };
}

interface TrendsData {
  weekly: Array<{ week: string; avgRating: number; winRate: number; total: number }>;
  monthly: Array<{ month: string; avgRating: number; winRate: number; total: number }>;
  streaks: { longestWin: number; longestLoss: number };
}

const TIME_CLASS_LABELS: Record<string, string> = {
  bullet: '🔫 Bullet',
  blitz: '⚡ Blitz',
  rapid: '🕐 Rapid',
  daily: '📅 Daily',
};

function DashboardContent() {
  const searchParams = useSearchParams();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [trends, setTrends] = useState<TrendsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const qs = searchParams.toString();
      const [ov, tr] = await Promise.all([
        fetch(`/api/dashboard/overview?${qs}`).then((r) => r.json()),
        fetch(`/api/dashboard/trends?${qs}`).then((r) => r.json()),
      ]);
      setOverview(ov);
      setTrends(tr);
      setLoading(false);
    }
    load();
  }, [searchParams]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const ov = overview;
  const tr = trends;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm">Your chess performance at a glance.</p>
        </div>
        <SyncButton />
      </div>

      {/* Filters */}
      <FilterBar />

      {ov && ov.totalGames === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-3">
          <p className="text-lg font-medium">No games found</p>
          <p className="text-sm text-muted-foreground">
            Link your Chess.com account in{' '}
            <Link href="/settings" className="text-primary hover:underline">Settings</Link>{' '}
            and sync your games to get started.
          </p>
        </div>
      ) : (
        <>
          {/* Stat cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Games"
              value={ov?.totalGames.toLocaleString() ?? '—'}
              sub={ov ? `${ov.wins}W · ${ov.draws}D · ${ov.losses}L` : undefined}
            />
            <StatCard
              label="Win Rate"
              value={ov ? `${ov.winRate}%` : '—'}
              sub="all filtered games"
            />
            <StatCard
              label="Rating Delta"
              value={ov ? (ov.ratingDelta >= 0 ? `+${ov.ratingDelta}` : String(ov.ratingDelta)) : '—'}
              trend={ov?.ratingDelta}
              sub="over this period"
            />
            <StatCard
              label="Current Streak"
              value={
                ov?.currentStreak.count
                  ? `${ov.currentStreak.count} ${ov.currentStreak.type === 'win' ? 'wins' : 'losses'}`
                  : '—'
              }
              sub={
                tr
                  ? `Best win: ${tr.streaks.longestWin} · Best loss: ${tr.streaks.longestLoss}`
                  : undefined
              }
            />
          </div>

          {/* Recent form */}
          {ov && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <SectionHeader title="Recent Form" description="Last 20 games" />
              <WdlBar wins={ov.recentForm.wins} draws={ov.recentForm.draws} losses={ov.recentForm.losses} />
            </div>
          )}

          {/* Ratings per time class */}
          {ov && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <SectionHeader title="Ratings by Time Class" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Object.entries(TIME_CLASS_LABELS).map(([tc, label]) => (
                  <div key={tc} className="rounded-lg bg-secondary/50 p-3 text-center">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-1 text-xl font-bold">
                      {ov.ratings[tc] ?? <span className="text-muted-foreground text-sm">—</span>}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rating trend chart */}
          {tr && tr.weekly.length > 1 && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <SectionHeader
                title="Rating Trend"
                description="Weekly average rating"
              />
              <RatingChart data={tr.weekly} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    }>
      <DashboardContent />
    </Suspense>
  );
}
