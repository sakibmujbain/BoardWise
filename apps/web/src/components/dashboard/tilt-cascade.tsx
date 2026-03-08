'use client';

interface TiltCascadeRow {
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

export function TiltCascade({ data }: { data: TiltCascadeRow[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {data.map((d) => {
        const col = winColor(d.winRate);
        const isDanger = d.winRate < 35;
        return (
          <div
            key={d.label}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '10px 16px',
              borderRadius: 12,
              background: isDanger ? 'rgba(15,4,4,0.6)' : 'rgba(255,255,255,0.02)',
              border: `1px solid ${isDanger ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.08)'}`,
              transition: 'all 0.15s',
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: '#86efac',
                opacity: 0.45,
                width: 80,
                fontFamily: 'system-ui',
              }}
            >
              {d.label}
            </div>
            <div
              style={{
                flex: 1,
                height: 8,
                background: 'rgba(255,255,255,0.06)',
                borderRadius: 99,
                position: 'relative',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${d.winRate}%`,
                  borderRadius: 99,
                  background: `linear-gradient(90deg, ${col}cc, ${col})`,
                  boxShadow: `0 0 8px ${col}60`,
                  transition: 'width 0.8s cubic-bezier(0.34,1.1,0.64,1)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: -3,
                  left: '50%',
                  width: 1,
                  height: 14,
                  background: 'rgba(255,255,255,0.2)',
                }}
              />
            </div>
            <div style={{ width: 44, textAlign: 'right' }}>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 800,
                  color: col,
                  fontFamily: 'system-ui',
                }}
              >
                {d.winRate}%
              </span>
            </div>
            <div
              style={{
                fontSize: 10,
                color: '#86efac',
                opacity: 0.35,
                width: 52,
                textAlign: 'right',
                fontFamily: 'system-ui',
              }}
            >
              {d.games}g
            </div>
            {isDanger && <span style={{ fontSize: 14 }}>⚠️</span>}
          </div>
        );
      })}
    </div>
  );
}
