import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  trend?: number;
  icon?: string;
  className?: string;
}

export function StatCard({ label, value, sub, trend, icon, className }: StatCardProps) {
  const isPositive = trend !== undefined && trend > 0;
  const isNegative = trend !== undefined && trend < 0;

  return (
    <div
      className={cn('rounded-2xl p-5 relative overflow-hidden transition-all duration-200 group cursor-default', className)}
      style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(34,197,94,0.15)',
        backdropFilter: 'blur(24px)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 4px 24px rgba(0,0,0,0.2)',
      }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLElement;
        el.style.background = 'rgba(255,255,255,0.06)';
        el.style.borderColor = 'rgba(34,197,94,0.28)';
        el.style.transform = 'translateY(-2px)';
        el.style.boxShadow = 'inset 0 1px 0 rgba(255,255,255,0.07), 0 8px 32px rgba(0,0,0,0.3)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLElement;
        el.style.background = 'rgba(255,255,255,0.04)';
        el.style.borderColor = 'rgba(34,197,94,0.15)';
        el.style.transform = 'translateY(0)';
        el.style.boxShadow = 'inset 0 1px 0 rgba(255,255,255,0.05), 0 4px 24px rgba(0,0,0,0.2)';
      }}
    >
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <p style={{
          fontSize: 10, fontWeight: 700, color: '#86efac',
          letterSpacing: '0.12em', textTransform: 'uppercase', opacity: 0.55, margin: 0,
        }}>
          {label}
        </p>
        {icon && (
          <span style={{ fontSize: 15, opacity: 0.5 }}>{icon}</span>
        )}
      </div>

      {/* Value */}
      <p style={{
        fontSize: 34, fontWeight: 900, letterSpacing: '-0.03em',
        color: '#f0fdf4', margin: '0 0 10px',
        fontFamily: 'Georgia, serif', lineHeight: 1,
      }}>
        {value}
      </p>

      {/* Sub / trend */}
      {(sub !== undefined || trend !== undefined) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {trend !== undefined && trend !== 0 && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
              color: isPositive ? '#22c55e' : '#ef4444',
              background: isPositive ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
              border: `1px solid ${isPositive ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
            }}>
              {isPositive ? '+' : ''}{trend}
            </span>
          )}
          {sub && (
            <p style={{ fontSize: 11, color: '#86efac', opacity: 0.5, margin: 0 }}>{sub}</p>
          )}
        </div>
      )}

      {/* Hover bottom accent */}
      <div
        className="group-hover:opacity-100"
        style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, height: 2,
          background: 'linear-gradient(90deg, transparent, #22c55e55, transparent)',
          opacity: 0, transition: 'opacity 0.2s',
        }}
      />
    </div>
  );
}