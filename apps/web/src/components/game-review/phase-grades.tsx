'use client';

interface PhaseData {
  opening:    number | null;
  middlegame: number | null;
  endgame:    number | null;
}

interface Props {
  player:       PhaseData;
  opponent:     PhaseData;
  playerName:   string;
  opponentName: string;
}

function gradeIcon(pct: number | null): { icon: string; color: string; label: string } {
  if (pct === null) return { icon: '—', color: '#6b7280', label: 'No data' };
  if (pct >= 90)   return { icon: '!!', color: '#06b6d4', label: 'Brilliant' };
  if (pct >= 80)   return { icon: '★',  color: '#22c55e', label: 'Best' };
  if (pct >= 70)   return { icon: '✓',  color: '#84cc16', label: 'Excellent' };
  if (pct >= 55)   return { icon: '·',  color: '#eab308', label: 'Good' };
  if (pct >= 40)   return { icon: '?!', color: '#f97316', label: 'Inaccuracy' };
  return            { icon: '?',  color: '#ef4444', label: 'Mistake' };
}

function GradeCircle({ pct }: { pct: number | null }) {
  const { icon, color, label } = gradeIcon(pct);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{
        width: 36, height: 36, borderRadius: '50%',
        background: `${color}20`, border: `2px solid ${color}60`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, fontWeight: 900, color,
      }}>
        {icon}
      </div>
      <span style={{ fontSize: 10, color: '#86efac', opacity: 0.45 }}>
        {pct !== null ? `${pct}%` : label}
      </span>
    </div>
  );
}

const PHASES: Array<{ key: keyof PhaseData; label: string }> = [
  { key: 'opening',    label: 'Opening'    },
  { key: 'middlegame', label: 'Middlegame' },
  { key: 'endgame',    label: 'Endgame'    },
];

export function PhaseGrades({ player, opponent, playerName, opponentName }: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
        {PHASES.map(({ key, label }) => (
          <div key={key} style={{ fontSize: 10, fontWeight: 700, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {label}
          </div>
        ))}
      </div>

      {/* Player row */}
      <div>
        <div style={{ fontSize: 11, color: '#86efac', opacity: 0.5, marginBottom: 8 }}>{playerName}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {PHASES.map(({ key }) => <GradeCircle key={key} pct={player[key]} />)}
        </div>
      </div>

      <div style={{ height: 1, background: 'rgba(134,239,172,0.08)' }} />

      {/* Opponent row */}
      <div>
        <div style={{ fontSize: 11, color: '#86efac', opacity: 0.4, marginBottom: 8 }}>{opponentName}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {PHASES.map(({ key }) => <GradeCircle key={key} pct={opponent[key]} />)}
        </div>
      </div>
    </div>
  );
}
