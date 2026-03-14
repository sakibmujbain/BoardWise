'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState, useCallback, Suspense } from 'react';
import { FilterBar } from '@/components/dashboard/filter-bar';
import { GamesTable } from '@/components/dashboard/games-table';
import { Loader2 } from 'lucide-react';

interface GamesResponse {
  items: Array<{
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
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function GamesContent() {
  const searchParams = useSearchParams();
  const _router = useRouter();
  const [data, setData] = useState<GamesResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchGames = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/games?${searchParams.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchGames();
  }, [fetchGames]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Games</h1>
        <p className="text-muted-foreground text-sm mt-1">Browse and filter your Chess.com games.</p>
      </div>

      <FilterBar />

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : data ? (
        <GamesTable
          games={data.items}
          total={data.total}
          page={data.page}
          pageSize={data.pageSize}
          totalPages={data.totalPages}
        />
      ) : null}
    </div>
  );
}

export default function GamesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <GamesContent />
    </Suspense>
  );
}
