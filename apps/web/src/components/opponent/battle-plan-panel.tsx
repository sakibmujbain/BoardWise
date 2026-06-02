'use client';

import { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, AlertTriangle, Target, Shield, Zap, Compass, Brain, BookOpen, MessageSquare, ChevronRight, CheckSquare, Key } from 'lucide-react';
import dynamic from 'next/dynamic';
import { GeminiKeyPrompt } from '@/components/gemini-key-prompt';
import { geminiRequestHeaders } from '@/lib/gemini-user-key';

// Lazy load the heavy components
const OpeningLab = dynamic(() => import('./opening-lab').then((m) => ({ default: m.OpeningLab })), { ssr: false });
const WeaknessDrill = dynamic(() => import('./weakness-drill').then((m) => ({ default: m.WeaknessDrill })), { ssr: false });
const PrepChat = dynamic(() => import('./prep-chat').then((m) => ({ default: m.PrepChat })), { ssr: false });

export interface BattlePlan {
  openingsToPlay: Array<{ name: string; reason: string; moves: string[]; keyIdea?: string; criticalMoveRange?: string }>;
  openingsToAvoid: Array<{ name: string; reason: string; moves: string[] }>;
  tacticalTargets: Array<{ pattern: string; advice: string; moveRange?: string }>;
  gameplan: string;
  psychologicalEdge: string;
  keyWarning: string;
  prepChecklist?: string[];
  coachNote?: string;
}

interface BlunderPosition {
  fen: string;
  playedMoveUci: string;
  bestMoveUci: string;
  swingCp: number;
  moveNumber: number;
}

interface Props {
  username: string;
  stockfishReady: boolean;
  initialPlan?: Record<string, unknown> | null;
  initialBlunderPositions?: BlunderPosition[];
  onPlanGenerated?: (plan: Record<string, unknown>, blunderPositions?: BlunderPosition[]) => void;
}

type WarRoomTab = 'brief' | 'openings' | 'drill' | 'chat';

const WAR_ROOM_TABS: Array<{ id: WarRoomTab; label: string; icon: React.ReactNode; desc: string }> = [
  { id: 'brief',    label: 'Intel Brief',   icon: <Target size={15} />,        desc: 'Full scouting report' },
  { id: 'openings', label: 'Opening Lab',   icon: <BookOpen size={15} />,      desc: 'Study prep lines on board' },
  { id: 'drill',    label: 'Weakness Drill', icon: <Zap size={15} />,          desc: 'Practice their blind spots' },
  { id: 'chat',     label: 'AI Coach',      icon: <MessageSquare size={15} />, desc: 'Ask anything' },
];

