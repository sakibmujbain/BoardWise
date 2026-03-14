'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useCallback } from 'react';

const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily'] as const;
const RESULTS      = ['win', 'draw', 'loss'] as const;
const COLORS       = ['white', 'black'] as const;

const resultColors: Record<(typeof RESULTS)[number], { active: string; glow: string }> = {
  win:  { active: '#22c55e', glow: 'rgba(34,197,94,0.25)'  },
  draw: { active: '#eab308', glow: 'rgba(234,179,8,0.25)'  },
  loss: { active: '#ef4444', glow: 'rgba(239,68,68,0.25)'  },
};

type PillProps = {
  label: string;
  active: boolean;
  onClick: () => void;
  activeColor?: string;
  activeGlow?: string;
};

function Pill({ label, active, onClick, activeColor = '#22c55e', activeGlow = 'rgba(34,197,94,0.2)' }: PillProps) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '4px 10px',
        borderRadius: 99,
        fontSize: 11,
        fontWeight: active ? 700 : 500,
        cursor: 'pointer',
        border: `1px solid ${active ? activeColor + '60' : 'rgba(34,197,94,0.15)'}`,
        background: active ? activeGlow : 'rgba(255,255,255,0.03)',
        color: active ? activeColor : '#86efac',
        opacity: active ? 1 : 0.65,
        transition: 'all 0.15s ease',
        backdropFilter: 'blur(12px)',
        fontFamily: 'inherit',
        letterSpacing: active ? '0.01em' : 0,
        boxShadow: active ? `0 0 12px ${activeGlow}` : 'none',
        textTransform: 'capitalize',
      }}
      onMouseEnter={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.opacity = '1';
          (e.currentTarget as HTMLElement).style.borderColor = 'rgba(34,197,94,0.3)';
          (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)';
        }
      }}
      onMouseLeave={e => {
        if (!active) {
          (e.currentTarget as HTMLElement).style.opacity = '0.65';
          (e.currentTarget as HTMLElement).style.borderColor = 'rgba(34,197,94,0.15)';
          (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
        }
      }}
    >
      {label}
    </button>
  );
}

export function FilterBar() {
  const router       = useRouter();
  const pathname     = usePathname();
  const searchParams = useSearchParams();

  const setFilter = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set(key, value);
      else params.delete(key);
      params.delete('page');
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams],
  );

  const activeTimeClass = searchParams.get('timeClass') || '';
  const activeResult    = searchParams.get('result')    || '';
  const activeColor     = searchParams.get('color')     || '';
  const hasFilters = activeTimeClass || activeResult || activeColor;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8 }}>

      {/* Compact label */}
      <span style={{ fontSize: 10, color: '#86efac', opacity: 0.4, letterSpacing: '0.08em', textTransform: 'uppercase', marginRight: 2 }}>
        Filter
      </span>

      {/* Separator */}
      <div style={{ width: 1, height: 16, background: 'rgba(34,197,94,0.15)' }} />

      {/* All */}
      <Pill
        label="All"
        active={!activeTimeClass}
        onClick={() => setFilter('timeClass', '')}
      />

      {/* Time classes */}
      {TIME_CLASSES.map(tc => (
        <Pill
          key={tc}
          label={tc.charAt(0).toUpperCase() + tc.slice(1)}
          active={activeTimeClass === tc}
          onClick={() => setFilter('timeClass', activeTimeClass === tc ? '' : tc)}
        />
      ))}

      <div style={{ width: 1, height: 16, background: 'rgba(34,197,94,0.15)' }} />

      {/* Results */}
      {RESULTS.map(r => (
        <Pill
          key={r}
          label={r.charAt(0).toUpperCase() + r.slice(1)}
          active={activeResult === r}
          onClick={() => setFilter('result', activeResult === r ? '' : r)}
          activeColor={resultColors[r].active}
          activeGlow={resultColors[r].glow}
        />
      ))}

      <div style={{ width: 1, height: 16, background: 'rgba(34,197,94,0.15)' }} />

      {/* Colors */}
      {COLORS.map(c => (
        <Pill
          key={c}
          label={c === 'white' ? '♙ White' : '♟ Black'}
          active={activeColor === c}
          onClick={() => setFilter('color', activeColor === c ? '' : c)}
        />
      ))}

      {/* Clear */}
      {hasFilters && (
        <>
          <div style={{ width: 1, height: 16, background: 'rgba(34,197,94,0.15)' }} />
          <button
            onClick={() => router.push(pathname)}
            style={{
              padding: '4px 10px', borderRadius: 99, fontSize: 11,
              background: 'transparent', border: '1px solid rgba(239,68,68,0.25)',
              color: '#ef4444', cursor: 'pointer', opacity: 0.7,
              transition: 'opacity 0.15s', fontFamily: 'inherit',
            }}
            onMouseEnter={e => ((e.currentTarget as HTMLElement).style.opacity = '1')}
            onMouseLeave={e => ((e.currentTarget as HTMLElement).style.opacity = '0.7')}
          >
            ✕ Clear
          </button>
        </>
      )}
    </div>
  );
}