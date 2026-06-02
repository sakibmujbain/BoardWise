'use client';

import { useEffect, useState } from 'react';
import { TiltDial } from '@/components/dashboard/tilt-dial';
import { TiltCascade } from '@/components/dashboard/tilt-cascade';
import { HourGrid } from '@/components/dashboard/hour-grid';
import { DayRadial } from '@/components/dashboard/day-radial';
import { SessionRow, type SessionRowData } from '@/components/dashboard/session-row';
import { WeaknessDrill, type BlunderPosition } from '@/components/opponent/weakness-drill';

// ─── Types (match API) ───────────────────────────────────────────────────────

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
interface SessionApi {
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
  sessions: SessionApi[];
  consecutiveLossStats: ConsecLossStat[];
  sessionPositionStats: SessionPositionStat[];
  hourlyStats: HourlyStat[];
  dayStats: DayStat[];
  recommendations: Recommendation[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const TIME_CLASSES = [
  { value: '', label: 'All' },
  { value: 'bullet', label: '🔫 Bullet' },
  { value: 'blitz', label: '⚡ Blitz' },
  { value: 'rapid', label: '🕐 Rapid' },
];

// ── Browser-side cache ────────────────────────────────────────────────────────
const CACHE_TTL = 2 * 60 * 1000;
const tiltCache = new Map<string, { data: TiltData; fetchedAt: number }>();
const drillCache = new Map<string, { positions: BlunderPosition[]; fetchedAt: number }>();

function glass(extra: React.CSSProperties = {}) {
  return {
    background: 'rgba(6,10,8,0.6)',
    border: '1px solid rgba(34,197,94,0.14)',
    borderRadius: 20,
    backdropFilter: 'blur(24px)',
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.04), 0 4px 24px rgba(0,0,0,0.35)',
    ...extra,
  };
}

const labelStyle: React.CSSProperties = {
  fontSize: 9,
  color: '#86efac',
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
  opacity: 0.5,
  fontFamily: 'system-ui',
  fontWeight: 700,
  marginBottom: 4,
  display: 'block',
};

function computeTiltScore(consecutiveLossStats: ConsecLossStat[]): number {
  const tilted = consecutiveLossStats.filter(
    (s) => s.afterNLosses >= 1 && s.games >= 2,
  );
  if (tilted.length === 0) return 50;
  const avg =
    tilted.reduce((a, s) => a + s.winRate, 0) / tilted.length;
  return Math.round(Math.min(100, Math.max(0, 100 - avg)));
}

function mapConsecCascade(stats: ConsecLossStat[]): { label: string; games: number; winRate: number }[] {
  const labels: Record<number, string> = {
    0: 'No prior L',
    1: 'After 1L',
    2: 'After 2L',
    3: 'After 3L',
    4: 'After 4L+',
  };
  return stats.map((s) => ({
    label: labels[s.afterNLosses] ?? s.label,
    games: s.games,
    winRate: s.winRate,
  }));
}

function mapSessionsToRows(sessions: SessionApi[]): SessionRowData[] {
  return sessions.map((s) => ({
    date: new Date(s.startedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    }),
    games: s.gamesCount,
    wins: s.wins,
    draws: s.draws,
    losses: s.losses,
    winRate: s.winRate,
    ratingChange: s.ratingChange,
    duration: s.durationMin,
  }));
}

