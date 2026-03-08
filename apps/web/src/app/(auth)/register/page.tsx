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
    <div
      className="hidden md:flex flex-1 min-w-0 max-w-[520px] flex-col justify-center items-start relative h-full"
      style={{ padding: '80px 64px' }}
    >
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

/** Mobile-only: compact header with logo + back */
function AuthMobileHeader() {
  return (
    <div className="md:hidden flex items-center justify-between w-full px-4 pt-4 pb-2 shrink-0">
      <Link href="/" className="flex items-center gap-1.5 text-xs text-[#86efac] no-underline opacity-80">
        ← Back
      </Link>
      <div className="flex items-center gap-2">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center text-lg font-black text-black"
          style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)', boxShadow: '0 0 14px rgba(34,197,94,0.35)' }}
        >
          ♟
        </div>
        <span className="font-bold text-base text-[#f0fdf4]">
          <span className="text-[#22c55e]">Board</span>Wise
        </span>
      </div>
      <span className="w-12" aria-hidden />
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
    <div className="flex flex-col md:flex-row w-full min-h-screen overflow-y-auto md:overflow-hidden justify-center">
      <AuthMobileHeader />
      <div className="flex flex-col md:flex-row w-full max-w-[1100px] md:h-full flex-1 md:flex-initial">
        <AuthLeft />

        <div className="hidden md:block w-px h-full shrink-0 bg-gradient-to-b from-transparent via-[rgba(34,197,94,0.25)] to-transparent" />

        <div
          className="w-full md:w-[440px] md:min-w-[440px] flex flex-col justify-center px-4 sm:px-6 py-6 sm:py-8 md:py-12 md:px-10 min-h-0 box-border md:overflow-y-auto"
          style={{ paddingTop: 24, paddingBottom: 24 }}
        >
        {/* Toggle */}
        <div
          className="flex rounded-xl p-1 mb-6 md:mb-8 border border-[rgba(34,197,94,0.18)]"
          style={{ background: 'rgba(0,0,0,0.5)' }}
        >
          <Link
            href="/login"
            className="flex-1 py-2.5 text-center text-[13px] text-[rgba(134,239,172,0.4)] rounded-lg no-underline block"
          >
            Sign In
          </Link>
          <div
            className="flex-1 py-2.5 text-center text-[13px] font-bold text-[#22c55e] rounded-lg border border-[rgba(34,197,94,0.3)]"
            style={{ background: 'rgba(34,197,94,0.12)' }}
          >
            Create Account
          </div>
        </div>

        <h2 className="text-2xl sm:text-[30px] font-black mb-1.5 font-[Georgia,serif] tracking-tight text-[#f0fdf4]">
          Start for free
        </h2>
        <p className="text-sm text-[#86efac] opacity-80 mb-6 md:mb-7">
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

          <button type="submit" disabled={loading} className="w-full rounded-xl py-3.5 text-[15px] font-extrabold font-inherit min-h-[48px] disabled:opacity-60" style={{
            background: 'linear-gradient(135deg,#22c55e,#16a34a)',
            border: 'none', color: '#000',
            boxShadow: '0 0 28px rgba(34,197,94,0.35), 0 4px 14px rgba(0,0,0,0.4)',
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