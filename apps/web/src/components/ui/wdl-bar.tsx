interface WdlBarProps {
  wins: number;
  draws: number;
  losses: number;
  showLabels?: boolean;
}

export function WdlBar({ wins, draws, losses, showLabels = true }: WdlBarProps) {
  const total = wins + draws + losses;
  if (total === 0) return <div className="h-2 rounded-full bg-muted" />;

  const wPct = (wins / total) * 100;
  const dPct = (draws / total) * 100;
  const lPct = (losses / total) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full">
        <div style={{ width: `${wPct}%` }} className="bg-win" />
        <div style={{ width: `${dPct}%` }} className="bg-draw" />
        <div style={{ width: `${lPct}%` }} className="bg-loss" />
      </div>
      {showLabels && (
        <div className="flex justify-between text-xs text-muted-foreground">
          <span className="text-win font-medium">{wins}W</span>
          <span className="text-draw">{draws}D</span>
          <span className="text-loss font-medium">{losses}L</span>
        </div>
      )}
    </div>
  );
}
