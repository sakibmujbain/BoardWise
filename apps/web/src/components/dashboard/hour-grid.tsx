'use client';

import { useState } from 'react';

export interface HourGridStat {
  hour: number;
  label: string;
  games: number;
  winRate: number;
}

function winColor(rate: number): string {
  if (rate >= 60) return '#22c55e';
  if (rate >= 50) return '#4ade80';
  if (rate >= 40) return '#eab308';
  if (rate >= 30) return '#f97316';
  return '#ef4444';
}

export function HourGrid({ stats }: { stats: HourGridStat[] }) {
  const [hovered, setHovered] = useState<HourGridStat | null>(null);

  const displayStats = stats.map((h) => ({
    ...h,
    displayLabel:
      h.hour === 0
        ? '12a'
        : h.hour < 12
          ? `${h.hour}a`
          : h.hour === 12
            ? '12p'
            : `${h.hour - 12}p`,
  }));

  return (
    <div className="min-w-0">
      <div className="overflow-x-auto pb-1 -mx-0.5">
        <div
          className="grid gap-1 sm:gap-2"
          style={{
            gridTemplateColumns: 'repeat(12, minmax(26px, 1fr))',
            minWidth: 320,
          }}
        >
        {[0, 12].map((offset) =>
          displayStats.slice(offset, offset + 12).map((h) => {
            const hasData = h.games >= 2;
            const col = hasData ? winColor(h.winRate) : 'rgba(255,255,255,0.06)';
            const isHot = h.winRate >= 58 && hasData;

            return (
              <div
                key={h.hour}
                onMouseEnter={() => setHovered(h)}
                onMouseLeave={() => setHovered(null)}
                className="h-10 sm:h-12 md:h-[52px]"
                style={{
                  borderRadius: 6,
                  cursor: 'default',
                  background: hasData ? `${col}18` : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${hasData ? `${col}35` : 'rgba(255,255,255,0.06)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  transition: 'all 0.15s',
                  boxShadow:
                    hovered?.hour === h.hour
                      ? `0 0 14px ${col}40, inset 0 1px 0 ${col}20`
                      : isHot
                        ? `0 0 8px ${col}25`
                        : 'none',
                  transform: hovered?.hour === h.hour ? 'scale(1.08)' : 'scale(1)',
                  position: 'relative',
                }}
              >
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    color: hasData ? col : 'rgba(255,255,255,0.2)',
                    fontFamily: 'system-ui',
                    opacity: hasData ? 0.7 : 1,
                  }}
                >
                  {h.displayLabel}
                </span>
                {hasData && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: col,
                      fontFamily: 'system-ui',
                    }}
                  >
                    {h.winRate}%
                  </span>
                )}
                {isHot && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 3,
                      right: 3,
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      background: '#22c55e',
                      boxShadow: '0 0 6px #22c55e',
                    }}
                  />
                )}
              </div>
            );
          }),
        )}
        </div>
      </div>

      {hovered && hovered.games >= 2 && (
        <div
          style={{
            marginTop: 10,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(4,8,5,0.97)',
            border: `1px solid ${winColor(hovered.winRate)}28`,
            display: 'flex',
            gap: 20,
            alignItems: 'center',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
          }}
        >
          <span
            style={{
              fontSize: 22,
              fontWeight: 900,
              color: winColor(hovered.winRate),
              fontFamily: 'Georgia, serif',
            }}
          >
            {String(hovered.hour).padStart(2, '0')}:00
          </span>
          <div style={{ display: 'flex', gap: 16 }}>
            <div>
              <div
                style={{
                  fontSize: 9,
                  color: '#86efac',
                  opacity: 0.5,
                  fontFamily: 'system-ui',
                }}
              >
                WIN RATE
              </div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  color: winColor(hovered.winRate),
                }}
              >
                {hovered.winRate}%
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 9,
                  color: '#86efac',
                  opacity: 0.5,
                  fontFamily: 'system-ui',
                }}
              >
                GAMES
              </div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  color: '#f0fdf4',
                }}
              >
                {hovered.games}
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          gap: 16,
          marginTop: 10,
          alignItems: 'center',
        }}
      >
        {[
          ['#ef4444', 'Danger (<40%)'],
          ['#eab308', 'Caution'],
          ['#22c55e', 'Peak (>58%)'],
        ].map(([c, l]) => (
          <div key={String(l)} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: c,
                boxShadow: `0 0 4px ${c}80`,
              }}
            />
            <span
              style={{
                fontSize: 10,
                color: '#86efac',
                opacity: 0.5,
                fontFamily: 'system-ui',
              }}
            >
              {l}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
