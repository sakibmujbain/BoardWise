import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  trend?: number;
  className?: string;
}

export function StatCard({ label, value, sub, trend, className }: StatCardProps) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-5 space-y-1', className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
      {(sub !== undefined || trend !== undefined) && (
        <div className="flex items-center gap-2">
          {trend !== undefined && trend !== 0 && (
            <span
              className={cn(
                'text-xs font-medium',
                trend > 0 ? 'text-win' : 'text-loss',
              )}
            >
              {trend > 0 ? '+' : ''}{trend}
            </span>
          )}
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
      )}
    </div>
  );
}
