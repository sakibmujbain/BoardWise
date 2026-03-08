'use client';

const colors: Record<string, string> = { W: '#22c55e', D: '#eab308', L: '#ef4444' };
const labels: Record<string, string> = { W: 'Win', D: 'Draw', L: 'Loss' };

type ResultChar = 'W' | 'D' | 'L';

interface GameHistoryProps {
  /** Array of 'win'|'draw'|'loss' (API) or 'W'|'D'|'L' */
  games: ('win' | 'draw' | 'loss')[] | ResultChar[];
}

function toChar(r: string): ResultChar {
  if (r === 'win' || r === 'W') return 'W';
  if (r === 'draw' || r === 'D') return 'D';
  return 'L';
}

export function GameHistory({ games }: GameHistoryProps) {
  const chars = games.map(toChar);
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {chars.map((g, i) => (
        <div
          key={i}
          title={labels[g]}
          style={{
            width: 22,
            height: 22,
            borderRadius: 5,
            background: colors[g] + '22',
            border: `1px solid ${colors[g]}55`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 9,
            fontWeight: 700,
            color: colors[g],
            transition: 'transform 0.15s, box-shadow 0.15s',
            cursor: 'default',
          }}
          onMouseEnter={(e) => {
            const el = e.currentTarget;
            el.style.transform = 'scale(1.25)';
            el.style.boxShadow = `0 0 10px ${colors[g]}66`;
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget;
            el.style.transform = 'scale(1)';
            el.style.boxShadow = 'none';
          }}
        >
          {g}
        </div>
      ))}
    </div>
  );
}
