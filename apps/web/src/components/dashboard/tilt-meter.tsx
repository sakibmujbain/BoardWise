'use client';

interface TiltMeterProps {
  level?: number;
}

export function TiltMeter({ level = 42 }: TiltMeterProps) {
  const bars = 16;

  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 36 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const filled = (i / bars) * 100 < level;
        const h = 12 + (i / bars) * 24;
        const col =
          i < bars * 0.4 ? '#22c55e' : i < bars * 0.7 ? '#eab308' : '#ef4444';
        return (
          <div
            key={i}
            style={{
              width: 5,
              height: h,
              background: filled ? col : 'rgba(255,255,255,0.06)',
              borderRadius: 2,
              boxShadow: filled ? `0 0 6px ${col}66` : 'none',
              transition: 'all 0.5s ease',
            }}
          />
        );
      })}
    </div>
  );
}
