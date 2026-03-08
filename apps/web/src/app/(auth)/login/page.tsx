'use client';

import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, Suspense } from 'react';
import Link from 'next/link';

function AuthLeft() {
  const r = 28;
  const circ = 2 * Math.PI * r;

  return (
    <div
      className="hidden md:flex flex-1 min-w-0 max-w-[520px] flex-col justify-center items-start relative h-full"
      style={{
        padding: '80px 64px',
      }}
    >

      {/* Back */}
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

      {/* Headline */}
      <h1 style={{
        fontSize: 42, fontWeight: 900, lineHeight: 1.08,
        marginBottom: 18, fontFamily: 'Georgia, serif',
        letterSpacing: '-0.03em', color: '#f0fdf4',
      }}>
        Understand your<br />
        <span style={{ color: '#22c55e', textShadow: '0 0 32px rgba(34,197,94,0.4)' }}>
          chess. Deeply.
        </span>
      </h1>

      <p style={{
        fontSize: 15, color: '#86efac', lineHeight: 1.7,
        maxWidth: 380, marginBottom: 40, opacity: 0.85,
      }}>
        Connect your Chess.com account and get instant analytics on your openings, patterns, and improvement areas.
      </p>

      {/* Stats row — horizontal */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 28, flexWrap: 'wrap' }}>
        {[
          { label: 'Games Analyzed', value: '2,847+' },
          { label: 'Win Rate', value: '67%' },
          { label: 'Accuracy', value: '84.2' },
        ].map(s => (
          <div key={s.label} style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(34,197,94,0.18)',
            borderRadius: 12, padding: '12px 18px',
            backdropFilter: 'blur(16px)',
          }}>
            <div style={{ fontSize: 10, color: '#86efac', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>
              {s.label}
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', fontFamily: 'monospace' }}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3.5 w-full max-w-[520px]">

        {/* Win rate donut */}
        <div style={{
          flex: 1,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(34,197,94,0.18)',
          borderRadius: 16, padding: '18px 20px',
          backdropFilter: 'blur(24px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
        }}>
          <p style={{ fontSize: 10, color: '#86efac', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 14 }}>
            Win Rate · 90d
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <svg width="72" height="72" style={{ flexShrink: 0 }}>
              <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10"/>
              {[
                { pct: 0.67, color: '#22c55e', off: 0 },
                { pct: 0.20, color: '#eab308', off: 0.67 },
                { pct: 0.13, color: '#ef4444', off: 0.87 },
              ].map((s, i) => (
                <circle key={i} cx="36" cy="36" r={r} fill="none"
                  stroke={s.color} strokeWidth="10"
                  strokeDasharray={`${s.pct * circ} ${circ}`}
                  strokeDashoffset={-s.off * circ}
                  transform="rotate(-90 36 36)"
                />
              ))}
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[['67% W','#22c55e'],['20% D','#eab308'],['13% L','#ef4444']].map(([l,c]) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <div style={{ width: 7, height: 7, borderRadius: 2, background: c, flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: '#86efac' }}>{l}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Openings */}
        <div style={{
          flex: 1,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(34,197,94,0.18)',
          borderRadius: 16, padding: '18px 20px',
          backdropFilter: 'blur(24px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
        }}>
          <p style={{ fontSize: 10, color: '#86efac', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 14 }}>
            Top Openings
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { name: 'Sicilian Dragon', side: '♙ White', rate: 74 },
              { name: "King's Indian", side: '♟ Black', rate: 68 },
            ].map(o => (
              <div key={o.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f0fdf4' }}>{o.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#22c55e' }}>{o.rate}%</span>
                </div>
                <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 4 }}>
                  <div style={{
                    height: '100%', width: `${o.rate}%`, borderRadius: 4,
                    background: 'linear-gradient(90deg,#22c55e,#16a34a)',
                    boxShadow: '0 0 8px rgba(34,197,94,0.4)',
                  }} />
                </div>
                <div style={{ fontSize: 10, color: '#86efac', opacity: 0.5, marginTop: 3 }}>{o.side}</div>
              </div>
            ))}
          </div>
        </div>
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

