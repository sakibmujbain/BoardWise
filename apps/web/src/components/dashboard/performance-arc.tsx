'use client';

interface PerformanceArcProps {
  score?: number;
}

export function PerformanceArc({ score = 67 }: PerformanceArcProps) {
  const r = 54;
  const cx = 70;
  const cy = 70;
  const circ = Math.PI * r;
  const filled = (score / 100) * circ;

  return (
    <svg width="140" height="80" viewBox="0 0 140 80">
      <defs>
        <linearGradient id="arcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="40%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#22c55e" />
        </linearGradient>
        <filter id="arcGlow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="rgba(34,197,94,0.1)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="url(#arcGrad)"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        filter="url(#arcGlow)"
        style={{ transition: 'stroke-dasharray 1.2s cubic-bezier(0.34,1.56,0.64,1)' }}
      />
      <circle
        cx={cx + r * Math.cos(Math.PI - (score / 100) * Math.PI)}
        cy={cy - r * Math.sin((score / 100) * Math.PI)}
        r="5"
        fill="#22c55e"
        style={{ filter: 'drop-shadow(0 0 6px #22c55e)' }}
      />
    </svg>
  );
}
