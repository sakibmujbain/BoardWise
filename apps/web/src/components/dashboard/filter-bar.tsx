'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useCallback } from 'react';

const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily'] as const;
const RESULTS = ['win', 'draw', 'loss'] as const;
const COLORS = ['white', 'black'] as const;

export function FilterBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setFilter = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete('page');
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams],
  );

  const activeTimeClass = searchParams.get('timeClass') || '';
  const activeResult = searchParams.get('result') || '';
  const activeColor = searchParams.get('color') || '';

  const hasFilters = activeTimeClass || activeResult || activeColor;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Time class */}
      <div className="flex rounded-lg border border-border overflow-hidden">
        <button
          onClick={() => setFilter('timeClass', '')}
          className={`px-3 py-1.5 text-xs font-medium transition-colors ${
            !activeTimeClass ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-secondary'
          }`}
        >
          All
        </button>
        {TIME_CLASSES.map((tc) => (
          <button
            key={tc}
            onClick={() => setFilter('timeClass', activeTimeClass === tc ? '' : tc)}
            className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors border-l border-border ${
              activeTimeClass === tc
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground hover:bg-secondary'
            }`}
          >
            {tc}
          </button>
        ))}
      </div>

      {/* Result */}
      <div className="flex rounded-lg border border-border overflow-hidden">
        {RESULTS.map((r) => (
          <button
            key={r}
            onClick={() => setFilter('result', activeResult === r ? '' : r)}
            className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${r !== 'win' ? 'border-l border-border' : ''} ${
              activeResult === r
                ? r === 'win'
                  ? 'bg-win text-background'
                  : r === 'draw'
                    ? 'bg-draw text-background'
                    : 'bg-loss text-white'
                : 'bg-card text-muted-foreground hover:bg-secondary'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Color */}
      <div className="flex rounded-lg border border-border overflow-hidden">
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setFilter('color', activeColor === c ? '' : c)}
            className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${c !== 'white' ? 'border-l border-border' : ''} ${
              activeColor === c
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground hover:bg-secondary'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {hasFilters && (
        <button
          onClick={() => router.push(pathname)}
          className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          Clear all
        </button>
      )}
    </div>
  );
}
