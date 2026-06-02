import { Job } from 'bullmq';
import { db, games } from '@chess/db';
import { chesscomClient } from '../lib/chesscom-client';
import { parseChesscomGame } from './sync-user';
import type { SyncHistoryJobData } from '../lib/queues';

// Must match INITIAL_SYNC_MONTHS in sync-user.ts
const INITIAL_SYNC_MONTHS = 6;

export async function handleSyncHistory(job: Job<SyncHistoryJobData>): Promise<void> {
  const { userId, username } = job.data;
  console.log(`[sync-history] Starting historical backfill for ${username}`);

  const archives = await chesscomClient.getArchives(username);

  // Only fetch archives OLDER than the initial sync window
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - INITIAL_SYNC_MONTHS);
  const cutoffStr = `${cutoff.getFullYear()}/${String(cutoff.getMonth() + 1).padStart(2, '0')}`;

  const historicalArchives = archives.filter((url) => {
    const match = url.match(/\/(\d{4})\/(\d{2})$/);
    if (!match) return false;
    const month = `${match[1]}/${match[2]}`;
    return month < cutoffStr;
  });

  if (historicalArchives.length === 0) {
    console.log(`[sync-history] No historical archives for ${username}`);
    return;
  }

  console.log(`[sync-history] Fetching ${historicalArchives.length} historical archives for ${username}`);

  let totalInserted = 0;

  for (let i = 0; i < historicalArchives.length; i++) {
    const archiveUrl = historicalArchives[i]!;
    await job.updateProgress({ archivesProcessed: i, archivesTotal: historicalArchives.length });

    try {
      const monthData = await chesscomClient.getMonthlyGames(archiveUrl);
      const parsedGames = monthData.games
        .map((g) => parseChesscomGame(g, userId, username))
        .filter((g): g is NonNullable<typeof g> => g !== null);

      for (const gameData of parsedGames) {
        const [inserted] = await db
          .insert(games)
          .values(gameData)
          .onConflictDoNothing({ target: [games.userId, games.platformGameId] })
          .returning({ id: games.id });

        if (inserted) totalInserted++;
      }
    } catch (err) {
      // One bad archive shouldn't abort the whole backfill
      console.warn(`[sync-history] Skipping archive ${archiveUrl}:`, err instanceof Error ? err.message : err);
    }
  }

  // Historical games are inserted with no analysis queued — they show up in the
  // games list and count toward stats, but have no accuracy scores until the user
  // opens a specific game for review (which triggers on-demand analysis).
  console.log(`[sync-history] Backfill complete for ${username}: ${totalInserted} historical games inserted`);
}