export function BattlePlanPanel({ username, stockfishReady, initialPlan = null, initialBlunderPositions = [], onPlanGenerated }: Props) {
  const [plan, setPlan] = useState<BattlePlan | null>((initialPlan as unknown as BattlePlan) ?? null);
  const [blunderPositions, setBlunderPositions] = useState<BlunderPosition[]>(initialBlunderPositions);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<WarRoomTab>('brief');
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());
  const [expandedOpening, setExpandedOpening] = useState<number | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [showKeySettings, setShowKeySettings] = useState(false);

  useEffect(() => {
    if (initialPlan) setPlan(initialPlan as unknown as BattlePlan);
  }, [initialPlan]);

  // Sync drill positions when parent loads them after initial render
  useEffect(() => {
    if (initialBlunderPositions.length > 0) setBlunderPositions(initialBlunderPositions);
  }, [initialBlunderPositions]);

  async function generate() {
    setLoading(true);
    setError('');
    setQuotaExceeded(false);
    try {
      const res = await fetch(`/api/opponent/${encodeURIComponent(username)}/battle-plan`, {
        headers: geminiRequestHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === 'quota_exceeded' || data.error === 'No AI provider configured') {
          setQuotaExceeded(true);
          return;
        }
        throw new Error(data.error ?? 'Failed to generate');
      }
      const next = data.battlePlan as BattlePlan;
      const drillPositions = (data.blunderPositions as BlunderPosition[]) ?? [];
      setPlan(next);
      setBlunderPositions(drillPositions);
      onPlanGenerated?.(data.battlePlan, drillPositions);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  function toggleCheck(i: number) {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  }

  // ── Not yet generated ──────────────────────────────────────────────────────
  if (!plan && !loading) {
    return (
      <div style={{
        background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(34,197,94,0.15)',
        borderRadius: 18, overflow: 'hidden',
      }}>
        <div style={{
          padding: '48px 32px', textAlign: 'center',
          background: 'radial-gradient(ellipse at 50% 0%, rgba(34,197,94,0.07) 0%, transparent 70%)',
        }}>
          <div style={{
            width: 72, height: 72, borderRadius: 20, margin: '0 auto 20px',
            background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(22,163,74,0.08))',
            border: '1px solid rgba(34,197,94,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 32px rgba(34,197,94,0.15)',
          }}>
            <span style={{ fontSize: 32 }}>⚔️</span>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 900, color: '#f0fdf4', margin: '0 0 10px' }}>
            War Room: vs {username}
          </h2>
          <p style={{ fontSize: 14, color: '#86efac', opacity: 0.65, maxWidth: 440, margin: '0 auto 28px', lineHeight: 1.65 }}>
            Generate a full preparation suite: personalized Intel Brief, interactive Opening Lab, Weakness Drill from their actual games, and an AI Coach you can ask anything.
          </p>
          {!stockfishReady && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 20,
              padding: '8px 16px', borderRadius: 99,
              background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.22)',
              fontSize: 12, color: '#fbbf24',
            }}>
              <AlertTriangle size={13} />
              Run Stockfish first for deeper insights & position drills
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              onClick={generate}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 10,
                padding: '14px 32px', borderRadius: 14,
                background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                border: 'none', color: '#fff', fontSize: 15, fontWeight: 800,
                cursor: 'pointer', fontFamily: 'inherit',
                boxShadow: '0 0 32px rgba(34,197,94,0.35)',
              }}
            >
              <Sparkles size={18} />
              Generate War Room
            </button>
            <button
              type="button"
              onClick={() => setShowKeySettings((v) => !v)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                border: `1px solid ${showKeySettings ? 'rgba(134,239,172,0.5)' : 'rgba(134,239,172,0.25)'}`,
                background: showKeySettings ? 'rgba(134,239,172,0.08)' : 'transparent',
                color: '#86efac', cursor: 'pointer', fontFamily: 'inherit',
                transition: 'all 0.15s',
              }}
            >
              <Key size={12} /> Use your own API key
            </button>
          </div>
          {error && <p style={{ marginTop: 16, fontSize: 13, color: '#ef4444' }}>{error}</p>}
          {(quotaExceeded || showKeySettings) && (
            <div style={{ marginTop: 20, textAlign: 'left' }}>
              <GeminiKeyPrompt
                settingsMode={showKeySettings && !quotaExceeded}
                onSave={() => { setShowKeySettings(false); setQuotaExceeded(false); generate(); }}
              />
            </div>
          )}

          {/* Feature preview */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginTop: 32, maxWidth: 480, margin: '32px auto 0' }}>
            {WAR_ROOM_TABS.map((tab) => (
              <div key={tab.id} style={{
                padding: '12px 14px', borderRadius: 10, textAlign: 'left',
                background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.1)',
                display: 'flex', alignItems: 'flex-start', gap: 10,
              }}>
                <span style={{ color: '#22c55e', flexShrink: 0, marginTop: 1 }}>{tab.icon}</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#f0fdf4', marginBottom: 2 }}>{tab.label}</div>
                  <div style={{ fontSize: 11, color: '#86efac', opacity: 0.55 }}>{tab.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '64px 32px', gap: 18,
        background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 18,
      }}>
        <div style={{ position: 'relative' }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            border: '3px solid rgba(34,197,94,0.15)', borderTopColor: '#22c55e',
            animation: 'spin 0.8s linear infinite',
          }} />
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 20 }}>⚔️</span>
          </div>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#f0fdf4', marginBottom: 4 }}>Building your War Room…</div>
          <div style={{ fontSize: 13, color: '#86efac', opacity: 0.55 }}>Analyzing {username}'s patterns and crafting your prep plan</div>
        </div>
      </div>
    );
  }

  if (!plan) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

      {/* War Room header bar */}
      <div style={{
        padding: '16px 20px',
        background: 'rgba(34,197,94,0.04)',
        border: '1px solid rgba(34,197,94,0.15)',
        borderBottom: 'none',
        borderRadius: '16px 16px 0 0',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 20 }}>⚔️</span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#f0fdf4' }}>War Room: vs {username}</div>
            <div style={{ fontSize: 11, color: '#86efac', opacity: 0.55 }}>
              {stockfishReady ? 'Full analysis — stats + engine + AI' : 'Statistical analysis + AI'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => setShowKeySettings((v) => !v)}
            title="Use your own API key"
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '7px 10px', borderRadius: 10,
              background: showKeySettings ? 'rgba(234,179,8,0.12)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${showKeySettings ? 'rgba(234,179,8,0.35)' : 'rgba(255,255,255,0.1)'}`,
              color: showKeySettings ? '#fbbf24' : '#86efac', fontSize: 12, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'inherit', opacity: showKeySettings ? 1 : 0.6,
            }}
          >
            <Key size={12} />
          </button>
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 10,
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.2)',
              color: '#86efac', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <RefreshCw size={13} /> Regenerate
          </button>
        </div>
      </div>

      {/* Key settings panel (shown when key icon clicked or quota hit) */}
      {(showKeySettings || quotaExceeded) && (
        <div style={{ padding: '0 20px 16px', border: '1px solid rgba(34,197,94,0.15)', borderTop: 'none', background: 'rgba(255,255,255,0.01)' }}>
          <GeminiKeyPrompt
            settingsMode={showKeySettings && !quotaExceeded}
            onSave={() => { setShowKeySettings(false); setQuotaExceeded(false); generate(); }}
          />
        </div>
      )}

      {/* Tab bar */}
      <div style={{
        display: 'flex',
        background: 'rgba(255,255,255,0.01)',
        border: '1px solid rgba(34,197,94,0.15)', borderTop: 'none', borderBottom: '1px solid rgba(34,197,94,0.12)',
        overflowX: 'auto',
      }}>
        {WAR_ROOM_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const isDisabled = tab.id === 'drill' && blunderPositions.length === 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => !isDisabled && setActiveTab(tab.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '13px 20px', whiteSpace: 'nowrap',
                background: isActive ? 'rgba(34,197,94,0.1)' : 'transparent',
                borderRight: '1px solid rgba(34,197,94,0.08)',
                borderTop: 'none', borderLeft: 'none',
                borderBottom: isActive ? '2px solid #22c55e' : '2px solid transparent',
                color: isActive ? '#22c55e' : '#86efac',
                fontSize: 13, fontWeight: isActive ? 700 : 400,
                opacity: isDisabled ? 0.35 : 1,
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit', transition: 'all 0.15s',
              }}
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'drill' && blunderPositions.length === 0 && (
                <span style={{ fontSize: 9, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Need Stockfish
                </span>
              )}
              {tab.id === 'drill' && blunderPositions.length > 0 && (
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 99,
                  background: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.25)',
                }}>
                  {blunderPositions.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div style={{
        padding: '24px 22px',
        background: 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(34,197,94,0.15)', borderTop: 'none',
        borderRadius: '0 0 16px 16px',
      }}>

        {/* ── INTEL BRIEF ── */}
        {activeTab === 'brief' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Coach Note */}
            {plan.coachNote && (
              <div style={{
                padding: '18px 20px', borderRadius: 14,
                background: 'linear-gradient(135deg, rgba(34,197,94,0.09), rgba(22,163,74,0.04))',
                border: '1px solid rgba(34,197,94,0.25)',
                boxShadow: 'inset 0 1px 0 rgba(34,197,94,0.1)',
              }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#22c55e', letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={12} /> Coach's Pre-Game Note
                </div>
                <p style={{ fontSize: 14, color: '#f0fdf4', lineHeight: 1.75, margin: 0, fontStyle: 'italic' }}>
                  "{plan.coachNote}"
                </p>
              </div>
            )}

            {/* Openings accordion */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[
                ...(plan.openingsToPlay ?? []).map((o) => ({ ...o, variant: 'play' as const })),
                ...(plan.openingsToAvoid ?? []).map((o) => ({ ...o, variant: 'avoid' as const })),
              ].map((o, i) => {
                const isPlay = o.variant === 'play';
                const isOpen = expandedOpening === i;
                return (
                  <div key={i} style={{
                    borderRadius: 12,
                    border: `1px solid ${isOpen ? (isPlay ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)') : 'rgba(255,255,255,0.08)'}`,
                    background: isOpen ? (isPlay ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)') : 'rgba(255,255,255,0.02)',
                    overflow: 'hidden',
                    transition: 'border-color 0.15s, background 0.15s',
                  }}>
                    <button
                      type="button"
                      onClick={() => setExpandedOpening(isOpen ? null : i)}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                        padding: '11px 14px', cursor: 'pointer', background: 'none',
                        border: 'none', fontFamily: 'inherit', textAlign: 'left',
                      }}
                    >
                      {isPlay
                        ? <Target size={13} style={{ color: '#22c55e', flexShrink: 0 }} />
                        : <Shield size={13} style={{ color: '#ef4444', flexShrink: 0 }} />}
                      <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: isPlay ? '#86efac' : '#fca5a5', lineHeight: 1.3 }}>
                        {o.name}
                      </span>
                      <span style={{
                        fontSize: 9, fontWeight: 700, letterSpacing: '0.08em',
                        padding: '2px 7px', borderRadius: 99, flexShrink: 0,
                        background: isPlay ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                        color: isPlay ? '#22c55e' : '#ef4444',
                      }}>
                        {isPlay ? 'PLAY' : 'AVOID'}
                      </span>
                      <ChevronRight size={14} style={{
                        color: '#86efac', opacity: 0.4, flexShrink: 0,
                        transform: isOpen ? 'rotate(90deg)' : 'none',
                        transition: 'transform 0.15s',
                      }} />
                    </button>
                    {isOpen && (
                      <div style={{ padding: '0 14px 14px 37px' }}>
                        <p style={{ fontSize: 12, color: '#86efac', opacity: 0.75, lineHeight: 1.6, margin: '0 0 10px 0' }}>
                          {o.reason}
                        </p>
                        {isPlay && (o as typeof o & { criticalMoveRange?: string }).criticalMoveRange && (
                          <div style={{ fontSize: 11, color: '#fbbf24', marginBottom: 10 }}>
                            ⚡ {(o as typeof o & { criticalMoveRange?: string }).criticalMoveRange}
                          </div>
                        )}
                        {isPlay && ((o as typeof o & { moves?: string[] }).moves?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('openings')}
                            style={{
                              fontSize: 11, padding: '5px 12px', borderRadius: 99, fontWeight: 600,
                              background: 'rgba(34,197,94,0.15)', color: '#22c55e',
                              border: '1px solid rgba(34,197,94,0.3)', cursor: 'pointer', fontFamily: 'inherit',
                            }}
                          >
                            Study in Opening Lab →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tactical targets */}
            {plan.tacticalTargets?.length > 0 && (
              <div style={{ background: 'rgba(234,179,8,0.05)', border: '1px solid rgba(234,179,8,0.18)', borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Zap size={13} /> Tactical Targets
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                  {plan.tacticalTargets.map((t, i) => (
                    <div key={i} style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(234,179,8,0.07)', border: '1px solid rgba(234,179,8,0.18)' }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#fbbf24', marginBottom: 5 }}>{t.pattern}</div>
                      <div style={{ fontSize: 12, color: '#86efac', opacity: 0.7, lineHeight: 1.55 }}>{t.advice}</div>
                      {t.moveRange && <div style={{ fontSize: 11, color: '#fbbf24', opacity: 0.7, marginTop: 4 }}>Moves {t.moveRange}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Game plan */}
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.12)', borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Compass size={13} /> Game Plan
                </div>
                <p style={{ fontSize: 13, color: '#f0fdf4', lineHeight: 1.7, margin: 0 }}>{plan.gameplan}</p>
              </div>

              {/* Psych edge */}
              <div style={{ background: 'rgba(168,85,247,0.05)', border: '1px solid rgba(168,85,247,0.18)', borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Brain size={13} /> Psychological Edge
                </div>
                <p style={{ fontSize: 13, color: '#f0fdf4', lineHeight: 1.7, margin: 0 }}>{plan.psychologicalEdge}</p>
              </div>
            </div>

            {/* Key warning */}
            {plan.keyWarning && (
              <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <AlertTriangle size={16} style={{ color: '#ef4444', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#ef4444', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 4 }}>Key Warning</div>
                  <p style={{ fontSize: 13, color: '#fca5a5', lineHeight: 1.6, margin: 0 }}>{plan.keyWarning}</p>
                </div>
              </div>
            )}

            {/* Prep checklist */}
            {plan.prepChecklist && plan.prepChecklist.length > 0 && (
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.12)', borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckSquare size={13} /> Pre-Game Checklist
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {plan.prepChecklist.map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleCheck(i)}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left',
                        padding: '10px 12px', borderRadius: 10,
                        background: checkedItems.has(i) ? 'rgba(34,197,94,0.08)' : 'rgba(255,255,255,0.02)',
                        border: `1px solid ${checkedItems.has(i) ? 'rgba(34,197,94,0.25)' : 'rgba(255,255,255,0.06)'}`,
                        cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                      }}
                    >
                      <div style={{
                        width: 18, height: 18, borderRadius: 5, flexShrink: 0, marginTop: 1,
                        background: checkedItems.has(i) ? '#22c55e' : 'rgba(255,255,255,0.06)',
                        border: `1.5px solid ${checkedItems.has(i) ? '#22c55e' : 'rgba(34,197,94,0.3)'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
                      }}>
                        {checkedItems.has(i) && <span style={{ color: '#fff', fontSize: 11, fontWeight: 900 }}>✓</span>}
                      </div>
                      <span style={{ fontSize: 13, color: checkedItems.has(i) ? '#86efac' : '#f0fdf4', opacity: checkedItems.has(i) ? 0.6 : 1, textDecoration: checkedItems.has(i) ? 'line-through' : 'none', lineHeight: 1.5 }}>
                        {item}
                      </span>
                    </button>
                  ))}
                </div>
                {checkedItems.size > 0 && (
                  <div style={{ marginTop: 10, fontSize: 12, color: '#22c55e', opacity: 0.7 }}>
                    {checkedItems.size}/{plan.prepChecklist.length} done
                    {checkedItems.size === plan.prepChecklist.length && ' — You\'re ready! ♟'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── OPENING LAB ── */}
        {activeTab === 'openings' && (
          <OpeningLab
            openingsToPlay={(plan.openingsToPlay ?? []).map((o) => ({
              name: o.name ?? '',
              reason: o.reason ?? '',
              moves: Array.isArray(o.moves) ? o.moves : [],
              keyIdea: o.keyIdea,
              criticalMoveRange: o.criticalMoveRange,
            }))}
            openingsToAvoid={(plan.openingsToAvoid ?? []).map((o) => ({
              name: o.name ?? '',
              reason: o.reason ?? '',
              moves: Array.isArray(o.moves) ? o.moves : [],
            }))}
            opponentUsername={username}
          />
        )}

        {/* ── WEAKNESS DRILL ── */}
        {activeTab === 'drill' && (
          <WeaknessDrill positions={blunderPositions} sourceLabel={`${username}'s games`} />
        )}

        {/* ── AI COACH CHAT ── */}
        {activeTab === 'chat' && (
          <PrepChat username={username} battlePlan={plan as unknown as Record<string, unknown>} />
        )}
      </div>
    </div>
  );
}
