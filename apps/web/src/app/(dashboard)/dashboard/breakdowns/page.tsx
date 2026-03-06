'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FilterBar } from '@/components/dashboard/filter-bar';
import { BreakdownChart } from '@/components/dashboard/breakdown-chart';
import { SectionHeader } from '@/components/ui/section-header';
import { WdlBar } from '@/components/ui/wdl-bar';
import { Loader2 } from 'lucide-react';

interface BreakdownData {
  byColor: Array<{ color: string; wins: number; draws: number; losses: number; total: number; winRate: number }>;
  byTimeClass: Array<{ timeClass: string; wins: number; draws: number; losses: number; total: number; winRate: number; avgRating: number }>;
  byOpponentBand: Array<{ band: string; bandMin: number; wins: number; draws: number; losses: number; total: number; winRate: number }>;
  topOpenings: Array<{ openingName: string | null; eco: string | null; color: string; wins: number; draws: number; losses: number; total: number; winRate: number }>;
}

interface PhaseData {
  phases: Array<{ name: string; wins: number; draws: number; losses: number; total: number; winRate: number }>;
}

const PHASE_DESCRIPTIONS: Record<string, string> = {
  opening: '≤15 moves',
  middlegame: '16–40 moves',
  endgame: '40+ moves',
};

function BreakdownsContent() {
  const searchParams = useSearchParams();
  const [data, setData] = useState<BreakdownData | null>(null);
  const [phases, setPhases] = useState<PhaseData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = searchParams.toString();
    Promise.all([
      fetch(`/api/dashboard/breakdowns?${qs}`).then((r) => r.json()),
      fetch(`/api/dashboard/phases?${qs}`).then((r) => r.json()),
    ]).then(([bd, ph]) => {
      setData(bd);
      setPhases(ph);
      setLoading(false);
    });
  }, [searchParams]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Breakdowns</h1>
        <p className="text-muted-foreground text-sm">Performance broken down by various dimensions.</p>
      </div>

      <FilterBar />

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="space-y-6">
          {/* Color + Time class side by side */}
          <div className="grid gap-4 lg:grid-cols-2">
            {data && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <SectionHeader title="By Color" />
                <BreakdownChart
                  title=""
                  data={data.byColor.map((c) => ({ label: c.color, ...c }))}
                />
                <div className="space-y-3">
                  {data.byColor.map((c) => (
                    <div key={c.color} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="capitalize font-medium">{c.color}</span>
                        <span className="text-muted-foreground">{c.total} games · {c.winRate}% win</span>
                      </div>
                      <WdlBar wins={c.wins} draws={c.draws} losses={c.losses} showLabels={false} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <SectionHeader title="By Time Class" />
                <BreakdownChart
                  title=""
                  data={data.byTimeClass.map((t) => ({ label: t.timeClass, ...t }))}
                />
                <div className="space-y-3">
                  {data.byTimeClass.map((t) => (
                    <div key={t.timeClass} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="capitalize font-medium">{t.timeClass}</span>
                        <span className="text-muted-foreground">{t.total} games · avg {t.avgRating}</span>
                      </div>
                      <WdlBar wins={t.wins} draws={t.draws} losses={t.losses} showLabels={false} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Phase performance */}
          {phases && phases.phases.some((p) => p.total > 0) && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <SectionHeader title="Phase Performance" description="How quickly games end determines the phase" />
              <div className="grid gap-3 sm:grid-cols-3">
                {phases.phases.map((p) => (
                  <div key={p.name} className="rounded-lg bg-secondary/50 p-4 space-y-3">
                    <div>
                      <p className="text-sm font-medium capitalize">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{PHASE_DESCRIPTIONS[p.name]}</p>
                    </div>
                    <p className="text-2xl font-bold">{p.total > 0 ? `${p.winRate}%` : '—'}</p>
                    <WdlBar wins={p.wins} draws={p.draws} losses={p.losses} showLabels={true} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Opponent rating band */}
          {data && data.byOpponentBand.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <SectionHeader title="By Opponent Rating Band" description="Win rate vs different rating ranges" />
              <BreakdownChart
                title=""
                data={data.byOpponentBand.map((b) => ({ label: b.band, ...b }))}
              />
            </div>
          )}

          {/* Top openings */}
          {data && data.topOpenings.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <SectionHeader title="Top Openings" description="Most played openings and results" />
              <div className="space-y-3">
                {data.topOpenings.map((o, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        {o.eco && <span className="shrink-0 text-xs font-mono text-muted-foreground">{o.eco}</span>}
                        <span className="truncate font-medium">{o.openingName ?? 'Unknown'}</span>
                        <span className="shrink-0 text-xs capitalize text-muted-foreground">({o.color})</span>
                      </div>
                      <span className="shrink-0 text-muted-foreground ml-4">{o.total} · {o.winRate}%</span>
                    </div>
                    <WdlBar wins={o.wins} draws={o.draws} losses={o.losses} showLabels={false} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function BreakdownsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
      <BreakdownsContent />
    </Suspense>
  );
}
