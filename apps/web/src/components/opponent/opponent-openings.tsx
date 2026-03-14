'use client';

import { ShieldAlert, Swords, BookOpen, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface Opening {
  name: string;
  wins: number;
  losses: number;
  draws: number;
  total: number;
  winRate: number;
  asWhite: number;
  asBlack: number;
}

interface Props {
  weakOpenings: Opening[];
  strongOpenings: Opening[];
  allOpenings: Opening[];
}

function WinRateBar({ rate }: { rate: number }) {
  const color = rate >= 60 ? '#22c55e' : rate >= 45 ? '#eab308' : '#ef4444';
  return (
    <div style={{
      height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.06)',
      overflow: 'hidden', marginTop: 4,
    }}>
      <div style={{
        height: '100%', width: `${rate}%`,
        background: color, borderRadius: 99,
        transition: 'width 0.5s ease',
        boxShadow: `0 0 6px ${color}55`,
      }} />
    </div>
  );
}

function OpeningCard({ o, variant }: { o: Opening; variant: 'weak' | 'strong' }) {
  const isWeak = variant === 'weak';
  const color = isWeak ? '#ef4444' : '#22c55e';
  const bg = isWeak ? 'rgba(239,68,68,0.07)' : 'rgba(34,197,94,0.07)';
  const border = isWeak ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)';

  return (
    <div style={{
      background: bg, border: `1px solid ${border}`,
      borderRadius: 12, padding: '12px 14px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f0fdf4', marginBottom: 2 }}>
            {o.name}
          </div>
          <div style={{ fontSize: 11, color: '#86efac', opacity: 0.5 }}>
            {o.total} games · {o.wins}W {o.draws}D {o.losses}L
          </div>
          <WinRateBar rate={o.winRate} />
        </div>
        <div style={{
          fontSize: 20, fontWeight: 900, color, flexShrink: 0,
          fontFamily: 'Georgia, serif',
        }}>
          {o.winRate}%
        </div>
      </div>
      {isWeak && (
        <Link
          href={`/dashboard/learn?opening=${encodeURIComponent(o.name)}`}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            marginTop: 8, fontSize: 11, fontWeight: 600,
            color: '#ef4444', textDecoration: 'none',
            background: 'rgba(239,68,68,0.1)',
            padding: '4px 10px', borderRadius: 6,
            border: '1px solid rgba(239,68,68,0.2)',
          }}
        >
          <ExternalLink size={11} />
          Practice this line
        </Link>
      )}
    </div>
  );
}

export function OpponentOpenings({ weakOpenings, strongOpenings, allOpenings }: Props) {
  const sectionStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(34,197,94,0.15)',
    borderRadius: 16, padding: '20px 22px',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 10, fontWeight: 700, letterSpacing: '0.12em',
    textTransform: 'uppercase', marginBottom: 14,
    display: 'flex', alignItems: 'center', gap: 7,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Exploitable weaknesses */}
        <div style={sectionStyle}>
          <div style={{ ...labelStyle, color: '#ef4444' }}>
            <ShieldAlert size={14} />
            Exploitable Weaknesses
          </div>
          {weakOpenings.length === 0 ? (
            <p style={{ fontSize: 12, color: '#86efac', opacity: 0.4, fontStyle: 'italic' }}>
              No clear opening weaknesses found
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {weakOpenings.map((o) => (
                <OpeningCard key={o.name} o={o} variant="weak" />
              ))}
            </div>
          )}
        </div>

        {/* Strong openings to avoid */}
        <div style={sectionStyle}>
          <div style={{ ...labelStyle, color: '#22c55e' }}>
            <Swords size={14} />
            Avoid Playing Into
          </div>
          {strongOpenings.length === 0 ? (
            <p style={{ fontSize: 12, color: '#86efac', opacity: 0.4, fontStyle: 'italic' }}>
              No dominant openings detected
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {strongOpenings.map((o) => (
                <OpeningCard key={o.name} o={o} variant="strong" />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full repertoire table */}
      {allOpenings.length > 0 && (
        <div style={{ ...sectionStyle }}>
          <div style={{ ...labelStyle, color: '#86efac' }}>
            <BookOpen size={14} />
            Full Opening Repertoire
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(34,197,94,0.1)' }}>
                  {['Opening', 'Games', 'W/D/L', 'Win Rate', 'As White', 'As Black'].map((h) => (
                    <th key={h} style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 700, color: '#86efac', opacity: 0.5, whiteSpace: 'nowrap' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allOpenings.map((o) => {
                  const color = o.winRate >= 60 ? '#22c55e' : o.winRate >= 45 ? '#eab308' : '#ef4444';
                  return (
                    <tr key={o.name} style={{ borderBottom: '1px solid rgba(34,197,94,0.06)' }}>
                      <td style={{ padding: '8px 10px', color: '#f0fdf4', fontWeight: 500, maxWidth: 220 }}>
                        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {o.name}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', color: '#86efac', opacity: 0.7 }}>{o.total}</td>
                      <td style={{ padding: '8px 10px', color: '#86efac', opacity: 0.6, whiteSpace: 'nowrap' }}>
                        <span style={{ color: '#22c55e' }}>{o.wins}</span>
                        {' / '}
                        <span style={{ color: '#eab308' }}>{o.draws}</span>
                        {' / '}
                        <span style={{ color: '#ef4444' }}>{o.losses}</span>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span style={{ fontWeight: 700, color }}>{o.winRate}%</span>
                      </td>
                      <td style={{ padding: '8px 10px', color: '#86efac', opacity: 0.6 }}>{o.asWhite}</td>
                      <td style={{ padding: '8px 10px', color: '#86efac', opacity: 0.6 }}>{o.asBlack}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
