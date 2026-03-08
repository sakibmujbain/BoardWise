'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import { WdlBar } from '@/components/ui/wdl-bar';
import { RatingChart } from '@/components/dashboard/rating-chart';
import { SyncButton } from '@/components/dashboard/sync-button';
import { FilterBar } from '@/components/dashboard/filter-bar';
import { Counter } from '@/components/ui/counter';
import { PerformanceArc } from '@/components/dashboard/performance-arc';
import { GameHistory } from '@/components/dashboard/game-history';
import { TiltMeter } from '@/components/dashboard/tilt-meter';

interface OverviewData {
  ratings: Record<string, number | null>;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  ratingDelta: number;
  recentForm: { wins: number; draws: number; losses: number };
  recentGameResults?: ('win' | 'draw' | 'loss')[];
  currentStreak: { count: number; type: 'win' | 'loss' | null };
}

interface TrendsData {
  weekly: Array<{ week: string; avgRating: number; winRate: number; total: number }>;
  monthly: Array<{ month: string; avgRating: number; winRate: number; total: number }>;
  streaks: { longestWin: number; longestLoss: number };
}

interface OpeningRow {
  opening_name: string;
  color: string;
  games: number;
  win_rate: number;
}

const TIME_CLASSES = [
  { key: 'bullet', label: '🔫 Bullet', icon: '🔫' },
  { key: 'blitz', label: '⚡ Blitz', icon: '⚡' },
  { key: 'rapid', label: '🕐 Rapid', icon: '🕐' },
  { key: 'daily', label: '📅 Daily', icon: '📅' },
];

const glass = (): React.CSSProperties => ({
  background: 'rgba(255,255,255,0.035)',
  border: '1px solid rgba(34,197,94,0.14)',
  borderRadius: 20,
  backdropFilter: 'blur(24px)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 24px rgba(0,0,0,0.25)',
  transition: 'all 0.2s ease',
});

const sectionLabel: React.CSSProperties = {
  fontSize: 9,
  fontWeight: 700,
  color: '#86efac',
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  opacity: 0.5,
  marginBottom: 4,
  fontFamily: 'system-ui',
};

