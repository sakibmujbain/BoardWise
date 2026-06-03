'use client';

interface Props {
  player:   Record<string, number>;
  opponent: Record<string, number>;
  playerName:   string;
  opponentName: string;
}

const ROWS: Array<{ key: string; label: string; icon: string; color: string }> = [
  { key: 'brilliant',  label: 'Brilliant',  icon: '!!', color: '#06b6d4' },
  { key: 'great',      label: 'Great',      icon: '!',  color: '#3b82f6' },
  { key: 'best',       label: 'Best',       icon: '★',  color: '#22c55e' },
  { key: 'excellent',  label: 'Excellent',  icon: '✓',  color: '#84cc16' },
  { key: 'good',       label: 'Good',       icon: '·',  color: '#86efac' },
  { key: 'inaccuracy', label: 'Inaccuracy', icon: '?!', color: '#eab308' },
  { key: 'mistake',    label: 'Mistake',    icon: '?',  color: '#f97316' },
  { key: 'blunder',    label: 'Blunder',    icon: '??', color: '#ef4444' },
];

function Badge({ icon, color }: { icon: string; color: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 22, height: 22, borderRadius: '50%',
      background: `${color}22`, border: `1px solid ${color}55`,
      fontSize: 9, fontWeight: 900, color, flexShrink: 0,
    }}>
      {icon}
    </span>
  );
}

export function ClassificationTable({ player, opponent, playerName, opponentName }: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Header */}
      <div style={{ display: 'grid', gridTemplateColumns: '24px 1fr 40px 24px 40px', gap: 8, alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid rgba(134,239,172,0.1)' }}>
        <div />
        <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Move type</div>
        <div style={{ fontSize: 10, color: '#86efac', opacity: 0.55, textAlign: 'right', fontWeight: 700 }}>You</div>
        <div />
        <div style={{ fontSize: 10, color: '#86efac', opacity: 0.4, textAlign: 'right' }}>{opponentName.slice(0, 8)}</div>
      </div>

      {ROWS.map(({ key, label, icon, color }) => {
        const p = player[key]  ?? 0;
        const o = opponent[key] ?? 0;
        if (p === 0 && o === 0) return null;
        return (
          <div key={key} style={{ display: 'grid', gridTemplateColumns: '24px 1fr 40px 24px 40px', gap: 8, alignItems: 'center', padding: '5px 0' }}>
            <Badge icon={icon} color={color} />
            <span style={{ fontSize: 12, color: '#f0fdf4', opacity: 0.75 }}>{label}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: p > 0 ? color : '#86efac', opacity: p > 0 ? 1 : 0.25, textAlign: 'right' }}>
              {p}
            </span>
            <div />
            <span style={{ fontSize: 13, color: '#86efac', opacity: o > 0 ? 0.6 : 0.2, textAlign: 'right' }}>
              {o}
            </span>
          </div>
        );
      })}
    </div>
  );
}
