'use client';

import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';

const benefits = [
  { icon: '⚔️', title: 'Opening Leaks',     desc: 'Find exactly where your openings cost you ELO' },
  { icon: '🧠', title: 'Tilt Detection',    desc: 'Spot emotional patterns behind losing streaks' },
  { icon: '📈', title: 'Trend Tracking',    desc: 'Weekly rating deltas, accuracy, time-class splits' },
  { icon: '🤖', title: 'AI Recaps',         desc: 'Personalized weekly summaries of your play' },
  { icon: '🏆', title: 'Group Leaderboards', desc: 'Compete with friends, track head-to-head stats' },
];

function AuthLeft() {
  return (
    <div style={{
      flex: '1 1 0', minWidth: 0, maxWidth: 520,
      display: 'flex', flexDirection: 'column',
      justifyContent: 'center', alignItems: 'flex-start',
      padding: '80px 64px', position: 'relative', height: '100%',
    }}>
      <Link href="/" style={{
        position: 'absolute', top: 32, left: 52,
        fontSize: 12, color: '#86efac', textDecoration: 'none',
        display: 'flex', alignItems: 'center', gap: 6, opacity: 0.7,
      }}>← Back to Home</Link>

      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 36 }}>
        <div style={{
          width: 40, height: 40, borderRadius: 12,
          background: 'linear-gradient(135deg,#22c55e,#16a34a)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 22, color: '#000', fontWeight: 900,
          boxShadow: '0 0 20px rgba(34,197,94,0.4)',
        }}>♟</div>
        <span style={{ fontWeight: 800, fontSize: 22, fontFamily: 'Georgia, serif', letterSpacing: '-0.02em', color: '#f0fdf4' }}>
          <span style={{ color: '#22c55e' }}>Board</span>Wise
        </span>
      </div>

      <h1 style={{
        fontSize: 42, fontWeight: 900, lineHeight: 1.08, marginBottom: 16,
        fontFamily: 'Georgia, serif', letterSpacing: '-0.03em', color: '#f0fdf4',
      }}>
        Your improvement<br />
        <span style={{ color: '#22c55e', textShadow: '0 0 32px rgba(34,197,94,0.4)' }}>
          starts today.
        </span>
      </h1>

      <p style={{ fontSize: 15, color: '#86efac', lineHeight: 1.7, maxWidth: 380, marginBottom: 44, opacity: 0.85 }}>
        Join 2,400+ players using BoardWise to find opening leaks, break tilt cycles, and track real improvement.
      </p>

      {/* Benefits list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0, maxWidth: 460, width: '100%' }}>
        {benefits.map((b, i) => (
          <div key={b.title} style={{
            display: 'flex', alignItems: 'flex-start', gap: 16,
            padding: '14px 0',
            borderBottom: i < benefits.length - 1 ? '1px solid rgba(34,197,94,0.1)' : 'none',
          }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 17, background: 'rgba(34,197,94,0.08)',
              border: '1px solid rgba(34,197,94,0.18)',
            }}>{b.icon}</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f0fdf4', marginBottom: 2 }}>{b.title}</div>
              <div style={{ fontSize: 12, color: '#86efac', opacity: 0.65, lineHeight: 1.5 }}>{b.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(''); setLoading(true);
    const fd = new FormData(e.currentTarget);
    const email = fd.get('email') as string;
    const password = fd.get('password') as string;
    const confirmPassword = fd.get('confirmPassword') as string;
    const name = fd.get('name') as string;

    if (password !== confirmPassword) { setError('Passwords do not match'); setLoading(false); return; }
    try {
      const res  = await fetch('/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: name || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Registration failed'); setLoading(false); return; }
      const signInRes = await signIn('credentials', { email, password, redirect: false });
      if (signInRes?.error) router.push('/login');
      else { router.push('/dashboard'); router.refresh(); }
    } catch { setError('Something went wrong. Please try again.'); setLoading(false); }
  }

  const inp = (f: string): React.CSSProperties => ({
    width: '100%', boxSizing: 'border-box',
    background: 'rgba(6,10,8,0.8)',
    border: `1px solid ${focused === f ? 'rgba(34,197,94,0.65)' : 'rgba(34,197,94,0.2)'}`,
    borderRadius: 12, padding: '13px 16px',
    color: '#f0fdf4', fontSize: 14, outline: 'none',
    boxShadow: focused === f ? '0 0 0 3px rgba(34,197,94,0.1)' : 'none',
    transition: 'border-color 0.2s, box-shadow 0.2s',
    fontFamily: 'system-ui, sans-serif',
  });

  const lbl: React.CSSProperties = {
    display: 'block', fontSize: 11, fontWeight: 600,
    color: '#86efac', letterSpacing: '0.1em',
    textTransform: 'uppercase', marginBottom: 8,
  };

  return (
    <div style={{
      display: 'flex', width: '100%', height: '100vh', overflow: 'hidden',
      justifyContent: 'center',
    }}>
      <div style={{
        display: 'flex', width: '100%', maxWidth: 1100, height: '100%', flexShrink: 0,
      }}>
      {/* LEFT */}
      <AuthLeft />

      {/* Divider */}
      <div style={{
        width: 1, height: '100vh', flexShrink: 0,
        background: 'linear-gradient(180deg, transparent 0%, rgba(34,197,94,0.25) 25%, rgba(34,197,94,0.25) 75%, transparent 100%)',
      }} />

      {/* RIGHT */}
      <div style={{
        width: 440, flexShrink: 0,
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '48px 40px', height: '100vh', overflowY: 'auto',
        boxSizing: 'border-box',
      }}>
        {/* Toggle */}
        <div style={{
          display: 'flex', borderRadius: 12, padding: 4, marginBottom: 32,
          background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(34,197,94,0.18)',
        }}>
          <Link href="/login" style={{
            flex: 1, padding: '10px', textAlign: 'center', fontSize: 13,
            color: 'rgba(134,239,172,0.4)', borderRadius: 9, textDecoration: 'none', display: 'block',
          }}>Sign In</Link>
          <div style={{
            flex: 1, padding: '10px', textAlign: 'center', fontSize: 13,
            fontWeight: 700, color: '#22c55e', borderRadius: 9,
            background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)',
          }}>Create Account</div>
        </div>

        <h2 style={{ fontSize: 30, fontWeight: 900, margin: '0 0 6px', fontFamily: 'Georgia, serif', letterSpacing: '-0.025em', color: '#f0fdf4' }}>
          Start for free
        </h2>
        <p style={{ fontSize: 14, color: '#86efac', opacity: 0.8, margin: '0 0 28px' }}>
          No credit card required. Analyze up to 500 games free.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div style={{ borderRadius: 12, border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.1)', padding: '12px 16px', fontSize: 13, color: '#ef4444' }}>
              {error}
            </div>
          )}

          <div>
            <label style={lbl}>Display Name <span style={{ textTransform: 'none', letterSpacing: 'normal', opacity: 0.5, fontWeight: 400 }}>(optional)</span></label>
            <input name="name" type="text" autoComplete="name" placeholder="GrandmasterFischer99"
              style={inp('name')} onFocus={() => setFocused('name')} onBlur={() => setFocused(null)} />
          </div>
          <div>
            <label style={lbl}>Email Address</label>
            <input name="email" type="email" required autoComplete="email" placeholder="you@example.com"
              style={inp('email')} onFocus={() => setFocused('email')} onBlur={() => setFocused(null)} />
          </div>
          <div>
            <label style={lbl}>Password</label>
            <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Min. 8 characters"
              style={inp('password')} onFocus={() => setFocused('password')} onBlur={() => setFocused(null)} />
          </div>
          <div>
            <label style={lbl}>Confirm Password</label>
            <input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" placeholder="••••••••••"
              style={inp('confirm')} onFocus={() => setFocused('confirm')} onBlur={() => setFocused(null)} />
          </div>

          <button type="submit" disabled={loading} style={{
            width: '100%', background: 'linear-gradient(135deg,#22c55e,#16a34a)',
            border: 'none', color: '#000', borderRadius: 12, padding: '14px',
            fontSize: 15, cursor: 'pointer', fontWeight: 800, marginTop: 2,
            boxShadow: '0 0 28px rgba(34,197,94,0.35), 0 4px 14px rgba(0,0,0,0.4)',
            opacity: loading ? 0.6 : 1, fontFamily: 'inherit',
          }}>
            {loading ? 'Creating account…' : 'Create Account →'}
          </button>
        </form>

        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 24, color: 'rgba(134,239,172,0.45)' }}>
          Already have an account?{' '}
          <Link href="/login" style={{ color: '#22c55e', fontWeight: 600, textDecoration: 'none' }}>Sign in</Link>
        </p>
        <p style={{ fontSize: 11, textAlign: 'center', marginTop: 10, lineHeight: 1.6, color: 'rgba(134,239,172,0.3)' }}>
          By continuing you agree to our{' '}
          <span style={{ color: '#86efac', cursor: 'pointer' }}>Terms</span> and{' '}
          <span style={{ color: '#86efac', cursor: 'pointer' }}>Privacy Policy</span>.
        </p>
      </div>
      </div>
    </div>
  );
}