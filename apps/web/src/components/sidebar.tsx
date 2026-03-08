'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import {
  LayoutDashboard, Swords, TrendingUp, PieChart,
  BookOpen, Brain, MessageSquare, Users, Settings, LogOut, Menu, X, GraduationCap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  disabled?: boolean;
}

const navItems: NavItem[] = [
  { href: '/dashboard',            label: 'Overview',   icon: LayoutDashboard },
  { href: '/dashboard/games',      label: 'Games',      icon: Swords },
  { href: '/dashboard/trends',     label: 'Trends',     icon: TrendingUp },
  { href: '/dashboard/breakdowns', label: 'Breakdowns', icon: PieChart },
  { href: '/dashboard/openings',   label: 'Openings',   icon: BookOpen },
  { href: '/dashboard/learn',      label: 'Learn',       icon: GraduationCap },
  { href: '/dashboard/tilt',       label: 'Tilt Coach', icon: Brain },
  { href: '/dashboard/recaps',     label: 'Recaps',     icon: MessageSquare },
  { href: '/dashboard/groups',     label: 'Groups',     icon: Users },
  { href: '/settings',             label: 'Settings',   icon: Settings },
];

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [badgeRating, setBadgeRating] = useState<{ best: number; label: string } | null>(null);

  useEffect(() => {
    fetch('/api/dashboard/overview')
      .then((r) => r.json())
      .then((d) => {
        if (!d?.ratings) return;
        const entries = Object.entries(d.ratings).filter(([, v]) => v != null) as [string, number][];
        if (entries.length === 0) return;
        const best = entries.sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
        if (!best) return;
        const labels: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' };
        setBadgeRating({ best: best[1], label: labels[best[0]] ?? best[0] });
      })
      .catch(() => {});
  }, []);

  return (
    <>
      {/* User badge — prototype style */}
      <div
        style={{
          margin: '14px 14px 6px',
          padding: '12px 14px',
          borderRadius: 14,
          background: 'rgba(34,197,94,0.06)',
          border: '1px solid rgba(34,197,94,0.14)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            flexShrink: 0,
            background: 'linear-gradient(135deg, #1a2e1f, #0d1f12)',
            border: '2px solid rgba(34,197,94,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 15,
            color: '#86efac',
            fontWeight: 700,
          }}
        >
          {(session?.user?.name ?? session?.user?.email ?? 'P').charAt(0).toUpperCase()}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: '#f0fdf4',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {session?.user?.name ?? 'Player'}
          </div>
          <div style={{ fontSize: 10, color: '#22c55e', fontFamily: 'system-ui', opacity: 0.8 }}>
            {badgeRating ? `⚡ ${badgeRating.best} ${badgeRating.label}` : 'Sync to see rating'}
          </div>
        </div>
        {badgeRating && (
          <div
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#22c55e',
              boxShadow: '0 0 8px #22c55e',
              flexShrink: 0,
            }}
          />
        )}
      </div>

      {/* Section label */}
      <div
        style={{
          padding: '12px 22px 6px',
          fontSize: 9,
          color: '#86efac',
          opacity: 0.3,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          fontFamily: 'system-ui',
          fontWeight: 700,
        }}
      >
        Navigation
      </div>

      <nav style={{ flex: 1, padding: '4px 12px', display: 'flex', flexDirection: 'column', gap: 3, overflowY: 'auto' }}>
        {navItems.map((item) => {
          const isActive = item.href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.disabled ? '#' : item.href}
              onClick={onNavigate}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '11px 14px', borderRadius: 13, textDecoration: 'none',
                fontSize: 13.5, fontWeight: isActive ? 700 : 400,
                color: isActive ? '#22c55e' : '#86efac',
                opacity: item.disabled ? 0.3 : isActive ? 1 : 0.55,
                background: isActive ? 'rgba(34,197,94,0.1)' : 'transparent',
                border: `1px solid ${isActive ? 'rgba(34,197,94,0.24)' : 'transparent'}`,
                transition: 'all 0.15s',
                pointerEvents: item.disabled ? 'none' : 'auto',
              }}
              onMouseEnter={e => {
                if (!isActive && !item.disabled) {
                  const el = e.currentTarget as HTMLElement;
                  el.style.opacity = '1';
                  el.style.background = 'rgba(255,255,255,0.04)';
                  el.style.borderColor = 'rgba(34,197,94,0.14)';
                  el.style.color = '#f0fdf4';
                }
              }}
              onMouseLeave={e => {
                if (!isActive) {
                  const el = e.currentTarget as HTMLElement;
                  el.style.opacity = '0.55';
                  el.style.background = 'transparent';
                  el.style.borderColor = 'transparent';
                  el.style.color = '#86efac';
                }
              }}
            >
              <span style={{ fontSize: 17, width: 22, textAlign: 'center', flexShrink: 0 }}>
                <Icon className={cn('shrink-0', isActive ? 'text-primary' : '')}
                  style={{ width: 16, height: 16, color: isActive ? '#22c55e' : 'inherit', display: 'inline-block', verticalAlign: 'middle' }} />
              </span>
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.disabled && (
                <span style={{ fontSize: 9, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Soon
                </span>
              )}
              {isActive && (
                <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 8px #22c55e', flexShrink: 0 }} />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom section — prototype style */}
      <div style={{ padding: '10px 12px 14px', borderTop: '1px solid rgba(34,197,94,0.08)', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Link
          href="/settings"
          onClick={onNavigate}
          style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px',
            borderRadius: 13, cursor: 'pointer', fontSize: 13.5, color: '#86efac',
            opacity: 0.45, transition: 'all 0.15s', border: '1px solid transparent', textDecoration: 'none',
          }}
          onMouseEnter={e => {
            const el = e.currentTarget;
            el.style.opacity = '1';
            el.style.background = 'rgba(255,255,255,0.04)';
            el.style.borderColor = 'rgba(34,197,94,0.12)';
            el.style.color = '#f0fdf4';
          }}
          onMouseLeave={e => {
            const el = e.currentTarget;
            el.style.opacity = '0.45';
            el.style.background = 'transparent';
            el.style.borderColor = 'transparent';
            el.style.color = '#86efac';
          }}
        >
          <span style={{ fontSize: 17, width: 22, textAlign: 'center' }}>⚙</span>
          <span>Settings</span>
        </Link>
      {/* Sign out */}
      <button
          onClick={() => { signOut({ callbackUrl: '/login' }); onNavigate?.(); }}
          style={{
            display: 'flex', width: '100%', alignItems: 'center', gap: 12,
            padding: '11px 14px', borderRadius: 13, fontSize: 13.5,
            color: '#86efac', opacity: 0.45, background: 'transparent',
            border: '1px solid transparent', cursor: 'pointer',
            transition: 'all 0.15s', fontFamily: 'inherit',
          }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLElement;
            el.style.opacity = '1';
            el.style.color = '#ef4444';
            el.style.background = 'rgba(239,68,68,0.07)';
            el.style.borderColor = 'rgba(239,68,68,0.18)';
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLElement;
            el.style.opacity = '0.45';
            el.style.color = '#86efac';
            el.style.background = 'transparent';
            el.style.borderColor = 'transparent';
          }}
        >
          <span style={{ fontSize: 17, width: 22, textAlign: 'center' }}>⎋</span>
          Sign out
        </button>
      </div>
    </>
  );
}

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarStyle: React.CSSProperties = {
    display: 'flex', height: '100vh', width: 260,
    flexDirection: 'column', flexShrink: 0,
    background: 'rgba(4,7,5,0.97)',
    borderRight: '1px solid rgba(34,197,94,0.1)',
    backdropFilter: 'blur(24px)',
  };

  return (
    <>
      {/* Mobile top bar */}
      <div
        className="fixed top-0 left-0 right-0 h-14 z-30 flex items-center gap-3 px-4 md:hidden"
        style={{ background: 'rgba(6,10,8,0.95)', borderBottom: '1px solid rgba(34,197,94,0.1)', backdropFilter: 'blur(16px)' }}
      >
        <button type="button" onClick={() => setMobileOpen(o => !o)} style={{ padding: 8, color: '#86efac', background: 'none', border: 'none', cursor: 'pointer' }}>
          {mobileOpen ? <X style={{ width: 20, height: 20 }} /> : <Menu style={{ width: 20, height: 20 }} />}
        </button>
        <LogoMark />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={cn(
          'fixed md:relative inset-y-0 left-0 z-50 md:z-auto',
          'transition-transform duration-200 ease-out',
          'pt-14 md:pt-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
        style={sidebarStyle}
      >
        {/* Logo — desktop only, prototype style */}
        <div
          className="hidden md:flex"
          style={{
            height: 72, alignItems: 'center', gap: 12, padding: '0 22px',
            borderBottom: '1px solid rgba(34,197,94,0.1)',
          }}
        >
          <LogoMark />
        </div>

        <NavContent onNavigate={() => setMobileOpen(false)} />
      </aside>
    </>
  );
}

function LogoMark() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{
        width: 38, height: 38, borderRadius: 12, flexShrink: 0,
        background: 'linear-gradient(135deg,#22c55e,#16a34a)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 21, boxShadow: '0 0 20px rgba(34,197,94,0.45)',
      }}>♟</div>
      <div>
        <span style={{ fontWeight: 900, fontSize: 18, letterSpacing: '-0.025em', display: 'block', lineHeight: 1.1, color: '#f0fdf4' }}>
          <span style={{ color: '#22c55e' }}>Board</span>Wise
        </span>
        <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4, letterSpacing: '0.08em', fontFamily: 'system-ui' }}>
          CHESS ANALYTICS
        </span>
      </div>
    </div>
  );
}