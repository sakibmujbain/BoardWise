import { db, games, syncRuns, chessAccounts } from '@chess/db';
import { eq, and } from 'drizzle-orm';
import {
  CHESSCOM_RESULT_MAP,
  type ChesscomGame,
} from '@chess/shared';
import { chesscomClient } from '../lib/chesscom-client';
import { handleSyncHistory } from './sync-history';

// Archives fetched on first sync (most recent N months only).
const INITIAL_SYNC_MONTHS = 6;
import { createRedisConnection } from '../lib/redis';

async function invalidateUserCache(userId: string) {
  try {
    const redis = createRedisConnection();
    const prefixes = [
      `tilt:${userId}:`,
      `openings:${userId}:`,
      `dashboard:overview:${userId}:`,
      `dashboard:trends:${userId}:`,
      `dashboard:phases:${userId}:`,
      `dashboard:breakdowns:${userId}:`,
    ];
    for (const prefix of prefixes) {
      const keys = await redis.keys(`${prefix}*`);
      if (keys.length > 0) await redis.del(...keys);
    }
    await redis.quit();
  } catch {
    // non-critical
  }
}

export function parseChesscomGame(
  game: ChesscomGame,
  userId: string,
  linkedUsername: string,
): {
  userId: string;
  platformGameId: string;
  gameUrl: string;
  endTime: Date;
  timeClass: 'bullet' | 'blitz' | 'rapid' | 'daily';
  timeControl: string;
  rated: boolean;
  color: 'white' | 'black';
  result: 'win' | 'draw' | 'loss';
  opponent: string;
  playerRating: number;
  opponentRating: number;
  eco: string | null;
  openingName: string | null;
  pgn: string | null;
  totalMoves: number | null;
} | null {
  const usernameLower = linkedUsername.toLowerCase();
  const isWhite = game.white.username.toLowerCase() === usernameLower;
  const player = isWhite ? game.white : game.black;
  const opponent = isWhite ? game.black : game.white;

  const result = CHESSCOM_RESULT_MAP[player.result];
  if (!result) return null;

  const timeClass = game.time_class as 'bullet' | 'blitz' | 'rapid' | 'daily';
  if (!['bullet', 'blitz', 'rapid', 'daily'].includes(timeClass)) return null;

  let eco: string | null = null;
  let openingName: string | null = null;
  if (game.pgn) {
    const ecoMatch = game.pgn.match(/\[ECO\s+"([^"]+)"\]/);
    if (ecoMatch) eco = ecoMatch[1] ?? null;

    const openingMatch = game.pgn.match(/\[Opening\s+"([^"]+)"\]/);
    if (openingMatch) openingName = openingMatch[1] ?? null;

    // Fallback: derive name from ECOUrl slug (e.g. ".../Sicilian-Defense-2Nc3" → "Sicilian Defense")
    if (!openingName) {
      const ecoUrlMatch = game.pgn.match(/\[ECOUrl\s+"[^"]*\/([^"/]+)"\]/);
      if (ecoUrlMatch?.[1]) {
        openingName = ecoUrlMatch[1]
          .replace(/-\d.*$/, '')         // strip variation suffix like "-2Nc3"
          .replace(/-/g, ' ')            // hyphens → spaces
          .replace(/\b\w/g, (c) => c.toUpperCase()); // Title Case
      }
    }
  }

  let totalMoves: number | null = null;
  if (game.pgn) {
    const moveNumbers = game.pgn.match(/\d+\.\s/g);
    if (moveNumbers) totalMoves = moveNumbers.length;
  }

  return {
    userId,
    platformGameId: game.uuid || game.url,
    gameUrl: game.url,
    endTime: new Date(game.end_time * 1000),
    timeClass,
    timeControl: game.time_control,
    rated: game.rated,
    color: isWhite ? 'white' : 'black',
    result,
    opponent: opponent.username,
    playerRating: player.rating,
    opponentRating: opponent.rating,
    eco,
    openingName,
    pgn: game.pgn ?? null,
    totalMoves,
  };
}

/**
 * Process a sync run. The row in sync_runs is already claimed (status='running')
 * by the poller — this function updates that same row on completion/failure.
 */
export async function handleSyncUser(syncRunId: string, userId: string, username: string) {
  console.log(`[sync] Starting sync for user=${username}`);

  try {
    const [account] = await db
      .select()
      .from(chessAccounts)
      .where(and(eq(chessAccounts.userId, userId), eq(chessAccounts.platform, 'chesscom')))
      .limit(1);

    const lastSync = account?.lastSyncAt ?? null;
    const isFirstSync = !lastSync;

    const archives = await chesscomClient.getArchives(username);
    const archivesToFetch = filterArchives(archives, lastSync, isFirstSync);

    let totalFetched = 0;
    let totalNew = 0;

    for (let archiveIdx = 0; archiveIdx < archivesToFetch.length; archiveIdx++) {
      const archiveUrl = archivesToFetch[archiveIdx]!;

      const monthData = await chesscomClient.getMonthlyGames(archiveUrl);
      totalFetched += monthData.games.length;

      const parsedGames = monthData.games
        .map((g) => parseChesscomGame(g, userId, username))
        .filter((g): g is NonNullable<typeof g> => g !== null);

      for (const gameData of parsedGames) {
        const [inserted] = await db
          .insert(games)
          .values(gameData)
          .onConflictDoNothing({ target: [games.userId, games.platformGameId] })
          .returning({ id: games.id });

        if (inserted) totalNew++;
      }

      // Live progress for the frontend (reads fetched_games on the running row)
      await db.update(syncRuns).set({ fetchedGames: totalFetched }).where(eq(syncRuns.id, syncRunId));
    }

    await db
      .update(chessAccounts)
      .set({ lastSyncAt: new Date() })
      .where(and(eq(chessAccounts.userId, userId), eq(chessAccounts.platform, 'chesscom')));

    await db
      .update(syncRuns)
      .set({ status: 'completed', finishedAt: new Date(), fetchedGames: totalFetched, newGames: totalNew })
      .where(eq(syncRuns.id, syncRunId));

    console.log(`[sync] Completed for ${username}: ${totalFetched} fetched, ${totalNew} new`);
    if (totalNew > 0) await invalidateUserCache(userId);

    // On first sync: backfill older archives in the background (no analysis queued).
    // Runs within this worker process — doesn't block the poll loop's next tick
    // because we don't await it.
    if (isFirstSync) {
      handleSyncHistory(userId, username).catch((err) =>
        console.error('[sync] Historical backfill failed:', err instanceof Error ? err.message : err),
      );
    }

    return { fetched: totalFetched, new: totalNew };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    await db
      .update(syncRuns)
      .set({ status: 'failed', finishedAt: new Date(), error: message })
      .where(eq(syncRuns.id, syncRunId));
    throw err;
  }
}

function archiveMonth(url: string): string | null {
  const match = url.match(/\/(\d{4})\/(\d{2})$/);
  return match ? `${match[1]}/${match[2]}` : null;
}

function filterArchives(archives: string[], lastSync: Date | null, isFirstSync: boolean): string[] {
  if (isFirstSync) {
    // First-time link: only fetch the last INITIAL_SYNC_MONTHS months so the dashboard
    // is available within seconds. Older history is backfilled by SYNC_HISTORY job.
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - INITIAL_SYNC_MONTHS);
    const cutoffStr = `${cutoff.getFullYear()}/${String(cutoff.getMonth() + 1).padStart(2, '0')}`;
    return archives.filter((url) => {
      const month = archiveMonth(url);
      return month ? month >= cutoffStr : true;
    });
  }

  if (!lastSync) return archives;

  const syncMonth = `${lastSync.getFullYear()}/${String(lastSync.getMonth() + 1).padStart(2, '0')}`;
  return archives.filter((url) => {
    const month = archiveMonth(url);
    return month ? month >= syncMonth : true;
  });
}
