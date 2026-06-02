'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { resolveOpeningName } from '@/lib/eco-names';

interface OpeningStat {
  eco: string;
  opening_name: string;
  color: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  win_rate: number;
  avg_opponent_rating: number;
  avg_player_rating: number;
  first_played: string;
  last_played: string;
  recency_score: number;
  weighted_win_rate: number;
}

interface LeakStat {
  opening_name: string;
  eco: string;
  color: string;
  avg_swing_cp: number;
  avg_blunder_ply: number;
  analyzed_games: number;
  most_common_blunder_move: string | null;
}

interface OpeningsData {
  openings: OpeningStat[];
  leaks: LeakStat[];
}

// ── Browser-side cache ────────────────────────────────────────────────────────
const CACHE_TTL = 2 * 60 * 1000;
const openingsCache = new Map<string, { data: OpeningsData; fetchedAt: number }>();

const ECO_FAMILY: Record<string, string> = {
  A: 'Irregular / Flank',
  B: 'Semi-Open (1.e4)',
  C: 'Open (1.e4 e5)',
  D: 'Closed / Semi-Closed',
  E: 'Indian Defences',
};

function WdlBar({ wins, draws, losses }: { wins: number; draws: number; losses: number }) {
  const total = wins + draws + losses;
  if (!total) return null;
  const wp = (wins / total) * 100;
  const dp = (draws / total) * 100;
  const lp = (losses / total) * 100;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full">
      <div className="bg-win transition-all" style={{ width: `${wp}%` }} title={`${wins}W`} />
      <div className="bg-draw transition-all" style={{ width: `${dp}%` }} title={`${draws}D`} />
      <div className="bg-loss transition-all" style={{ width: `${lp}%` }} title={`${losses}L`} />
    </div>
  );
}

function OpeningRow({ op, leak }: { op: OpeningStat; leak?: LeakStat }) {
  const [expanded, setExpanded] = useState(false);
  const family = ECO_FAMILY[op.eco?.[0] ?? ''] ?? 'Unknown';
  const displayName = resolveOpeningName(op.eco, op.opening_name);

  const winRateColor =
    op.win_rate >= 55 ? 'text-green-600' :
    op.win_rate >= 45 ? 'text-yellow-600' :
    'text-red-500';

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left px-4 py-3 bg-card hover:bg-secondary/40 transition-colors"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs bg-secondary px-2 py-0.5 rounded text-muted-foreground shrink-0">
              {op.eco}
            </span>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate text-foreground">{displayName}</p>
                <p className="text-xs text-muted-foreground capitalize">{op.color} · {family}</p>
              </div>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right hidden sm:block">
              <p className={`text-sm font-bold ${winRateColor}`}>{op.win_rate}%</p>
              <p className="text-xs text-muted-foreground">{op.games} games</p>
            </div>
            <div className="w-20 hidden sm:block">
              <WdlBar wins={op.wins} draws={op.draws} losses={op.losses} />
              <p className="text-xs text-muted-foreground mt-1 text-center">
                {op.wins}W {op.draws}D {op.losses}L
              </p>
            </div>
            {leak && (
              <span className="text-xs bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-2 py-0.5 rounded font-medium">
                Leak ⚠
              </span>
            )}
            <span className="text-muted-foreground text-xs">{expanded ? '▲' : '▼'}</span>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border bg-card/50 px-4 py-4 space-y-4">
          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="bg-secondary/50 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Win rate (all-time)</p>
              <p className={`text-xl font-bold ${winRateColor}`}>{op.win_rate}%</p>
            </div>
            <div className="bg-secondary/50 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Win rate (recent)</p>
              <p className={`text-xl font-bold ${
                op.weighted_win_rate >= 55 ? 'text-green-600' :
                op.weighted_win_rate >= 45 ? 'text-yellow-600' : 'text-red-500'
              }`}>{op.weighted_win_rate}%</p>
            </div>
            <div className="bg-secondary/50 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Games</p>
              <p className="text-xl font-bold text-foreground">{op.games}</p>
            </div>
            <div className="bg-secondary/50 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Avg opp. rating</p>
              <p className="text-xl font-bold text-foreground">{op.avg_opponent_rating ?? '—'}</p>
            </div>
          </div>

          {/* WDL bar (full) */}
          <div>
            <p className="text-xs text-muted-foreground mb-1">Result breakdown</p>
            <WdlBar wins={op.wins} draws={op.draws} losses={op.losses} />
            <div className="flex gap-3 mt-1 text-xs text-muted-foreground">
              <span className="text-win font-medium">{op.wins} wins</span>
              <span className="text-draw font-medium">{op.draws} draws</span>
              <span className="text-loss font-medium">{op.losses} losses</span>
            </div>
          </div>

          {/* Leak finder */}
          {leak ? (
            <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3">
              <p className="text-sm font-semibold text-red-700 dark:text-red-400 mb-2">
                ⚠ Opening Leak Detected
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Avg eval drop</p>
                  <p className="font-bold text-red-600">{leak.avg_swing_cp} cp</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Avg blunder move</p>
                  <p className="font-bold">Move ~{Math.ceil((leak.avg_blunder_ply ?? 0) / 2)}</p>
                </div>
                {leak.most_common_blunder_move && (
                  <div>
                    <p className="text-xs text-muted-foreground">Most common mistake</p>
                    <p className="font-mono font-bold">{leak.most_common_blunder_move}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Games analyzed</p>
                  <p className="font-bold">{leak.analyzed_games}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                You tend to make significant mistakes early in this opening. Review key lines before playing it again.
              </p>
            </div>
          ) : (
            <div className="rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 p-3">
              <p className="text-sm text-green-700 dark:text-green-400">
                ✓ No early leaks detected in this opening
                {op.games < 5 ? ' (analyze more games to get better data)' : ''}
              </p>
            </div>
          )}

          {/* Fix pack */}
          <FixPack eco={op.eco} openingName={displayName} color={op.color} winRate={op.win_rate} />
        </div>
      )}
    </div>
  );
}

