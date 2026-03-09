interface WdlBarProps {
  wins: number;
  draws: number;
  losses: number;
  showLabels?: boolean;
}

export function WdlBar({ wins, draws, losses, showLabels = true }: WdlBarProps) {
  const total = wins + draws + losses;
  if (total === 0) return (
    <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.06)' }} />
  );

  const wPct = (wins / total) * 100;
  const dPct = (draws / total) * 100;
  const lPct = (losses / total) * 100;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Bar */}
      <div style={{ display: 'flex', height: 10, width: '100%', borderRadius: 99, overflow: 'hidden', gap: 2 }}>
        <div style={{
          width: `${wPct}%`, borderRadius: '99px 0 0 99px',
          background: 'linear-gradient(90deg,#22c55e,#16a34a)',
          boxShadow: '0 0 8px rgba(34,197,94,0.4)',
          transition: 'width 0.6s ease',
        }} />
        <div style={{
          width: `${dPct}%`,
          background: '#eab308',
          opacity: 0.85,
          transition: 'width 0.6s ease',
        }} />
        <div style={{
          width: `${lPct}%`, borderRadius: '0 99px 99px 0',
          background: 'linear-gradient(90deg,#ef4444,#dc2626)',
          transition: 'width 0.6s ease',
        }} />
      </div>

      {showLabels && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#22c55e' }}>{wins}W</span>
          <span style={{ fontSize: 12, color: '#eab308', opacity: 0.8 }}>{draws}D</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#ef4444' }}>{losses}L</span>
        </div>
      )}
    </div>
  );
}