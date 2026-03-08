'use client';

import { useEffect, useState } from 'react';
import { TiltDial } from '@/components/dashboard/tilt-dial';
import { TiltCascade } from '@/components/dashboard/tilt-cascade';
import { HourGrid } from '@/components/dashboard/hour-grid';
import { DayRadial } from '@/components/dashboard/day-radial';
import { SessionRow, type SessionRowData } from '@/components/dashboard/session-row';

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

  useEffect(() => {
    setLoading(true);
    const url = timeClass ? `/api/tilt?timeClass=${timeClass}` : '/api/tilt';
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to load tilt data.');
        setLoading(false);
      });
  }, [timeClass]);

  if (loading) {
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
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          maxWidth: 1100,
          margin: '0 auto',
          padding: '32px 36px',
        }}
      >
        {/* ── HEADER ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: 30,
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
              style={{
                margin: '4px 0 0',
                fontSize: 13,
                color: '#86efac',
                opacity: 0.5,
                fontFamily: 'system-ui',
              }}
            >
              Understand when you lose your mind — and your rating
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {TIME_CLASSES.map((t) => (
              <button
                key={t.value}
                onClick={() => setTimeClass(t.value)}
                style={{
                  padding: '7px 16px',
                  borderRadius: 99,
                  fontSize: 12,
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
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '320px 1fr',
            gap: 16,
          }}
        >
          <div
            style={{
              ...glass({
                background: 'rgba(10,4,4,0.75)',
                border: '1px solid rgba(239,68,68,0.18)',
              }),
              padding: '24px 28px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              position: 'relative',
              overflow: 'hidden',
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
            <TiltDial score={tiltScore} />
            <div style={{ display: 'flex', gap: 20, marginTop: 8 }}>
              {[
                [data.totalGames.toString(), 'Games'],
                [data.totalSessions.toString(), 'Sessions'],
                [data.avgSessionLength.toString(), 'Avg/Session'],
              ].map(([v, l]) => (
                <div key={String(l)} style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 900,
                      color: '#f0fdf4',
                      fontFamily: 'Georgia, serif',
                    }}
                  >
                    {v}
                  </div>
                  <div
                    style={{
                      fontSize: 9,
                      color: '#86efac',
                      opacity: 0.45,
                      fontFamily: 'system-ui',
                    }}
                  >
                    {l}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              ...glass(),
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
            }}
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
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 16,
          }}
        >
          <div style={{ ...glass(), padding: '22px 24px' }}>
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

          <div style={{ ...glass(), padding: '22px 24px' }}>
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
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.3fr 1fr',
            gap: 16,
          }}
        >
          <div style={{ ...glass(), padding: '22px 24px' }}>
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

          <div style={{ ...glass(), padding: '22px 24px' }}>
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
        <div style={{ ...glass(), padding: '22px 24px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: 20,
            }}
          >
            <div>
              <span style={labelStyle}>Session Log</span>
              <p
                style={{
                  fontSize: 17,
                  fontWeight: 800,
                  margin: 0,
                  fontFamily: 'Georgia, serif',
                  color: '#f0fdf4',
                }}
              >
                Recent sessions
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                gap: 14,
                fontSize: 10,
                color: '#86efac',
                opacity: 0.5,
                fontFamily: 'system-ui',
                alignItems: 'center',
              }}
            >
              {[
                ['#22c55e', 'Good (55%+)'],
                ['#eab308', 'Average'],
                ['#ef4444', 'Bad (<40%)'],
              ].map(([c, l]) => (
                <div
                  key={String(l)}
                  style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: c as string,
                    }}
                  />
                  {l}
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '60px 1fr 90px 60px 70px 70px',
              gap: 8,
              padding: '0 16px 8px',
              borderBottom: '1px solid rgba(34,197,94,0.1)',
            }}
          >
            {['Date', 'Games', 'Win Rate', '%', 'Rating Δ', 'Duration'].map(
              (h) => (
                <span
                  key={h}
                  style={{
                    fontSize: 9,
                    color: '#86efac',
                    opacity: 0.35,
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                    fontFamily: 'system-ui',
                    fontWeight: 700,
                  }}
                >
                  {h}
                </span>
              ),
            )}
          </div>

          {sessionRows.length === 0 ? (
            <p
              style={{
                padding: '16px',
                fontSize: 12,
                color: '#86efac',
                opacity: 0.5,
                fontFamily: 'system-ui',
              }}
            >
              No sessions found.
            </p>
          ) : (
            sessionRows.map((s, i) => <SessionRow key={i} s={s} />)
          )}
        </div>
      </div>
    </div>
  );
}
