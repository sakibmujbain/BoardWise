'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { RefreshCw, Cpu, BookOpen, Brain, Swords, ChevronLeft, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import Link from 'next/link';
import { OpponentHeader } from '@/components/opponent/opponent-header';
import { OpponentOpenings } from '@/components/opponent/opponent-openings';
import { StockfishPanel, PsychPanel } from '@/components/opponent/opponent-insights';
import { BattlePlanPanel } from '@/components/opponent/battle-plan-panel';

type Tab = 'overview' | 'openings' | 'stockfish' | 'psychology' | 'battleplan';

interface OpponentData {
  username: string;
  title?: string | null;
  country?: string | null;
  lastOnline?: number | null;
  joined?: number | null;
  statSummary: any;
  stockfish: {
    status: string;
    patterns: any | null;
    gamesAnalyzed: number;
    lastAnalyzedAt: string | null;
  };
}

interface AnalyzeStatus {
  status: string;
  gamesAnalyzed: number;
  lastAnalyzedAt: string | null;
  error: string | null;
  dailyRemaining: number;
}

const TABS: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
  { id: 'overview',   label: 'Overview',   icon: <Swords size={14} /> },
  { id: 'openings',   label: 'Openings',   icon: <BookOpen size={14} /> },
  { id: 'stockfish',  label: 'Engine',     icon: <Cpu size={14} /> },
  { id: 'psychology', label: 'Psychology', icon: <Brain size={14} /> },
  { id: 'battleplan', label: 'Battle Plan', icon: '⚔️' },
];