function DashboardContent() {
  const searchParams = useSearchParams();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [trends, setTrends] = useState<TrendsData | null>(null);
  const [openings, setOpenings] = useState<OpeningRow[]>([]);
  const [tiltNote, setTiltNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoverCard, setHoverCard] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const qs = searchParams.toString();
      const [ov, tr, openRes, tiltRes] = await Promise.all([
        fetch(`/api/dashboard/overview?${qs}`).then((r) => r.json()),
        fetch(`/api/dashboard/trends?${qs}`).then((r) => r.json()),
        fetch(`/api/openings?${qs}&minGames=3`).then((r) => r.json()).catch(() => ({ openings: [] })),
        fetch(`/api/tilt?${qs}`).then((r) => r.json()).catch(() => ({ recommendations: [] })),
      ]);
      setOverview(ov);
      setTrends(tr);
      setOpenings(Array.isArray(openRes.openings) ? openRes.openings.slice(0, 5) : []);
      const recs = tiltRes?.recommendations;
      setTiltNote(Array.isArray(recs) && recs.length > 0 ? recs[0]?.body ?? null : null);
      setLoading(false);
    }
    load();
  }, [searchParams]);

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 400,
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ position: 'relative', width: 48, height: 48 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              border: '2px solid rgba(34,197,94,0.15)',
              borderTop: '2px solid #22c55e',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        </div>
        <p style={{ fontSize: 13, color: '#86efac', opacity: 0.5 }}>Loading your stats…</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const ov = overview;
  const tr = trends;
  const performanceScore = ov?.winRate ?? 0;
  const bestRatingKey = ov?.ratings
    ? (Object.entries(ov.ratings).filter(([, v]) => v != null) as [string, number][]).sort(
        (a, b) => (b[1] ?? 0) - (a[1] ?? 0)
      )[0]?.[0]
    : null;
  const bestRating = bestRatingKey ? (ov?.ratings?.[bestRatingKey] ?? null) : null;
  const tcLabel = TIME_CLASSES.find((t) => t.key === bestRatingKey)?.label ?? 'Blitz';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* ── Page header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 32,
                fontWeight: 900,
                letterSpacing: '-0.03em',
                background: 'linear-gradient(135deg, #f0fdf4 30%, #86efac)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                fontFamily: 'Georgia, serif',
              }}
            >
              Overview
            </h1>
            {ov && ov.totalGames > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 10px',
                  borderRadius: 99,
                  background: 'rgba(34,197,94,0.1)',
                  border: '1px solid rgba(34,197,94,0.25)',
                }}
              >
                <div
                  className="dashboard-live-dot"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: '#22c55e',
                    boxShadow: '0 0 8px #22c55e',
                  }}
                />
                <span style={{ fontSize: 10, color: '#22c55e', fontWeight: 700, letterSpacing: '0.08em' }}>LIVE</span>
              </div>
            )}
          </div>
          <p style={{ margin: 0, fontSize: 13, color: '#86efac', opacity: 0.5, fontFamily: 'system-ui' }}>
            {ov?.totalGames
              ? `Last synced recently · ${ov.totalGames.toLocaleString()} games analyzed`
              : 'Your chess performance at a glance.'}
          </p>
        </div>
        <SyncButton />
      </div>

      <FilterBar />

      {ov && ov.totalGames === 0 ? (
        <div style={{ ...glass(), padding: '48px 32px', textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>♟</div>
          <p style={{ fontSize: 17, fontWeight: 700, color: '#f0fdf4', marginBottom: 8 }}>No games found</p>
          <p style={{ fontSize: 13, color: '#86efac', opacity: 0.6, lineHeight: 1.6 }}>
            Link your Chess.com account in{' '}
            <Link href="/settings" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>
              Settings
            </Link>{' '}
            and sync your games to get started.
          </p>
        </div>
      ) : (
        <>
          {/* ═══ ROW 1: HERO STATS ═══ */}
          <div
            className="grid gap-3.5 mb-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]"
            style={{ marginBottom: 16 }}
          >
            {/* Performance Score hero card */}
            <div
              style={{
                ...glass(),
                padding: '24px 26px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                background: 'rgba(34,197,94,0.05)',
                border: '1px solid rgba(34,197,94,0.22)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: -20,
                  right: -20,
                  width: 120,
                  height: 120,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, rgba(34,197,94,0.12) 0%, transparent 70%)',
                }}
              />
              <div>
                <p style={{ ...sectionLabel, color: '#22c55e', margin: '0 0 6px' }}>Performance Score</p>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
                  <p
                    style={{
                      fontSize: 48,
                      fontWeight: 900,
                      margin: 0,
                      color: '#22c55e',
                      letterSpacing: '-0.04em',
                      lineHeight: 1,
                      textShadow: '0 0 32px rgba(34,197,94,0.5)',
                    }}
                  >
                    <Counter target={performanceScore} suffix="%" />
                  </p>
                  {ov && ov.ratingDelta !== 0 && (
                    <div style={{ marginBottom: 6 }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: ov.ratingDelta > 0 ? '#22c55e' : '#ef4444',
                          fontWeight: 700,
                          background: ov.ratingDelta > 0 ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                          padding: '2px 8px',
                          borderRadius: 99,
                          marginBottom: 4,
                          fontFamily: 'system-ui',
                        }}
                      >
                        {ov.ratingDelta > 0 ? '+' : ''}{ov.ratingDelta} pts
                      </div>
                    </div>
                  )}
                </div>
                <PerformanceArc score={performanceScore} />
              </div>
              <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                {[
                  [`${ov?.wins ?? 0}W`, '#22c55e'],
                  [`${ov?.draws ?? 0}D`, '#eab308'],
                  [`${ov?.losses ?? 0}L`, '#ef4444'],
                ].map(([l, c]) => (
                  <div key={l} style={{ fontSize: 12, color: c, fontFamily: 'system-ui', fontWeight: 700, opacity: 0.8 }}>
                    {l}
                  </div>
                ))}
              </div>
            </div>

            {/* Stat cards */}
            {[
              {
                label: 'Total Games',
                value: ov?.totalGames ?? 0,
                suffix: '',
                sub: 'all time classes',
                icon: '♟',
                trend: null as number | null,
              },
              {
                label: tcLabel + ' Rating',
                value: bestRating ?? 0,
                suffix: '',
                sub: '⚡ best time class',
                icon: '⚡',
                trend: null as number | null,
              },
              {
                label: 'Rating Δ',
                value: ov?.ratingDelta ?? 0,
                suffix: '',
                sub: 'this period',
                icon: '📉',
                trend: ov?.ratingDelta ?? null,
              },
            ].map((s, i) => (
              <div
                key={s.label}
                style={{
                  ...glass(),
                  padding: '22px 22px',
                  cursor: 'default',
                  ...(hoverCard === i
                    ? {
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(34,197,94,0.3)',
                        transform: 'translateY(-3px)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 40px rgba(0,0,0,0.35)',
                      }
                    : {}),
                }}
                onMouseEnter={() => setHoverCard(i)}
                onMouseLeave={() => setHoverCard(null)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                  <p style={{ ...sectionLabel, margin: 0 }}>{s.label}</p>
                  <span style={{ fontSize: 16, opacity: 0.4 }}>{s.icon}</span>
                </div>
                <p
                  style={{
                    fontSize: 36,
                    fontWeight: 900,
                    margin: '0 0 10px',
                    letterSpacing: '-0.03em',
                    color: '#f0fdf4',
                  }}
                >
                  <Counter target={typeof s.value === 'number' ? s.value : 0} duration={900} />
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {s.trend != null && s.trend !== 0 && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 99,
                        color: s.trend >= 0 ? '#22c55e' : '#ef4444',
                        background: s.trend >= 0 ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                        fontFamily: 'system-ui',
                      }}
                    >
                      {s.trend >= 0 ? '+' : ''}{s.trend}
                    </span>
                  )}
                  <p style={{ fontSize: 11, color: '#86efac', opacity: 0.45, margin: 0, fontFamily: 'system-ui' }}>
                    {s.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* ═══ ROW 2: MIDDLE ═══ */}
          <div
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 16 }}
            className="grid-cols-1 lg:grid-cols-3"
          >
            {/* Recent Form */}
            <div style={{ ...glass(), padding: '22px 24px' }}>
              <p style={sectionLabel}>Recent Form</p>
              <p style={{ fontSize: 18, fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' }}>
                Last 20 Games
              </p>
              {ov?.recentGameResults && ov.recentGameResults.length > 0 ? (
                <GameHistory games={ov.recentGameResults} />
              ) : (
                <p style={{ fontSize: 12, color: '#86efac', opacity: 0.5 }}>No recent games</p>
              )}
              {ov && (ov.recentForm.wins + ov.recentForm.draws + ov.recentForm.losses) > 0 && (
                <div style={{ marginTop: 20 }}>
                  <WdlBar
                    wins={ov.recentForm.wins}
                    draws={ov.recentForm.draws}
                    losses={ov.recentForm.losses}
                  />
                </div>
              )}
            </div>

            {/* Top Openings */}
            <div style={{ ...glass(), padding: '22px 24px' }}>
              <p style={sectionLabel}>Top Openings</p>
              <p style={{ fontSize: 18, fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' }}>
                By Win Rate
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {openings.length === 0 ? (
                  <p style={{ fontSize: 12, color: '#86efac', opacity: 0.5 }}>Sync games to see openings</p>
                ) : (
                  openings.map((o, i) => (
                    <div key={`${o.opening_name}-${o.color}-${i}`}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: 5,
                          fontFamily: 'system-ui',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 10, opacity: 0.35, color: '#86efac', width: 12 }}>{i + 1}</span>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#f0fdf4' }}>{o.opening_name}</span>
                          <span style={{ fontSize: 9, color: '#86efac', opacity: 0.45 }}>
                            {o.color === 'white' ? '♙' : '♟'}
                          </span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 800, color: '#22c55e' }}>{Math.round(o.win_rate)}%</span>
                      </div>
                      <div style={{ height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 99 }}>
                        <div
                          style={{
                            height: '100%',
                            width: `${Math.min(100, o.win_rate)}%`,
                            borderRadius: 99,
                            background: 'linear-gradient(90deg, #22c55e, #16a34a)',
                            boxShadow: '0 0 6px rgba(34,197,94,0.35)',
                            transition: 'width 0.8s cubic-bezier(0.34,1.2,0.64,1)',
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Ratings + Tilt */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ ...glass(), padding: '20px 22px', flex: 1 }}>
                <p style={{ ...sectionLabel, marginBottom: 16 }}>Ratings by Time Class</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {TIME_CLASSES.map((tc) => {
                    const val = ov?.ratings?.[tc.key];
                    return (
                      <div
                        key={tc.key}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: 'rgba(0,0,0,0.3)',
                          border: '1px solid rgba(34,197,94,0.1)',
                        }}
                      >
                        <div style={{ fontSize: 10, color: '#86efac', opacity: 0.5, marginBottom: 4, fontFamily: 'system-ui' }}>
                          {tc.icon} {tc.key}
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em', color: '#f0fdf4' }}>
                          <Counter target={val ?? 0} duration={900} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div
                style={{
                  ...glass(),
                  padding: '18px 22px',
                  background: 'rgba(234,179,8,0.04)',
                  border: '1px solid rgba(234,179,8,0.2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                  <div>
                    <p style={{ ...sectionLabel, color: '#eab308', margin: '0 0 2px', opacity: 0.7 }}>Tilt Risk</p>
                    <p style={{ fontSize: 15, fontWeight: 800, margin: 0, color: '#eab308' }}>Moderate</p>
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      color: '#eab308',
                      background: 'rgba(234,179,8,0.15)',
                      border: '1px solid rgba(234,179,8,0.3)',
                      padding: '3px 8px',
                      borderRadius: 99,
                      fontFamily: 'system-ui',
                    }}
                  >
                    42%
                  </span>
                </div>
                <TiltMeter level={42} />
                <p
                  style={{
                    fontSize: 10,
                    color: '#86efac',
                    opacity: 0.4,
                    margin: '10px 0 0',
                    fontFamily: 'system-ui',
                    lineHeight: 1.5,
                  }}
                >
                  {tiltNote ?? 'Sync games and play more to get tilt insights.'}
                </p>
              </div>
            </div>
          </div>

          {/* ═══ ROW 3: CHART ═══ */}
          {tr && tr.weekly.length > 1 && (
            <div style={{ ...glass(), padding: '26px 28px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
                <div>
                  <p style={sectionLabel}>Rating Trend</p>
                  <p style={{ fontSize: 20, fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>
                    Weekly Average Rating
                  </p>
                </div>
                {tr.weekly.length > 0 && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 9, color: '#86efac', opacity: 0.4, marginBottom: 2, fontFamily: 'system-ui' }}>
                      Latest
                    </div>
                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 900,
                        color: '#22c55e',
                        letterSpacing: '-0.02em',
                        textShadow: '0 0 20px rgba(34,197,94,0.4)',
                      }}
                    >
                      {tr.weekly[tr.weekly.length - 1]?.avgRating ?? '—'}
                    </div>
                  </div>
                )}
              </div>
              <RatingChart data={tr.weekly} />
            </div>
          )}

          {/* Streak banner */}
          {ov && (ov.currentStreak.count > 0 || (tr && (tr.streaks.longestWin > 0 || tr.streaks.longestLoss > 0))) && (
            <div
              style={{
                marginTop: 14,
                ...glass(),
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 16,
                background: 'rgba(239,68,68,0.05)',
                border: '1px solid rgba(239,68,68,0.18)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span style={{ fontSize: 28 }}>🔥</span>
                <div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 9,
                      color: '#ef4444',
                      letterSpacing: '0.15em',
                      textTransform: 'uppercase',
                      opacity: 0.7,
                      fontFamily: 'system-ui',
                      fontWeight: 700,
                    }}
                  >
                    Current Streak
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 800, color: '#ef4444' }}>
                    {ov.currentStreak.count > 0
                      ? `${ov.currentStreak.count} ${ov.currentStreak.type === 'win' ? 'Wins' : 'Losses'}`
                      : '—'}
                  </p>
                </div>
              </div>
              {tr && (
                <div style={{ display: 'flex', gap: 24, fontFamily: 'system-ui' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, marginBottom: 2 }}>Best Win Streak</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#22c55e' }}>{tr.streaks.longestWin}</div>
                  </div>
                  <div style={{ width: 1, background: 'rgba(34,197,94,0.12)' }} />
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, marginBottom: 2 }}>Best Loss Streak</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#ef4444' }}>{tr.streaks.longestLoss}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
          <Loader2 style={{ width: 24, height: 24, color: '#22c55e', animation: 'spin 1s linear infinite' }} />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