function LoginForm() {
  const router      = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(''); setLoading(true);
    const fd  = new FormData(e.currentTarget);
    const res = await signIn('credentials', {
      email: fd.get('email') as string, password: fd.get('password') as string, redirect: false,
    });
    setLoading(false);
    if (res?.error) setError('Invalid email or password');
    else { router.push(callbackUrl); router.refresh(); }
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

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {error && (
        <div style={{ borderRadius: 12, border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.1)', padding: '12px 16px', fontSize: 13, color: '#ef4444' }}>
          {error}
        </div>
      )}

      <div>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#86efac', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
          Email Address
        </label>
        <input name="email" type="email" required autoComplete="email" placeholder="you@example.com"
          style={inp('email')} onFocus={() => setFocused('email')} onBlur={() => setFocused(null)} />
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: '#86efac', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            Password
          </label>
          <span style={{ fontSize: 12, color: '#22c55e', cursor: 'pointer' }}>Forgot password?</span>
        </div>
        <input name="password" type="password" required autoComplete="current-password" placeholder="••••••••••"
          style={inp('password')} onFocus={() => setFocused('password')} onBlur={() => setFocused(null)} />
      </div>

      <button type="submit" disabled={loading} className="w-full rounded-xl py-3.5 text-[15px] font-extrabold font-inherit min-h-[48px] disabled:opacity-60" style={{
        background: 'linear-gradient(135deg,#22c55e,#16a34a)',
        border: 'none', color: '#000',
        boxShadow: '0 0 28px rgba(34,197,94,0.35), 0 4px 14px rgba(0,0,0,0.4)',
      }}>
        {loading ? 'Signing in…' : 'Sign In →'}
      </button>

      <p style={{ fontSize: 12, color: 'rgba(134,239,172,0.5)', marginTop: 8, textAlign: 'center' }}>
        After signing in, link your Chess.com username in <strong>Settings</strong> to sync games.
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div
      className="flex flex-col md:flex-row w-full min-h-screen overflow-y-auto md:overflow-hidden justify-center"
    >
      <AuthMobileHeader />
      <div className="flex flex-col md:flex-row w-full max-w-[1100px] md:h-full flex-1 md:flex-initial">
        <AuthLeft />

        <div className="hidden md:block w-px h-full shrink-0 bg-gradient-to-b from-transparent via-[rgba(34,197,94,0.25)] to-transparent" />

        <div
          className="w-full md:w-[440px] md:min-w-[440px] flex flex-col justify-center px-4 sm:px-6 py-6 sm:py-8 md:py-12 md:px-10 min-h-0 box-border md:overflow-y-auto"
          style={{ paddingTop: 24, paddingBottom: 24 }}
        >
        {/* Mode toggle */}
        <div
          className="flex rounded-xl p-1 mb-6 md:mb-9 border border-[rgba(34,197,94,0.18)]"
          style={{ background: 'rgba(0,0,0,0.5)' }}
        >
          <div className="flex-1 py-2.5 text-center text-[13px] font-bold text-[#22c55e] rounded-lg border border-[rgba(34,197,94,0.3)]" style={{ background: 'rgba(34,197,94,0.12)' }}>
            Sign In
          </div>
          <Link
            href="/register"
            className="flex-1 py-2.5 text-center text-[13px] text-[rgba(134,239,172,0.4)] rounded-lg no-underline block"
          >
            Create Account
          </Link>
        </div>

        <h2 className="text-2xl sm:text-[30px] font-black mb-1.5 md:mb-1.5 font-[Georgia,serif] tracking-tight text-[#f0fdf4]">
          Welcome back
        </h2>
        <p className="text-sm text-[#86efac] opacity-80 mb-6 md:mb-8">
          Sign in to your BoardWise account
        </p>

        <Suspense fallback={<div style={{ height: 240, background: 'rgba(255,255,255,0.04)', borderRadius: 12 }} />}>
          <LoginForm />
        </Suspense>

        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 28, color: 'rgba(134,239,172,0.45)' }}>
          No account?{' '}
          <Link href="/register" style={{ color: '#22c55e', fontWeight: 600, textDecoration: 'none' }}>
            Sign up free
          </Link>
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