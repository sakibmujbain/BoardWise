import { z } from 'zod';

// ─── Account ───

export const attachChessAccountSchema = z.object({
  username: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid Chess.com username'),
  platform: z.enum(['chesscom']).default('chesscom'),
});

export type AttachChessAccountInput = z.infer<typeof attachChessAccountSchema>;

// ─── Sync ───

export const syncStatusResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['pending', 'running', 'completed', 'failed']),
  startedAt: z.string().datetime().nullable(),
  finishedAt: z.string().datetime().nullable(),
  fetchedGames: z.number(),
  newGames: z.number(),
  error: z.string().nullable(),
});

export type SyncStatusResponse = z.infer<typeof syncStatusResponseSchema>;

// ─── Dashboard ───

export const dashboardOverviewSchema = z.object({
  ratings: z.record(z.string(), z.number()),
  totalGames: z.number(),
  recentForm: z.object({
    wins: z.number(),
    draws: z.number(),
    losses: z.number(),
  }),
  winRate: z.number(),
  ratingDelta: z.number(),
});

export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;

// ─── Game Recap ───

export const turningPointSchema = z.object({
  ply: z.number(),
  fen: z.string(),
  evalBeforeCp: z.number(),
  evalAfterCp: z.number(),
  swingCp: z.number(),
  playedMoveUci: z.string(),
  bestMoveUci: z.string(),
  bestLinePv: z.string().nullable(),
  category: z.string().nullable(),
});

export type TurningPoint = z.infer<typeof turningPointSchema>;

export const gameRecapSchema = z.object({
  gameId: z.string().uuid(),
  opening: z.string(),
  result: z.enum(['win', 'draw', 'loss']),
  summary: z.string(),
  turningPoints: z.array(turningPointSchema),
  lessons: z.array(z.string()),
  accuracyLike: z.number().nullable(),
});

export type GameRecap = z.infer<typeof gameRecapSchema>;

// ─── Groups ───

export const createGroupSchema = z.object({
  name: z.string().min(1).max(255),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const addGroupMemberSchema = z.object({
  username: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9_-]+$/),
  platform: z.enum(['chesscom']).default('chesscom'),
});

export type AddGroupMemberInput = z.infer<typeof addGroupMemberSchema>;

export const leaderboardEntrySchema = z.object({
  username: z.string(),
  gamesPlayed: z.number(),
  ratingDeltaBullet: z.number(),
  ratingDeltaBlitz: z.number(),
  ratingDeltaRapid: z.number(),
});

export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

// ─── Analysis ───

export const analyzeGameSchema = z.object({
  mode: z.enum(['fast', 'deep']).default('fast'),
});

export type AnalyzeGameInput = z.infer<typeof analyzeGameSchema>;

// ─── Paginated Response ───

export const paginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    total: z.number(),
    page: z.number(),
    pageSize: z.number(),
    totalPages: z.number(),
  });

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