export default function OpponentPage() {
  const params = useParams();
  const username = (params?.username as string ?? '').toLowerCase();

  const [data, setData] = useState<OpponentData | null>(null);
  const [analyzeStatus, setAnalyzeStatus] = useState<AnalyzeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [queueing, setQueueing] = useState(false);
  const [queueMsg, setQueueMsg] = useState('');
  const [battlePlan, setBattlePlan] = useState<Record<string, unknown> | null>(null);
  const [blunderPositions, setBlunderPositions] = useState<Array<{
    fen: string; playedMoveUci: string; bestMoveUci: string; swingCp: number; moveNumber: number;
  }>>([]);

  const load = useCallback(async () => {
    try {
      const [profileRes, statusRes] = await Promise.all([
        fetch(`/api/opponent/${encodeURIComponent(username)}`),
        fetch(`/api/opponent/${encodeURIComponent(username)}/analyze`),
      ]);
      if (!profileRes.ok) {
        const err = await profileRes.json();
        throw new Error(err.error ?? 'Failed to load opponent');
      }
      const profile = await profileRes.json();
      const status = statusRes.ok ? await statusRes.json() : null;
      setData(profile);
      if (status) setAnalyzeStatus(status);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => { load(); }, [load]);

  // Poll while Stockfish is running
  useEffect(() => {
    if (analyzeStatus?.status !== 'running' && analyzeStatus?.status !== 'queued') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/opponent/${encodeURIComponent(username)}/analyze`);
        const s = await res.json();
        setAnalyzeStatus(s);
        if (s.status === 'completed') {
          // Reload the full profile to get the new patterns, and push the freshly
          // computed drill positions into state so the Weakness Drill updates
          // without a manual page refresh (they live in stockfish.patterns).
          const profileRes = await fetch(`/api/opponent/${encodeURIComponent(username)}`);
          if (profileRes.ok) {
            const profile = await profileRes.json();
            setData(profile);
            const drill = profile?.stockfish?.patterns?.blunderPositions;
            if (Array.isArray(drill)) setBlunderPositions(drill);
          }
          clearInterval(timer);
        } else if (s.status === 'failed') {
          clearInterval(timer);
        }
      } catch { /* ignore */ }
    }, 4000);
    return () => clearInterval(timer);
  }, [analyzeStatus?.status, username]);

  // When opening Battle Plan tab, fetch existing plan from API cache if we don't have it in state
  useEffect(() => {
    if (activeTab !== 'battleplan' || !username || battlePlan !== null) return;
    let cancelled = false;
    fetch(`/api/opponent/${encodeURIComponent(username)}/battle-plan`)
      .then((res) => res.json().then((d) => ({ ok: res.ok, data: d })))
      .then(({ ok, data }) => {
        if (!cancelled && ok) {
          if (data.battlePlan) setBattlePlan(data.battlePlan);
          if (data.blunderPositions?.length) setBlunderPositions(data.blunderPositions);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeTab, username, battlePlan]);

  async function triggerAnalysis() {
    setQueueing(true);
    setQueueMsg('');
    try {
      const res = await fetch(`/api/opponent/${encodeURIComponent(username)}/analyze`, { method: 'POST' });
      const d = await res.json();
      if (!res.ok) {
        setQueueMsg(d.error ?? 'Failed to queue analysis');
      } else {
        setQueueMsg('Stockfish analysis queued! This takes ~60 seconds.');
        setAnalyzeStatus((prev) => ({ ...prev!, status: 'queued', dailyRemaining: d.remaining }));
      }
    } catch {
      setQueueMsg('Failed to connect');
    } finally {
      setQueueing(false);
    }
  }

  const stockfishStatus = analyzeStatus?.status ?? data?.stockfish?.status ?? 'none';
  const stockfishDone = stockfishStatus === 'completed';
  const stockfishRunning = stockfishStatus === 'running' || stockfishStatus === 'queued';

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 320, gap: 16 }}>
        <div style={{
          width: 48, height: 48, borderRadius: '50%',
          border: '3px solid rgba(34,197,94,0.15)', borderTopColor: '#22c55e',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{ fontSize: 14, color: '#86efac', opacity: 0.6 }}>Loading opponent profile…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '64px 24px' }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>♜</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#f0fdf4', marginBottom: 8 }}>
          {error}
        </div>
        <Link href="/dashboard/opponent" style={{ color: '#22c55e', fontSize: 14 }}>
          ← Back to Opponent Analyzer
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const { statSummary } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Back link */}
      <Link
        href="/dashboard/opponent"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#86efac', opacity: 0.55, fontSize: 13, textDecoration: 'none' }}
        onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
        onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.55')}
      >
        <ChevronLeft size={14} />
        Opponent Analyzer
      </Link>

      {/* Profile header */}
      <OpponentHeader
        username={data.username}
        title={data.title}
        country={data.country}
        lastOnline={data.lastOnline}
        joined={data.joined}
        currentRating={statSummary.currentRating}
        winRate={statSummary.winRate}
        totalGames={statSummary.totalGames}
      />

      {/* Stockfish Analysis Status Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 18px', borderRadius: 12,
        background: stockfishDone
          ? 'rgba(34,197,94,0.07)'
          : stockfishRunning
            ? 'rgba(234,179,8,0.07)'
            : 'rgba(255,255,255,0.03)',
        border: `1px solid ${stockfishDone ? 'rgba(34,197,94,0.25)' : stockfishRunning ? 'rgba(234,179,8,0.25)' : 'rgba(34,197,94,0.12)'}`,
        flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {stockfishDone ? (
            <CheckCircle size={16} style={{ color: '#22c55e' }} />
          ) : stockfishRunning ? (
            <div style={{
              width: 16, height: 16, borderRadius: '50%',
              border: '2px solid rgba(234,179,8,0.3)', borderTopColor: '#fbbf24',
              animation: 'spin 0.8s linear infinite', flexShrink: 0,
            }} />
          ) : (
            <Cpu size={16} style={{ color: '#86efac', opacity: 0.5 }} />
          )}
          <span style={{ fontSize: 13, color: '#f0fdf4', fontWeight: 600 }}>
            Stockfish Analysis
          </span>
          <span style={{ fontSize: 12, color: '#86efac', opacity: 0.55 }}>
            {stockfishDone
              ? `${data.stockfish.gamesAnalyzed} games analyzed`
              : stockfishRunning
                ? 'Running… (~60s)'
                : 'Not yet run'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {queueMsg && (
            <span style={{ fontSize: 12, color: '#fbbf24' }}>{queueMsg}</span>
          )}
          {analyzeStatus?.status === 'failed' && (
            <span style={{ fontSize: 12, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={13} />
              {analyzeStatus.error ?? 'Analysis failed'}
            </span>
          )}
          {!stockfishRunning && (
            <button
              onClick={triggerAnalysis}
              disabled={queueing}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '7px 14px', borderRadius: 8,
                background: stockfishDone ? 'rgba(34,197,94,0.1)' : 'linear-gradient(135deg,#22c55e,#16a34a)',
                border: stockfishDone ? '1px solid rgba(34,197,94,0.25)' : 'none',
                color: stockfishDone ? '#86efac' : '#fff',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              {queueing ? (
                <><div style={{ width: 12, height: 12, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.8s linear infinite' }} /> Running...</>
              ) : (
                <><RefreshCw size={13} />{stockfishDone ? 'Re-analyze' : 'Run Stockfish Analysis'}</>
              )}
            </button>
          )}
          {analyzeStatus?.dailyRemaining != null && (
            <span style={{ fontSize: 11, color: '#86efac', opacity: 0.4 }}>
              {analyzeStatus.dailyRemaining} left today
            </span>
          )}
        </div>
      </div>

      {/* Tabs — horizontally scrollable on mobile */}
      <div style={{
        display: 'flex', gap: 4,
        borderBottom: '1px solid rgba(34,197,94,0.1)', paddingBottom: 2,
        overflowX: 'auto', WebkitOverflowScrolling: 'touch' as React.CSSProperties['WebkitOverflowScrolling'],
        scrollbarWidth: 'none' as React.CSSProperties['scrollbarWidth'],
      }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const isDisabled = tab.id === 'stockfish' && !stockfishDone;
          return (
            <button
              key={tab.id}
              onClick={() => !isDisabled && setActiveTab(tab.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
                padding: '8px 12px', borderRadius: '10px 10px 0 0',
                background: isActive ? 'rgba(34,197,94,0.1)' : 'transparent',
                border: isActive ? '1px solid rgba(34,197,94,0.25)' : '1px solid transparent',
                borderBottom: isActive ? '1px solid rgba(34,197,94,0.1)' : 'none',
                color: isActive ? '#22c55e' : '#86efac',
                fontSize: 12, fontWeight: isActive ? 700 : 400,
                opacity: isDisabled ? 0.35 : 1,
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s', fontFamily: 'inherit', whiteSpace: 'nowrap',
              }}
            >
              <span style={{ fontSize: 14 }}>{tab.icon}</span>
              {tab.label}
              {tab.id === 'stockfish' && !stockfishDone && (
                <span style={{ fontSize: 9, opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Run first
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 14 }}>
            {[
              { label: 'Win Rate',    value: `${statSummary.winRate}%`,         sub: `${statSummary.totalGames} games` },
              { label: 'Rating',      value: statSummary.currentRating ?? '—',  sub: `${statSummary.ratingDelta > 0 ? '+' : ''}${statSummary.ratingDelta} trend` },
              { label: 'Wins',        value: statSummary.totalWins,              sub: 'total wins' },
              { label: 'Time Losses', value: `${statSummary.timeoutLossRate}%`, sub: 'losses on time' },
            ].map((s) => (
              <div key={s.label} style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(34,197,94,0.15)',
                borderRadius: 14, padding: '18px 20px',
              }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>
                  {s.label}
                </div>
                <div style={{ fontSize: 28, fontWeight: 900, color: '#f0fdf4', fontFamily: 'Georgia,serif', lineHeight: 1 }}>
                  {s.value}
                </div>
                <div style={{ fontSize: 11, color: '#86efac', opacity: 0.45, marginTop: 6 }}>{s.sub}</div>
              </div>
            ))}

            {/* Weak openings preview */}
            {statSummary.weakOpenings?.length > 0 && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  background: 'rgba(239,68,68,0.05)',
                  border: '1px solid rgba(239,68,68,0.18)',
                  borderRadius: 14, padding: '16px 20px',
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>
                  Top Exploitable Weaknesses
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {statSummary.weakOpenings.slice(0, 4).map((o: any) => (
                    <span key={o.name} style={{
                      padding: '5px 12px', borderRadius: 99, fontSize: 12, fontWeight: 600,
                      background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.22)',
                      color: '#fca5a5',
                    }}>
                      {o.name} ({o.winRate}%)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'openings' && (
          <OpponentOpenings
            weakOpenings={statSummary.weakOpenings ?? []}
            strongOpenings={statSummary.strongOpenings ?? []}
            allOpenings={statSummary.openings ?? []}
          />
        )}

        {activeTab === 'stockfish' && stockfishDone && data.stockfish.patterns && (
          <StockfishPanel patterns={data.stockfish.patterns} />
        )}

        {activeTab === 'psychology' && (
          <PsychPanel
            tiltData={statSummary.tiltData ?? []}
            sessionFatigue={statSummary.sessionFatigue ?? []}
            timeoutLossRate={statSummary.timeoutLossRate ?? 0}
            timeControlBreakdown={statSummary.timeControlBreakdown ?? []}
          />
        )}

        {activeTab === 'battleplan' && (
          <BattlePlanPanel
            username={data.username}
            stockfishReady={stockfishDone}
            initialPlan={battlePlan}
            initialBlunderPositions={blunderPositions}
            onPlanGenerated={(plan, drillPositions) => {
              setBattlePlan(plan);
              if (drillPositions?.length) setBlunderPositions(drillPositions);
            }}
          />
        )}
      </div>
    </div>
  );
}
