import { db, games, syncRuns, chessAccounts } from '@chess/db';
import { eq, and, sql } from 'drizzle-orm';
import {
  CHESSCOM_RESULT_MAP,
  type ChesscomGame,
} from '@chess/shared';
import { chesscomClient } from '../lib/chesscom-client';
import { handleSyncHistory } from './sync-history';

// Archives fetched on first sync (most recent N months only).
const INITIAL_SYNC_MONTHS = 6;
// How many recent un-analyzed games to auto-queue for Stockfish review after a
// sync. Bounded so the single free-tier engine isn't overwhelmed; the backlog
// is covered progressively across syncs. Populates Game Review, dashboard
// accuracy, opening leaks, and the blunder/weakness drill without the user
// having to open each game manually.
const AUTO_ANALYZE_COUNT = 12;
import { createRedisConnection } from '../lib/redis';

/**
 * Queue the N most recent games that have no analysis yet (and no existing job)
 * for the DB-polling worker to analyze. Best-effort — never blocks/fails a sync.
 */
async function queueRecentForAnalysis(userId: string): Promise<number> {
  try {
    const rows = await db.execute(sql`
      INSERT INTO analysis_jobs (id, game_id, mode, status)
      SELECT gen_random_uuid(), g.id, 'fast', 'queued'
      FROM games g
      LEFT JOIN analysis_summary asm ON asm.game_id = g.id
      LEFT JOIN analysis_jobs aj ON aj.game_id = g.id AND aj.mode = 'fast'
      WHERE g.user_id = ${userId}
        AND g.pgn IS NOT NULL
        AND asm.game_id IS NULL
        AND aj.id IS NULL
      ORDER BY g.end_time DESC
      LIMIT ${AUTO_ANALYZE_COUNT}
      ON CONFLICT (game_id, mode) DO NOTHING
      RETURNING game_id
    `);
    return (rows as unknown as unknown[]).length;
  } catch (err) {
    console.error('[sync] auto-analyze queue failed:', err instanceof Error ? err.message : err);
    return 0;
  }
}

// Bulk-insert chunk size. Each game row binds ~17 params; postgres caps a
// statement at 65534 bind params, so 500 rows stays far under the limit.
const INSERT_CHUNK_SIZE = 500;

/** Insert parsed games in bulk (chunked). Returns the number of new rows. */
export async function insertGamesBulk(
  parsedGames: NonNullable<ReturnType<typeof parseChesscomGame>>[],
): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < parsedGames.length; i += INSERT_CHUNK_SIZE) {
    const chunk = parsedGames.slice(i, i + INSERT_CHUNK_SIZE);
    const rows = await db
      .insert(games)
      .values(chunk)
      .onConflictDoNothing({ target: [games.userId, games.platformGameId] })
      .returning({ id: games.id });
    inserted += rows.length;
  }
  return inserted;
}

// Best-effort: clear the web app's cached dashboard slices so a sync's new games
// show immediately. Non-critical — caches carry a ~5-min TTL, so if the worker
// can't reach Redis (e.g. HF egress timeout) we just let them expire. Connection
// fails fast and never retries (see createRedisConnection), so this can't stall
// the sync or flood logs. Fire-and-forget at the call site.
async function invalidateUserCache(userId: string) {
  const redis = createRedisConnection();
  try {
    await redis.connect(); // lazyConnect — rejects fast on timeout, caught below
    const prefixes = [
      `tilt:${userId}:`,
      `openings:${userId}:`,
      `dashboard:overview:${userId}:`,
      `dashboard:trends:${userId}:`,
      `dashboard:phases:${userId}:`,
      `dashboard:breakdowns:${userId}:`,
    ];
    for (const prefix of prefixes) {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
        cursor = next;
        if (keys.length > 0) await redis.del(...keys);
      } while (cursor !== '0');
    }
  } catch {
    // Redis unreachable from the worker — non-critical (caches expire on TTL).
  } finally {
    redis.disconnect(); // kill the client immediately so it can't retry in the background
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

      totalNew += await insertGamesBulk(parsedGames);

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
    // Fire-and-forget: never let cache invalidation delay the sync or surface errors.
    if (totalNew > 0) void invalidateUserCache(userId);

    // Auto-queue a bounded batch of recent un-analyzed games for Stockfish review,
    // so drills / accuracy / opening leaks populate without opening each game.
    const queued = await queueRecentForAnalysis(userId);
    if (queued > 0) console.log(`[sync] Auto-queued ${queued} game(s) for analysis`);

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
