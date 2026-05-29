'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';

interface Game {
  id: string;
  endTime: string;
  timeClass: string;
  timeControl: string;
  rated: boolean;
  color: string;
  result: string;
  opponent: string;
  playerRating: number;
  opponentRating: number;
  eco: string | null;
  openingName: string | null;
  totalMoves: number | null;
}

interface GamesTableProps {
  games: Game[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const resultColors: Record<string, string> = {
  win: 'text-win',
  draw: 'text-draw',
  loss: 'text-loss',
};

const timeClassIcons: Record<string, string> = {
  bullet: '🔫',
  blitz: '⚡',
  rapid: '🕐',
  daily: '📅',
};

export function GamesTable({ games, total, page, totalPages }: GamesTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function goToPage(p: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(p));
    router.push(`${pathname}?${params.toString()}`);
  }

  if (games.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card p-12 text-center">
        <p className="text-lg font-medium text-foreground">No games found</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Sync your Chess.com games or adjust your filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mobile: cards */}
      <div className="md:hidden space-y-2">
        {games.map((game) => (
          <Link
            key={game.id}
            href={`/dashboard/games/${game.id}`}
            className="block rounded-xl border border-border bg-card p-4 hover:bg-secondary/30 transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground truncate">{game.opponent}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {timeClassIcons[game.timeClass] || ''} {game.timeClass}
                  {' · '}
                  {game.playerRating} vs {game.opponentRating}
                  {game.totalMoves != null && ` · ${game.totalMoves} moves`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    'inline-block h-5 w-5 rounded-full border border-border',
                    game.color === 'white' ? 'bg-white' : 'bg-zinc-800',
                  )}
                  title={game.color}
                />
                <span className={cn('font-semibold uppercase text-sm', resultColors[game.result])}>
                  {game.result}
                </span>
                <BookOpen className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2 truncate">
              {new Date(game.endTime).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: '2-digit',
              })}
              {game.openingName || game.eco ? ` · ${game.openingName || game.eco || '—'}` : ''}
            </p>
          </Link>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="border-b border-border bg-card">
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Date</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Type</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Color</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Opponent</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Rating</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Opening</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Moves</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Result</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Review</th>
            </tr>
          </thead>
          <tbody>
            {games.map((game) => (
              <tr
                key={game.id}
                className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors"
              >
                <td className="px-4 py-3 text-muted-foreground">
                  {new Date(game.endTime).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: '2-digit',
                  })}
                </td>
                <td className="px-4 py-3">
                  <span className="capitalize" title={game.timeControl}>
                    {timeClassIcons[game.timeClass] || ''} {game.timeClass}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'inline-block h-4 w-4 rounded-full border border-border',
                      game.color === 'white' ? 'bg-white' : 'bg-zinc-800',
                    )}
                    title={game.color}
                  />
                </td>
                <td className="px-4 py-3 font-medium">{game.opponent}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {game.playerRating}{' '}
                  <span className="text-xs">vs {game.opponentRating}</span>
                </td>
                <td className="px-4 py-3 text-muted-foreground max-w-48 truncate" title={game.openingName || ''}>
                  {game.eco && <span className="text-xs font-mono mr-1">{game.eco}</span>}
                  {game.openingName || '—'}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {game.totalMoves ?? '—'}
                </td>
                <td className="px-4 py-3">
                  <span className={cn('font-semibold uppercase text-xs', resultColors[game.result])}>
                    {game.result}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/dashboard/games/${game.id}`}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    <BookOpen className="h-3 w-3" />
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {total.toLocaleString()} game{total !== 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1}
            className="rounded-lg p-2 text-muted-foreground hover:bg-secondary disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-3 text-muted-foreground">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages}
            className="rounded-lg p-2 text-muted-foreground hover:bg-secondary disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