function recommendationAccent(severity: Recommendation['severity']): string {
  return severity === 'danger' ? '#ef4444' : severity === 'warning' ? '#eab308' : '#22c55e';
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function TiltCoachPage() {
  const [data, setData] = useState<TiltData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeClass, setTimeClass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [blunderPositions, setBlunderPositions] = useState<BlunderPosition[]>([]);

  useEffect(() => {
    const key = timeClass || 'all';
    const cached = tiltCache.get(key);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
      setData(cached.data); setLoading(false); return;
    }
    setLoading(true);
    const url = timeClass ? `/api/tilt?timeClass=${timeClass}` : '/api/tilt';
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        setData(d); setLoading(false);
        tiltCache.set(key, { data: d, fetchedAt: Date.now() });
      })
      .catch(() => { setError('Failed to load tilt data.'); setLoading(false); });
  }, [timeClass]);

  useEffect(() => {
    const key = timeClass || 'all';
    const cached = drillCache.get(key);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
      setBlunderPositions(cached.positions); return;
    }
    const url = timeClass ? `/api/tilt/blunder-drill?timeClass=${timeClass}` : '/api/tilt/blunder-drill';
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        const positions = d.positions ?? [];
        setBlunderPositions(positions);
        drillCache.set(key, { positions, fetchedAt: Date.now() });
      })
      .catch(() => setBlunderPositions([]));
  }, [timeClass]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center text-destructive">
        {error ?? 'No data'}
      </div>
    );
  }

  if (data.totalGames === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-4xl mb-4">🎯</p>
        <h1 className="text-xl font-bold text-foreground">No games yet</h1>
        <p className="text-muted-foreground mt-2">
          Sync your Chess.com games to get tilt analysis.
        </p>
      </div>
    );
  }

  const tiltScore = computeTiltScore(data.consecutiveLossStats);
  const consecCascade = mapConsecCascade(data.consecutiveLossStats);
  const sessionPosCascade = data.sessionPositionStats.map((s) => ({
    label: s.label.replace('Game ', 'G'),
    games: s.games,
    winRate: s.winRate,
  }));
  const sessionRows = mapSessionsToRows(data.sessions);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#060a08',
        color: '#f0fdf4',
        backgroundImage: `linear-gradient(rgba(34,197,94,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(34,197,94,0.025) 1px, transparent 1px)`,
        backgroundSize: '48px 48px',
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'fixed',
          top: '-5%',
          left: '20%',
          width: 500,
          height: 500,
          borderRadius: '50%',
          pointerEvents: 'none',
          background:
            'radial-gradient(circle, rgba(34,197,94,0.055) 0%, transparent 65%)',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          right: '10%',
          width: 350,
          height: 350,
          borderRadius: '50%',
          pointerEvents: 'none',
          background:
            'radial-gradient(circle, rgba(34,197,94,0.035) 0%, transparent 65%)',
          zIndex: 0,
        }}
      />

      <div
        className="min-w-0 px-4 py-5 sm:px-6 md:px-8 md:py-8"
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          maxWidth: 1100,
          margin: '0 auto',
        }}
      >
        {/* ── HEADER ── */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1
              className="text-xl sm:text-2xl md:text-[30px]"
              style={{
                margin: 0,
                fontWeight: 900,
                letterSpacing: '-0.03em',
                fontFamily: 'Georgia, serif',
                background: 'linear-gradient(135deg, #f0fdf4 30%, #86efac)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Tilt & Time Coach
            </h1>
            <p
              className="text-xs sm:text-sm mt-1"
              style={{
                margin: '4px 0 0',
                color: '#86efac',
                opacity: 0.5,
                fontFamily: 'system-ui',
              }}
            >
              Understand when you lose your mind — and your rating
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {TIME_CLASSES.map((t) => (
              <button
                key={t.value}
                onClick={() => setTimeClass(t.value)}
                className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm"
                style={{
                  borderRadius: 99,
                  fontWeight: timeClass === t.value ? 700 : 500,
                  cursor: 'pointer',
                  fontFamily: 'system-ui',
                  border: `1px solid ${timeClass === t.value ? 'rgba(34,197,94,0.5)' : 'rgba(34,197,94,0.15)'}`,
                  background:
                    timeClass === t.value
                      ? 'rgba(34,197,94,0.15)'
                      : 'rgba(255,255,255,0.03)',
                  color: timeClass === t.value ? '#22c55e' : '#86efac',
                  boxShadow:
                    timeClass === t.value
                      ? '0 0 12px rgba(34,197,94,0.2)'
                      : 'none',
                  transition: 'all 0.15s',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── ROW 1: TILT DIAL + RECOMMENDATIONS ── */}
        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-3 sm:gap-4 min-w-0">
          <div
            className="p-4 sm:p-5 md:p-6 flex flex-col items-center relative overflow-hidden min-w-0"
            style={{
              ...glass({
                background: 'rgba(10,4,4,0.75)',
                border: '1px solid rgba(239,68,68,0.18)',
              }),
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: -30,
                right: -30,
                width: 140,
                height: 140,
                borderRadius: '50%',
                background:
                  'radial-gradient(circle, rgba(239,68,68,0.12) 0%, transparent 70%)',
              }}
            />
            <span
              style={{
                ...labelStyle,
                color: '#ef4444',
                opacity: 0.7,
              }}
            >
              Overall Tilt Risk
            </span>
            <div className="scale-75 sm:scale-90 md:scale-100 origin-center">
              <TiltDial score={tiltScore} />
            </div>
            <div className="flex gap-4 sm:gap-6 md:gap-5 mt-1">
              {[
                [data.totalGames.toString(), 'Games'],
                [data.totalSessions.toString(), 'Sessions'],
                [data.avgSessionLength.toString(), 'Avg/Session'],
              ].map(([v, l]) => (
                <div key={String(l)} className="text-center">
                  <div className="text-base sm:text-lg font-black text-foreground" style={{ fontFamily: 'Georgia, serif' }}>
                    {v}
                  </div>
                  <div className="text-[9px] text-[#86efac] opacity-45" style={{ fontFamily: 'system-ui' }}>
                    {l}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="p-4 sm:p-5 min-w-0 flex flex-col gap-0"
            style={glass()}
          >
            <span style={labelStyle}>Smart Stop Rules</span>
            <p
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: '0 0 16px',
                fontFamily: 'Georgia, serif',
                color: '#f0fdf4',
              }}
            >
              Personalised for your patterns
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.recommendations.map((r, i) => {
                const accent = recommendationAccent(r.severity);
                return (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      gap: 12,
                      alignItems: 'flex-start',
                      padding: '12px 14px',
                      borderRadius: 13,
                      background: 'rgba(6,10,8,0.7)',
                      border: `1px solid ${accent}22`,
                    }}
                  >
                    <span style={{ fontSize: 18, flexShrink: 0 }}>{r.icon}</span>
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: accent,
                          marginBottom: 2,
                          fontFamily: 'system-ui',
                        }}
                      >
                        {r.title}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: '#86efac',
                          opacity: 0.65,
                          lineHeight: 1.5,
                          fontFamily: 'system-ui',
                        }}
                      >
                        {r.body}
                      </div>
                    </div>
                    <div
                      style={{
                        marginLeft: 'auto',
                        flexShrink: 0,
                        fontSize: 9,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 99,
                        color: accent,
                        background: `${accent}18`,
                        border: `1px solid ${accent}30`,
                        fontFamily: 'system-ui',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        alignSelf: 'flex-start',
                      }}
                    >
                      {r.severity}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── ROW 2: TILT CASCADE + SESSION FATIGUE ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 min-w-0">
          <div className="p-4 sm:p-5 min-w-0" style={glass()}>
            <span style={labelStyle}>Tilt Cascade</span>
            <p
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: '0 0 6px',
                fontFamily: 'Georgia, serif',
                color: '#f0fdf4',
              }}
            >
              After consecutive losses
            </p>
            <p
              style={{
                fontSize: 11,
                color: '#86efac',
                opacity: 0.45,
                margin: '0 0 18px',
                fontFamily: 'system-ui',
              }}
            >
              How your win rate collapses as losses pile up
            </p>
            <TiltCascade data={consecCascade} />
          </div>

          <div className="p-4 sm:p-5 min-w-0" style={glass()}>
            <span style={labelStyle}>Session Fatigue</span>
            <p
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: '0 0 6px',
                fontFamily: 'Georgia, serif',
                color: '#f0fdf4',
              }}
            >
              Win rate by game number
            </p>
            <p
              style={{
                fontSize: 11,
                color: '#86efac',
                opacity: 0.45,
                margin: '0 0 18px',
                fontFamily: 'system-ui',
              }}
            >
              Your sharpness drains as the session progresses
            </p>
            <TiltCascade data={sessionPosCascade} />
          </div>
        </div>

        {/* ── ROW 3: HOUR GRID + DAY RADIAL ── */}
        <div className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr] gap-3 sm:gap-4 min-w-0">
          <div className="p-4 sm:p-5 min-w-0 overflow-hidden" style={glass()}>
            <span style={labelStyle}>Best Hours to Play</span>
            <p
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: '0 0 6px',
                fontFamily: 'Georgia, serif',
                color: '#f0fdf4',
              }}
            >
              24-hour performance heatmap
            </p>
            <p
              style={{
                fontSize: 11,
                color: '#86efac',
                opacity: 0.45,
                margin: '0 0 16px',
                fontFamily: 'system-ui',
              }}
            >
              Color = win rate · Brightness = volume played
            </p>
            <HourGrid stats={data.hourlyStats} />
          </div>

          <div className="p-4 sm:p-5 min-w-0" style={glass()}>
            <span style={labelStyle}>Best Days to Play</span>
            <p
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: '0 0 6px',
                fontFamily: 'Georgia, serif',
                color: '#f0fdf4',
              }}
            >
              Win rate by day of week
            </p>
            <p
              style={{
                fontSize: 11,
                color: '#86efac',
                opacity: 0.45,
                margin: '0 0 16px',
                fontFamily: 'system-ui',
              }}
            >
              Hover to inspect each day
            </p>
            <DayRadial stats={data.dayStats} />
          </div>
        </div>

        {/* ── ROW 4: SESSION LOG ── */}
        <div className="p-4 sm:p-5 min-w-0 overflow-hidden" style={glass()}>
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 mb-4">
            <div>
              <span style={labelStyle}>Session Log</span>
              <p className="text-base sm:text-lg font-bold m-0 text-foreground" style={{ fontFamily: 'Georgia, serif' }}>
                Recent sessions
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-[10px] text-[#86efac] opacity-50 items-center" style={{ fontFamily: 'system-ui' }}>
              {[
                ['#22c55e', 'Good (55%+)'],
                ['#eab308', 'Average'],
                ['#ef4444', 'Bad (<40%)'],
              ].map(([c, l]) => (
                <div key={String(l)} className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-sm shrink-0" style={{ background: c as string }} />
                  {l}
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto -mx-1 min-w-0">
            <div className="min-w-[320px]">
              <div
                className="grid gap-1.5 sm:gap-2 py-1 sm:py-2 border-b border-[rgba(34,197,94,0.1)]"
                style={{
                  gridTemplateColumns: '52px 1fr 72px 44px 56px 56px',
                }}
              >
                {['Date', 'Games', 'Win%', '%', 'Δ', 'Time'].map((h) => (
                  <span
                    key={h}
                    className="text-[8px] sm:text-[9px] uppercase tracking-wider font-bold text-[#86efac] opacity-35 shrink-0"
                    style={{ fontFamily: 'system-ui' }}
                  >
                    {h}
                  </span>
                ))}
              </div>
              {sessionRows.length === 0 ? (
                <p className="py-4 px-2 text-xs text-[#86efac] opacity-50" style={{ fontFamily: 'system-ui' }}>
                  No sessions found.
                </p>
              ) : (
                sessionRows.map((s, i) => (
                  <SessionRow key={i} s={s} compact />
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── WEAKNESS DRILL (your blunders) ── */}
        <div className="p-4 sm:p-5 min-w-0" style={glass()}>
          <span style={labelStyle}>Weakness Drill</span>
          <p
            style={{
              fontSize: 17,
              fontWeight: 800,
              margin: '0 0 6px',
              fontFamily: 'Georgia, serif',
              color: '#f0fdf4',
            }}
          >
            Fix your own blunders
          </p>
          <p
            style={{
              fontSize: 11,
              color: '#86efac',
              opacity: 0.45,
              margin: '0 0 16px',
              fontFamily: 'system-ui',
            }}
          >
            Positions from your analyzed games — play the best move on the board to prove you found it.
          </p>
          <WeaknessDrill positions={blunderPositions} sourceLabel="Your games" />
        </div>
      </div>
    </div>
  );
}
