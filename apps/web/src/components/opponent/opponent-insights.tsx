'use client';

import { Cpu, TrendingDown, Brain, Clock } from 'lucide-react';

interface BlunderBucket { range: string; blunderCount: number; gamesAffected: number; }
interface PhaseAccuracy { opening: number; middlegame: number; endgame: number; }

interface StockfishPanelProps {
  patterns: {
    avgAccuracy: number;
    phaseAccuracy: PhaseAccuracy;
    blunderDistribution: BlunderBucket[];
    criticalMoveRange: string;
    topWeaknesses: Array<{ description: string; frequency: number }>;
    gamesAnalyzed: number;
  };
}

function AccuracyBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontSize: 12, color: '#86efac', opacity: 0.7 }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color }}>{value}%</span>
      </div>
      <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${value}%`, borderRadius: 99, background: color, boxShadow: `0 0 8px ${color}55`, transition: 'width 0.6s ease' }} />
      </div>
    </div>
  );
}

export function StockfishPanel({ patterns }: StockfishPanelProps) {
  const maxBlunder = Math.max(...(patterns.blunderDistribution ?? []).map((b) => b.blunderCount), 1);
  const phaseColor = (v: number) => (v >= 70 ? '#22c55e' : v >= 55 ? '#eab308' : '#ef4444');
  const cardStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 16, padding: '20px 22px' };
  const labelStyle: React.CSSProperties = { fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 7, color: '#86efac' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={cardStyle}>
          <div style={labelStyle}><Cpu size={13} /> Phase Accuracy</div>
          <AccuracyBar label="Opening" value={patterns.phaseAccuracy.opening} color={phaseColor(patterns.phaseAccuracy.opening)} />
          <AccuracyBar label="Middlegame" value={patterns.phaseAccuracy.middlegame} color={phaseColor(patterns.phaseAccuracy.middlegame)} />
          <AccuracyBar label="Endgame" value={patterns.phaseAccuracy.endgame} color={phaseColor(patterns.phaseAccuracy.endgame)} />
          <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 10, background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.12)' }}>
            <div style={{ fontSize: 11, color: '#86efac', opacity: 0.5, marginBottom: 3 }}>Overall Accuracy</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#f0fdf4', fontFamily: 'Georgia,serif' }}>{patterns.avgAccuracy}%</div>
            <div style={{ fontSize: 11, color: '#86efac', opacity: 0.4 }}>Based on {patterns.gamesAnalyzed} game{patterns.gamesAnalyzed !== 1 ? 's' : ''}</div>
          </div>
        </div>
        <div style={cardStyle}>
          <div style={labelStyle}><TrendingDown size={13} /> Blunder Distribution by Move</div>
          {(patterns.blunderDistribution ?? []).map((b) => (
            <div key={b.range} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: '#86efac', opacity: 0.7 }}>Moves {b.range}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: b.blunderCount > 0 ? '#ef4444' : '#86efac' }}>{b.blunderCount} blunder{b.blunderCount !== 1 ? 's' : ''}</span>
              </div>
              <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(b.blunderCount / maxBlunder) * 100}%`, borderRadius: 99, background: b.blunderCount > 0 ? '#ef4444' : 'transparent', boxShadow: b.blunderCount > 0 ? '0 0 6px rgba(239,68,68,0.4)' : 'none', transition: 'width 0.6s ease' }} />
              </div>
            </div>
          ))}
          <div style={{ marginTop: 12, fontSize: 12, color: '#86efac', opacity: 0.6, padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)' }}>
            ⚡ Blunder peak: <strong style={{ color: '#ef4444' }}>{patterns.criticalMoveRange}</strong>
          </div>
        </div>
      </div>
      {patterns.topWeaknesses?.length > 0 && (
        <div style={cardStyle}>
          <div style={labelStyle}><TrendingDown size={13} /> Recurring Tactical Blind Spots</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {patterns.topWeaknesses.map((w, i) => (
              <div key={i} style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fca5a5', marginBottom: 4 }}>{w.description}</div>
                <div style={{ fontSize: 11, color: '#86efac', opacity: 0.5 }}>Found in {w.frequency} game{w.frequency !== 1 ? 's' : ''}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface TiltEntry { consecutiveLosses: number; winRate: number | null; sampleSize: number }
interface FatigueEntry { gameInSession: number; winRate: number | null; sampleSize: number }

interface PsychPanelProps {
  tiltData: TiltEntry[];
  sessionFatigue: FatigueEntry[];
  timeoutLossRate: number;
  timeControlBreakdown: Array<{ timeControl: string; wins: number; losses: number; draws: number; total: number; winRate: number }>;
}

export function PsychPanel({ tiltData, sessionFatigue, timeoutLossRate, timeControlBreakdown }: PsychPanelProps) {
  const cardStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 16, padding: '20px 22px' };
  const labelStyle: React.CSSProperties = { fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 7, color: '#86efac' };
  const baseline = tiltData.find((t) => t.consecutiveLosses === 0)?.winRate ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={cardStyle}>
          <div style={labelStyle}><Brain size={13} /> Tilt Profile</div>
          {tiltData.map((t) => {
            const wr = t.winRate ?? 0;
            const delta = baseline != null ? wr - baseline : 0;
            const barColor = t.consecutiveLosses === 0 ? '#22c55e' : delta < -10 ? '#ef4444' : delta < 0 ? '#eab308' : '#22c55e';
            return t.sampleSize >= 3 ? (
              <div key={t.consecutiveLosses} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontSize: 12, color: '#86efac', opacity: 0.7 }}>{t.consecutiveLosses === 0 ? 'Baseline' : `After ${t.consecutiveLosses}+ loss${t.consecutiveLosses > 1 ? 'es' : ''}`}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {t.consecutiveLosses > 0 && baseline != null && <span style={{ fontSize: 11, color: delta < 0 ? '#ef4444' : '#22c55e', fontWeight: 600 }}>{delta > 0 ? '+' : ''}{Math.round(delta)}%</span>}
                    <span style={{ fontSize: 13, fontWeight: 700, color: barColor }}>{wr}%</span>
                  </div>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${wr}%`, borderRadius: 99, background: barColor, transition: 'width 0.6s ease', boxShadow: `0 0 6px ${barColor}55` }} />
                </div>
                <div style={{ fontSize: 10, color: '#86efac', opacity: 0.35, marginTop: 2 }}>n={t.sampleSize}</div>
              </div>
            ) : null;
          })}
          {timeoutLossRate > 20 && (
            <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', fontSize: 12, color: '#fca5a5' }}>
              ⏱ {timeoutLossRate}% of losses are on time — time pressure vulnerability
            </div>
          )}
        </div>
        <div style={cardStyle}>
          <div style={labelStyle}><Clock size={13} /> Session Fatigue</div>
          {sessionFatigue.filter((s) => s.sampleSize >= 3).map((s) => {
            const wr = s.winRate ?? 0;
            const color = wr >= 55 ? '#22c55e' : wr >= 45 ? '#eab308' : '#ef4444';
            return (
              <div key={s.gameInSession} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontSize: 12, color: '#86efac', opacity: 0.7 }}>Game {s.gameInSession}{s.gameInSession >= 6 ? '+' : ''} in session</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color }}>{wr}%</span>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${wr}%`, borderRadius: 99, background: color, transition: 'width 0.6s ease' }} />
                </div>
              </div>
            );
          })}
          {timeControlBreakdown.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>By Time Control</div>
              {timeControlBreakdown.map((tc) => (
                <div key={tc.timeControl} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color: '#86efac', opacity: 0.7, textTransform: 'capitalize' }}>{tc.timeControl}</span>
                  <span style={{ fontSize: 12, color: tc.winRate >= 55 ? '#22c55e' : tc.winRate >= 45 ? '#eab308' : '#ef4444', fontWeight: 600 }}>{tc.winRate}% ({tc.total}g)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
