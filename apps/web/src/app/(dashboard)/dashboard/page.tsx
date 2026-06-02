'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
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

// ── Browser-side in-memory cache ──────────────────────────────────────────────
// Survives navigation within the session (module variable persists while tab is
// open). Avoids re-fetching when the user leaves and returns to the dashboard.
const BROWSER_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

interface DashboardSnapshot {
  overview: OverviewData;
  trends: TrendsData;
  openings: OpeningRow[];
  tiltNote: string | null;
  fetchedAt: number;
}

const browserCache = new Map<string, DashboardSnapshot>();

function getCachedSnapshot(key: string): DashboardSnapshot | null {
  const entry = browserCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > BROWSER_CACHE_TTL_MS) {
    browserCache.delete(key);
    return null;
  }
  return entry;
}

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
  const hasData = overview !== null;
  const [hoverCard, setHoverCard] = useState<number | null>(null);
  const [activeScrollIndex, setActiveScrollIndex] = useState(0);
  const [showSwipeHint, setShowSwipeHint] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const updateActiveIndex = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const card = el.querySelector('[data-dashboard-card]');
    if (!card) return;
    const cardWidth = (card as HTMLElement).offsetWidth;
    const gap = 14;
    const index = Math.round(el.scrollLeft / (cardWidth + gap));
    const active = Math.min(2, Math.max(0, index));
    setActiveScrollIndex(active);
    if (el.scrollLeft > 8 || active === 2) setShowSwipeHint(false);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateActiveIndex, { passive: true });
    return () => el.removeEventListener('scroll', updateActiveIndex);
  }, [updateActiveIndex]);

  useEffect(() => {
    async function load() {
      const qs = searchParams.toString();
      const cacheKey = qs || 'all';

      // Serve from browser cache instantly — no spinner, no requests
      const cached = getCachedSnapshot(cacheKey);
      if (cached) {
        setOverview(cached.overview);
        setTrends(cached.trends);
        setOpenings(cached.openings);
        setTiltNote(cached.tiltNote);
        setLoading(false);
        return;
      }

      setLoading(true);
      const [ov, tr, openRes, tiltRes] = await Promise.all([
        fetch(`/api/dashboard/overview?${qs}`).then((r) => r.json()),
        fetch(`/api/dashboard/trends?${qs}`).then((r) => r.json()),
        fetch(`/api/openings?${qs}&minGames=3`).then((r) => r.json()).catch(() => ({ openings: [] })),
        fetch(`/api/tilt?${qs}`).then((r) => r.json()).catch(() => ({ recommendations: [] })),
      ]);

      const openingsList = Array.isArray(openRes.openings) ? openRes.openings.slice(0, 5) : [];
      const recs = tiltRes?.recommendations;
      const note = Array.isArray(recs) && recs.length > 0 ? recs[0]?.body ?? null : null;

      setOverview(ov);
      setTrends(tr);
      setOpenings(openingsList);
      setTiltNote(note);
      setLoading(false);

      // Save to browser cache for instant loads on next visit
      browserCache.set(cacheKey, {
        overview: ov,
        trends: tr,
        openings: openingsList,
        tiltNote: note,
        fetchedAt: Date.now(),
      });
    }
    load();
  }, [searchParams]);

  // Only show full-page spinner on initial load (no data yet).
  // On filter changes, keep showing the previous data while new data loads.
  if (loading && !hasData) {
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
    <div
      className="min-w-0 px-2 sm:px-0"
      style={{ display: 'flex', flexDirection: 'column', gap: 24, opacity: loading ? 0.6 : 1, transition: 'opacity 0.15s' }}
    >
      {/* ── Page header: one compact row ── */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2"
        style={{ marginBottom: 12 }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <h1
            className="text-xl sm:text-2xl md:text-[28px] shrink-0"
            style={{
              margin: 0,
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
                gap: 4,
                padding: '2px 8px',
                borderRadius: 99,
                background: 'rgba(34,197,94,0.1)',
                border: '1px solid rgba(34,197,94,0.25)',
                flexShrink: 0,
              }}
            >
              <div
                className="dashboard-live-dot"
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: '50%',
                  background: '#22c55e',
                  boxShadow: '0 0 6px #22c55e',
                }}
              />
              <span style={{ fontSize: 9, color: '#22c55e', fontWeight: 700, letterSpacing: '0.08em' }}>LIVE</span>
            </div>
          )}
          <span style={{ marginLeft: 8, fontSize: 12, color: '#86efac', opacity: 0.5, fontFamily: 'system-ui', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {ov?.totalGames
              ? ` · ${ov.totalGames.toLocaleString()} games`
              : ' · Your chess at a glance'}
          </span>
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
          {/* ═══ ROW 1: HERO STATS (compact on mobile) ═══ */}
          <div className="flex flex-col md:contents gap-2 min-w-0" style={{ marginBottom: 16 }}>
            {/* Mobile: single grid with compact performance + 3 small stat cards in one row */}
            <div className="grid grid-cols-1 gap-2 md:hidden">
              {/* Performance Score — compact strip */}
              <div
                className="min-w-0 px-3 py-2.5 flex flex-row items-center justify-between gap-3"
                style={{
                  ...glass(),
                  background: 'rgba(34,197,94,0.05)',
                  border: '1px solid rgba(34,197,94,0.22)',
                  borderRadius: 12,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <p style={{ ...sectionLabel, color: '#22c55e', margin: 0, fontSize: 8 }}>Performance</p>
                  <p className="text-xl font-black text-[#22c55e] leading-none" style={{ letterSpacing: '-0.04em' }}>
                    <Counter target={performanceScore} suffix="%" />
                  </p>
                  {ov && ov.ratingDelta !== 0 && (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                      style={{
                        color: ov.ratingDelta > 0 ? '#22c55e' : '#ef4444',
                        background: ov.ratingDelta > 0 ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                      }}
                    >
                      {ov.ratingDelta > 0 ? '+' : ''}{ov.ratingDelta}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[10px] font-bold opacity-80">
                  <span style={{ color: '#22c55e' }}>{ov?.wins ?? 0}W</span>
                  <span style={{ color: '#eab308' }}>{ov?.draws ?? 0}D</span>
                  <span style={{ color: '#ef4444' }}>{ov?.losses ?? 0}L</span>
                </div>
                <div className="hidden sm:block shrink-0 scale-75 origin-center">
                  <PerformanceArc score={performanceScore} />
                </div>
              </div>
              {/* Three stat pills in one row */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Games', value: ov?.totalGames ?? 0, sub: 'all', icon: '♟', trend: null as number | null },
                  { label: tcLabel.split(' ')[0], value: bestRating ?? 0, sub: 'best', icon: '⚡', trend: null as number | null },
                  { label: 'Δ', value: ov?.ratingDelta ?? 0, sub: 'period', icon: '📉', trend: ov?.ratingDelta ?? null },
                ].map((s, i) => (
                  <div
                    key={s.label}
                    className="min-w-0 px-2 py-2 rounded-xl text-center"
                    style={{
                      ...glass(),
                      ...(hoverCard === i ? { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(34,197,94,0.25)' } : {}),
                    }}
                    onMouseEnter={() => setHoverCard(i)}
                    onMouseLeave={() => setHoverCard(null)}
                  >
                    <p className="text-[8px] uppercase tracking-wider opacity-50 truncate" style={sectionLabel}>{s.label}</p>
                    <p className="text-base sm:text-lg font-black leading-tight mt-0.5" style={{ color: '#f0fdf4' }}>
                      <Counter target={typeof s.value === 'number' ? s.value : 0} duration={900} />
                    </p>
                    <p className="text-[9px] text-[#86efac] opacity-45 truncate">{s.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Desktop: original layout */}
            <div
              className="hidden md:grid md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] gap-3.5 min-w-0"
              style={{ marginBottom: 16 }}
            >
              {/* Performance Score hero card */}
              <div
                className="min-w-0 p-4 lg:p-5"
                style={{
                  ...glass(),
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
                  <div className="flex items-end gap-2">
                    <p className="text-3xl lg:text-4xl font-black text-[#22c55e] leading-none" style={{ letterSpacing: '-0.04em', textShadow: '0 0 32px rgba(34,197,94,0.5)' }}>
                      <Counter target={performanceScore} suffix="%" />
                    </p>
                    {ov && ov.ratingDelta !== 0 && (
                      <span
                        className="text-xs font-bold px-2 py-0.5 rounded-full"
                        style={{
                          color: ov.ratingDelta > 0 ? '#22c55e' : '#ef4444',
                          background: ov.ratingDelta > 0 ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                        }}
                      >
                        {ov.ratingDelta > 0 ? '+' : ''}{ov.ratingDelta} pts
                      </span>
                    )}
                  </div>
                  <PerformanceArc score={performanceScore} />
                </div>
                <div className="flex gap-2 mt-2 text-xs font-bold opacity-80">
                  <span style={{ color: '#22c55e' }}>{ov?.wins ?? 0}W</span>
                  <span style={{ color: '#eab308' }}>{ov?.draws ?? 0}D</span>
                  <span style={{ color: '#ef4444' }}>{ov?.losses ?? 0}L</span>
                </div>
              </div>

              {/* Stat cards */}
              {[
                { label: 'Total Games', value: ov?.totalGames ?? 0, sub: 'all time classes', icon: '♟', trend: null as number | null },
                { label: tcLabel + ' Rating', value: bestRating ?? 0, sub: '⚡ best time class', icon: '⚡', trend: null as number | null },
                { label: 'Rating Δ', value: ov?.ratingDelta ?? 0, sub: 'this period', icon: '📉', trend: ov?.ratingDelta ?? null },
              ].map((s, i) => (
                <div
                  key={s.label}
                  className="min-w-0 p-4 lg:p-5"
                  style={{
                    ...glass(),
                    cursor: 'default',
                    ...(hoverCard === i
                      ? {
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid rgba(34,197,94,0.3)',
                          transform: 'translateY(-3px)',
                          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 40px rgba(0,0,0,0.35)',
                        }
                      : {}),
                  }}
                  onMouseEnter={() => setHoverCard(i)}
                  onMouseLeave={() => setHoverCard(null)}
                >
                  <div className="flex justify-between items-start mb-2">
                    <p style={{ ...sectionLabel, margin: 0 }}>{s.label}</p>
                    <span className="text-base opacity-40">{s.icon}</span>
                  </div>
                  <p className="text-2xl lg:text-3xl font-black leading-tight" style={{ color: '#f0fdf4' }}>
                    <Counter target={typeof s.value === 'number' ? s.value : 0} duration={900} />
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {s.trend != null && s.trend !== 0 && (
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{
                          color: s.trend >= 0 ? '#22c55e' : '#ef4444',
                          background: s.trend >= 0 ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                        }}
                      >
                        {s.trend >= 0 ? '+' : ''}{s.trend}
                      </span>
                    )}
                    <p className="text-[11px] text-[#86efac] opacity-45">{s.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ═══ ROW 2: MIDDLE — horizontal scroll on mobile, grid on desktop ═══ */}
          <div className="relative">
            <style>{`
              @keyframes dashboard-card-active {
                0% { transform: scale(0.98); opacity: 0.92; }
                100% { transform: scale(1.02); opacity: 1; }
              }
              @keyframes dashboard-card-inactive {
                0% { transform: scale(1.02); opacity: 1; }
                100% { transform: scale(0.98); opacity: 0.92; }
              }
              @keyframes swipe-hint-pulse {
                0%, 100% { opacity: 0.85; transform: translateY(0); }
                50% { opacity: 1; transform: translateY(-2px); }
              }
              @keyframes bounce-x {
                0%, 100% { transform: translateX(0); }
                50% { transform: translateX(6px); }
              }
              .dashboard-scroll-card.active {
                animation: dashboard-card-active 0.35s ease-out forwards;
                box-shadow: 0 8px 32px rgba(0,0,0,0.25), 0 0 0 1px rgba(34,197,94,0.15);
              }
              .dashboard-scroll-card:not(.active) {
                animation: dashboard-card-inactive 0.35s ease-out forwards;
              }
              .swipe-hint-chevron {
                animation: bounce-x 1.8s ease-in-out infinite;
              }
              .swipe-hint-pill {
                animation: swipe-hint-pulse 2s ease-in-out infinite;
              }
            `}</style>
            <div
              ref={scrollRef}
              className="lg:grid grid-cols-1 lg:grid-cols-3 lg:items-start gap-3.5 lg:gap-4 min-w-0 flex lg:flex-none overflow-x-auto lg:overflow-visible gap-3.5 lg:gap-4 pb-2 -mx-0.5 lg:mx-0 snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              style={{ marginBottom: 16 }}
            >
              {/* Recent Form */}
              <div
                data-dashboard-card
                className={`dashboard-scroll-card flex-shrink-0 w-[85vw] max-w-[340px] lg:w-auto lg:max-w-none lg:self-start snap-center min-w-0 p-4 sm:p-5 lg:p-6 lg:!scale-100 lg:!opacity-100 lg:!shadow-none transition-shadow duration-300 ${activeScrollIndex === 0 ? 'active' : ''}`}
                style={glass()}
              >
              <p style={sectionLabel}>Recent Form</p>
              <p className="text-base sm:text-lg" style={{ fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' }}>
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
              {ov && (ov.recentForm.wins + ov.recentForm.draws + ov.recentForm.losses) > 0 && (
                <div
                  style={{
                    marginTop: 20,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: ov.currentStreak?.count
                      ? (ov.currentStreak.type === 'win'
                          ? 'rgba(34,197,94,0.12)'
                          : 'rgba(239,68,68,0.12)')
                      : 'rgba(255,255,255,0.04)',
                    border: ov.currentStreak?.count
                      ? `1px solid ${ov.currentStreak.type === 'win' ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`
                      : '1px solid rgba(255,255,255,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontFamily: 'system-ui',
                  }}
                >
                  <span style={{ fontSize: 11, color: '#86efac', opacity: 0.8 }}>Current streak</span>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 800,
                      color: ov.currentStreak?.count
                        ? (ov.currentStreak.type === 'win' ? '#22c55e' : '#ef4444')
                        : 'rgba(240,253,244,0.4)',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {ov.currentStreak?.count
                      ? `${ov.currentStreak.count} ${ov.currentStreak.type === 'win' ? 'W' : 'L'}`
                      : '—'}
                  </span>
                </div>
              )}
            </div>

            {/* Top Openings */}
              <div
                data-dashboard-card
                className={`dashboard-scroll-card flex-shrink-0 w-[85vw] max-w-[340px] lg:w-auto lg:max-w-none snap-center min-w-0 p-4 sm:p-5 lg:p-6 lg:!scale-100 lg:!opacity-100 lg:!shadow-none transition-shadow duration-300 ${activeScrollIndex === 1 ? 'active' : ''}`}
                style={glass()}
              >
              <p style={sectionLabel}>Top Openings</p>
              <p className="text-base sm:text-lg" style={{ fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' }}>
                By Win Rate
              </p>
              <div className="flex flex-col gap-2 sm:gap-3" style={{ minWidth: 0 }}>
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
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span style={{ fontSize: 10, opacity: 0.35, color: '#86efac', width: 12, flexShrink: 0 }}>{i + 1}</span>
                          <span className="text-xs sm:text-sm truncate" style={{ fontWeight: 600, color: '#f0fdf4' }}>{o.opening_name}</span>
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
              <div
                data-dashboard-card
                className={`dashboard-scroll-card flex-shrink-0 w-[85vw] max-w-[340px] lg:w-auto lg:max-w-none snap-center flex flex-col gap-3.5 lg:gap-4 min-w-0 p-0 lg:!scale-100 lg:!opacity-100 lg:!shadow-none transition-shadow duration-300 ${activeScrollIndex === 2 ? 'active' : ''}`}
              >
              <div className="min-w-0 p-4 sm:p-5 flex-1" style={glass()}>
                <p style={{ ...sectionLabel, marginBottom: 16 }}>Ratings by Time Class</p>
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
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
                        <div className="text-lg sm:text-xl md:text-2xl" style={{ fontWeight: 900, letterSpacing: '-0.02em', color: '#f0fdf4' }}>
                          <Counter target={val ?? 0} duration={900} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div
                className="min-w-0 p-4 sm:p-5"
                style={{
                  ...glass(),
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

            {/* Swipe hint — mobile only, hides after first swipe */}
            <div className="lg:hidden flex justify-center mt-1 min-h-[32px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#86efac] bg-[rgba(34,197,94,0.08)] border border-[rgba(34,197,94,0.2)] transition-opacity duration-500 ${showSwipeHint ? 'opacity-100 swipe-hint-pill' : 'opacity-0 pointer-events-none'}`}
              >
                Swipe for more
                <ChevronRight size={14} className="swipe-hint-chevron shrink-0" />
              </span>
            </div>
          </div>

          {/* ═══ ROW 3: CHART ═══ */}
          {tr && tr.weekly.length > 1 && (
            <div className="min-w-0 p-4 sm:p-5 md:p-6" style={glass()}>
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
              className="min-w-0 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              style={{
                marginTop: 14,
                ...glass(),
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
