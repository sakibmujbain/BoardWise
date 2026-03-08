'use client';

import { useState } from 'react';
import { OPENING_LINES, OPENING_FAMILIES, getOpeningMoves, getVariationName, type OpeningLine } from '@/lib/opening-lines';
import { OpeningExplorer } from '@/components/learn/opening-explorer';
import { cn } from '@/lib/utils';

export default function LearnOpeningsPage() {
  const [selected, setSelected] = useState<OpeningLine | null>(null);
  const [variationIndex, setVariationIndex] = useState(0);
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [practiceMode, setPracticeMode] = useState(false);

  const filtered =
    familyFilter === 'all'
      ? OPENING_LINES
      : OPENING_LINES.filter((o) => o.family === familyFilter);

  // When changing opening, reset to first variation
  const handleSelectOpening = (op: OpeningLine) => {
    setSelected(op);
    setVariationIndex(0);
  };

  const hasVariations = selected?.variations && selected.variations.length > 0;
  const currentMoves = selected ? getOpeningMoves(selected, variationIndex) : [];
  const variationName = selected ? getVariationName(selected, variationIndex) : null;
  const openingForExplorer: OpeningLine | null = selected
    ? { ...selected, moves: currentMoves }
    : null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Opening Explorer</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Browse top openings and their main lines. Step through moves on the board or practice by playing the next move yourself.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Family:</span>
        <button
          type="button"
          onClick={() => setFamilyFilter('all')}
          className={cn(
            'px-2.5 py-1 text-xs rounded-lg border transition-colors',
            familyFilter === 'all'
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-card border-border hover:bg-secondary',
          )}
        >
          All
        </button>
        {OPENING_FAMILIES.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFamilyFilter(f)}
            className={cn(
              'px-2.5 py-1 text-xs rounded-lg border transition-colors',
              familyFilter === f
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card border-border hover:bg-secondary',
            )}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <aside className="lg:col-span-1 border border-border rounded-xl bg-card overflow-hidden">
          <div className="px-3 py-2 border-b border-border flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase">Openings</span>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={practiceMode}
                onChange={(e) => setPracticeMode(e.target.checked)}
                className="rounded border-border"
              />
              Practice mode
            </label>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {filtered.map((op) => (
              <li key={`${op.eco}-${op.name}`}>
                <button
                  type="button"
                  onClick={() => handleSelectOpening(op)}
                  className={cn(
                    'w-full text-left px-3 py-2.5 border-b border-border/50 hover:bg-secondary/50 transition-colors',
                    selected?.eco === op.eco && selected?.name === op.name
                      ? 'bg-primary/15 border-l-2 border-l-primary'
                      : '',
                  )}
                >
                  <span className="font-mono text-xs text-muted-foreground">{op.eco}</span>
                  <p className="font-medium text-sm text-foreground truncate">{op.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {op.family}
                    {op.variations && op.variations.length > 0 && (
                      <span className="ml-1"> · {op.variations.length} lines</span>
                    )}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <main className="lg:col-span-2">
          {openingForExplorer ? (
            <div className="border border-border rounded-xl bg-card p-4">
              {hasVariations && (
                <div className="mb-3">
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">Variation</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected!.variations!.map((v, i) => (
                      <button
                        key={v.name}
                        type="button"
                        onClick={() => setVariationIndex(i)}
                        className={cn(
                          'px-2.5 py-1 text-xs rounded-md border transition-colors',
                          variationIndex === i
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted/50 border-border hover:bg-muted text-foreground',
                        )}
                      >
                        {v.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <OpeningExplorer
                opening={openingForExplorer}
                practiceMode={practiceMode}
                variationName={variationName ?? undefined}
              />
            </div>
          ) : (
            <div className="border border-border rounded-xl bg-card p-10 text-center text-muted-foreground">
              <p className="text-lg font-medium text-foreground">Select an opening</p>
              <p className="text-sm mt-1">Choose an opening from the list to view its main line and explore interactively.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