function FixPack({
  eco, openingName, color, winRate,
}: { eco: string; openingName: string; color: string; winRate: number }) {
  const family = eco?.[0] ?? '';

  const tips: string[] = [];

  if (winRate < 45) {
    tips.push(`Your win rate with this opening is low. Consider switching to a simpler line as ${color} or studying the key ideas more deeply.`);
  }

  if (['B', 'C'].includes(family) && color === 'black') {
    tips.push('As Black in open games, ensure you know how to handle early e4–e5 pawn thrusts and piece activity.');
  }
  if (['D', 'E'].includes(family) && color === 'black') {
    tips.push('In closed Indian structures, focus on pawn breaks (…c5, …e5) to free your position.');
  }
  if (color === 'white') {
    tips.push('As White, look for opportunities to convert your opening advantage into a middlegame plan before move 15.');
  }

  tips.push(`Study the 3 main theoretical lines of ${openingName} to avoid early surprises from opponents.`);

  return (
    <div className="rounded-lg bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 p-3">
      <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-400 mb-2">
        📦 Fix Pack — {openingName}
      </p>
      <ul className="space-y-1.5">
        {tips.map((tip, i) => (
          <li key={i} className="flex gap-2 text-xs text-gray-700 dark:text-gray-300">
            <span className="text-indigo-500 shrink-0 mt-0.5">{i + 1}.</span>
            {tip}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function OpeningsPage() {
  const [data, setData] = useState<OpeningsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [colorFilter, setColorFilter] = useState<'all' | 'white' | 'black'>('all');
  const [sortBy, setSortBy] = useState<'games' | 'win_rate' | 'losses' | 'recency'>('games');

  useEffect(() => {
    const color = colorFilter === 'all' ? '' : `&color=${colorFilter}`;
    const key = colorFilter;
    const cached = openingsCache.get(key);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
      setData(cached.data); setLoading(false); return;
    }
    setLoading(true);
    fetch(`/api/openings?minGames=1${color}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d); setLoading(false);
        openingsCache.set(key, { data: d, fetchedAt: Date.now() });
      })
      .catch(() => setLoading(false));
  }, [colorFilter]);

  const openings = data?.openings ?? [];
  const leakMap = new Map(
    (data?.leaks ?? []).map((l) => [`${l.eco}-${l.color}`, l])
  );

  const sorted = [...openings].sort((a, b) => {
    if (sortBy === 'games') return b.games - a.games;
    if (sortBy === 'win_rate') return b.win_rate - a.win_rate;
    if (sortBy === 'recency') return b.recency_score - a.recency_score;
    return b.losses - a.losses;
  });

  const _totalGames = openings.reduce((s, o) => s + o.games, 0);
  const leakCount = data?.leaks.length ?? 0;
  const bestOpening = [...openings].sort((a, b) => b.win_rate - a.win_rate)[0];
  const worstOpening = [...openings].sort((a, b) => a.win_rate - b.win_rate)[0];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Opening Doctor</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Your performance broken down by opening. Identify leaks and get fix packs.
        </p>
      </div>

      {/* Summary cards */}
      {!loading && openings.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground">Openings played</p>
            <p className="text-2xl font-bold text-foreground">{openings.length}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground">Leaks found</p>
            <p className={cn('text-2xl font-bold', leakCount > 0 ? 'text-red-500' : 'text-green-600')}>
              {leakCount}
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground">Best opening</p>
            <p className="text-sm font-bold text-green-600 truncate">
              {bestOpening ? resolveOpeningName(bestOpening.eco, bestOpening.opening_name) : '—'}
            </p>
            <p className="text-xs text-muted-foreground">{bestOpening?.win_rate ?? 0}% win rate</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground">Needs work</p>
            <p className="text-sm font-bold text-red-500 truncate">
              {worstOpening ? resolveOpeningName(worstOpening.eco, worstOpening.opening_name) : '—'}
            </p>
            <p className="text-xs text-muted-foreground">{worstOpening?.win_rate ?? 0}% win rate</p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-border overflow-hidden text-sm">
          {(['all', 'white', 'black'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setColorFilter(c)}
              className={cn(
                'px-3 py-1.5 capitalize transition-colors',
                colorFilter === c
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-secondary'
              )}
            >
              {c === 'all' ? 'All' : c === 'white' ? '⬜ White' : '⬛ Black'}
            </button>
          ))}
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="text-sm border border-border rounded-lg px-3 py-1.5 bg-card text-foreground"
        >
          <option value="games">Sort: Most played</option>
          <option value="win_rate">Sort: Best win rate</option>
          <option value="losses">Sort: Most losses</option>
          <option value="recency">Sort: Most recent</option>
        </select>
        {leakCount > 0 && (
          <span className="text-xs text-red-600 dark:text-red-400 font-medium">
            ⚠ {leakCount} opening{leakCount > 1 ? 's' : ''} with leaks
          </span>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center">
          <p className="text-lg font-medium text-foreground">No opening data yet</p>
          <p className="text-sm text-muted-foreground mt-1">
            Sync your Chess.com games first — you need at least 1 game with an ECO code.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {sorted.map((op) => (
            <OpeningRow
              key={`${op.eco}-${op.color}-${op.opening_name}`}
              op={op}
              leak={leakMap.get(`${op.eco}-${op.color}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
