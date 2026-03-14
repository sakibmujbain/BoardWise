'use client';

import { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, AlertTriangle, Target, Shield, Zap, Compass, Brain } from 'lucide-react';

export interface BattlePlan {
  openingsToPlay: Array<{ name: string; reason: string }>;
  openingsToAvoid: Array<{ name: string; reason: string }>;
  tacticalTargets: Array<{ pattern: string; advice: string }>;
  gameplan: string;
  psychologicalEdge: string;
  keyWarning: string;
}

interface Props {
  username: string;
  stockfishReady: boolean;
  initialPlan?: Record<string, unknown> | null;
  onPlanGenerated?: (plan: Record<string, unknown>) => void;
}

export function BattlePlanPanel({ username, stockfishReady, initialPlan = null, onPlanGenerated }: Props) {
  const [plan, setPlan] = useState<BattlePlan | null>((initialPlan as BattlePlan) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialPlan) setPlan(initialPlan as BattlePlan);
  }, [initialPlan]);

  async function generate() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/opponent/${encodeURIComponent(username)}/battle-plan`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to generate plan');
      const next = data.battlePlan as BattlePlan;
      setPlan(next);
      onPlanGenerated?.(data.battlePlan);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  const cardStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 16, padding: '20px 22px' };

  if (!plan && !loading) {
    return (
      <div style={{ ...cardStyle, textAlign: 'center', padding: '40px 28px' }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, margin: '0 auto 16px', background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(22,163,74,0.08))', border: '1px solid rgba(34,197,94,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 24px rgba(34,197,94,0.12)' }}>
          <Sparkles size={28} style={{ color: '#22c55e' }} />
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#f0fdf4', marginBottom: 8 }}>AI Battle Plan</div>
        <div style={{ fontSize: 13, color: '#86efac', opacity: 0.55, marginBottom: 24, maxWidth: 360, margin: '0 auto 24px' }}>
          {stockfishReady ? 'Generate a personalized game plan using statistical analysis and Stockfish engine data.' : 'Generate a game plan based on statistical analysis. Run Stockfish analysis for deeper insights.'}
        </div>
        {!stockfishReady && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 20, padding: '8px 14px', borderRadius: 8, background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.2)', fontSize: 12, color: '#fbbf24' }}>
            <AlertTriangle size={13} /> Stockfish analysis not run — plan will use stats only
          </div>
        )}
        <div>
          <button type="button" onClick={generate} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 28px', borderRadius: 12, background: 'linear-gradient(135deg, #22c55e, #16a34a)', border: 'none', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 0 20px rgba(34,197,94,0.3)' }}>
            <Sparkles size={16} /> Generate Battle Plan
          </button>
        </div>
        {error && <p style={{ marginTop: 16, fontSize: 13, color: '#ef4444' }}>{error}</p>}
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px', gap: 16 }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', border: '3px solid rgba(34,197,94,0.15)', borderTopColor: '#22c55e', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{ fontSize: 14, color: '#86efac', opacity: 0.7 }}>Generating your battle plan…</div>
      </div>
    );
  }

  if (!plan) return null;

  const Section = ({ icon, title, color, children }: { icon: React.ReactNode; title: string; color: string; children: React.ReactNode }) => (
    <div style={{ ...cardStyle, marginBottom: 0 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 7 }}>{icon}{title}</div>
      {children}
    </div>
  );

  const OpeningPill = ({ name, reason, variant }: { name: string; reason: string; variant: 'play' | 'avoid' }) => {
    const isPlay = variant === 'play';
    return (
      <div style={{ padding: '12px 14px', borderRadius: 10, marginBottom: 8, background: isPlay ? 'rgba(34,197,94,0.07)' : 'rgba(239,68,68,0.07)', border: `1px solid ${isPlay ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}` }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: isPlay ? '#86efac' : '#fca5a5', marginBottom: 4 }}>{isPlay ? '✓ ' : '✗ '}{name}</div>
        <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6, lineHeight: 1.5 }}>{reason}</div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} style={{ color: '#22c55e' }} />
          <span style={{ fontSize: 14, fontWeight: 700, color: '#f0fdf4' }}>Your Battle Plan vs {username}</span>
        </div>
        <button type="button" onClick={generate} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(34,197,94,0.2)', color: '#86efac', cursor: 'pointer', fontFamily: 'inherit' }}>
          <RefreshCw size={13} /> Regenerate
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <Section icon={<Target size={13} />} title="Openings to Play" color="#22c55e">
          {plan.openingsToPlay.map((o, i) => <OpeningPill key={i} name={o.name} reason={o.reason} variant="play" />)}
        </Section>
        <Section icon={<Shield size={13} />} title="Openings to Avoid" color="#ef4444">
          {plan.openingsToAvoid.map((o, i) => <OpeningPill key={i} name={o.name} reason={o.reason} variant="avoid" />)}
        </Section>
      </div>
      {plan.tacticalTargets?.length > 0 && (
        <Section icon={<Zap size={13} />} title="Tactical Targets" color="#eab308">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
            {plan.tacticalTargets.map((t, i) => (
              <div key={i} style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(234,179,8,0.07)', border: '1px solid rgba(234,179,8,0.2)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fbbf24', marginBottom: 4 }}>{t.pattern}</div>
                <div style={{ fontSize: 12, color: '#86efac', opacity: 0.6, lineHeight: 1.5 }}>{t.advice}</div>
              </div>
            ))}
          </div>
        </Section>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <Section icon={<Compass size={13} />} title="Game Plan" color="#86efac">
          <p style={{ fontSize: 13, color: '#f0fdf4', lineHeight: 1.7, margin: 0 }}>{plan.gameplan}</p>
        </Section>
        <Section icon={<Brain size={13} />} title="Psychological Edge" color="#a78bfa">
          <p style={{ fontSize: 13, color: '#f0fdf4', lineHeight: 1.7, margin: 0 }}>{plan.psychologicalEdge}</p>
        </Section>
      </div>
      {plan.keyWarning && (
        <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <AlertTriangle size={16} style={{ color: '#ef4444', flexShrink: 0, marginTop: 1 }} />
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#ef4444', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 4 }}>Key Warning</div>
            <p style={{ fontSize: 13, color: '#fca5a5', lineHeight: 1.6, margin: 0 }}>{plan.keyWarning}</p>
          </div>
        </div>
      )}
    </div>
  );
}
