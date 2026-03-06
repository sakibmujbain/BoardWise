'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  LayoutDashboard,
  Swords,
  TrendingUp,
  PieChart,
  BookOpen,
  Brain,
  MessageSquare,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}

const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/games', label: 'Games', icon: Swords },
  { href: '/dashboard/trends', label: 'Trends', icon: TrendingUp },
  { href: '/dashboard/breakdowns', label: 'Breakdowns', icon: PieChart },
  { href: '/dashboard/openings', label: 'Openings', icon: BookOpen },
  { href: '/dashboard/tilt', label: 'Tilt Coach', icon: Brain },
  { href: '/dashboard/recaps', label: 'Recaps', icon: MessageSquare },
  { href: '/dashboard/groups', label: 'Groups', icon: Users },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            item.href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.disabled ? '#' : item.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors min-h-[44px]',
                isActive
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                item.disabled && 'pointer-events-none opacity-40',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {item.label}
              {item.disabled && (
                <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                  Soon
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-border p-3">
        <button
          onClick={() => { signOut({ callbackUrl: '/login' }); onNavigate?.(); }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground min-h-[44px]"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          Sign out
        </button>
      </div>
    </>
  );
}

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile top bar */}
      <div className="fixed top-0 left-0 right-0 h-14 border-b border-border bg-card z-30 flex items-center gap-2 px-4 md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="p-2 -ml-2 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="h-7 w-7 rounded-md bg-primary flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-primary-foreground">BW</span>
        </div>
        <span className="font-semibold tracking-tight">BoardWise</span>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      {/* Sidebar: drawer on mobile, static on desktop */}
      <aside
        className={cn(
          'flex h-screen w-60 flex-col border-r border-border bg-card shrink-0',
          'fixed md:relative inset-y-0 left-0 z-50 md:z-auto transition-transform duration-200 ease-out',
          'pt-14 md:pt-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className="hidden md:flex h-14 items-center gap-2 border-b border-border px-4">
          <div className="h-7 w-7 rounded-md bg-primary flex items-center justify-center">
            <span className="text-xs font-bold text-primary-foreground">BW</span>
          </div>
          <span className="text-base font-semibold tracking-tight">BoardWise</span>
        </div>
        <NavContent onNavigate={() => setMobileOpen(false)} />
      </aside>
    </>
  );
}
