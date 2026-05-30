import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  real,
  jsonb,
  pgEnum,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ─── Enums ───

export const timeClassEnum = pgEnum('time_class', ['bullet', 'blitz', 'rapid', 'daily']);
export const gameResultEnum = pgEnum('game_result', ['win', 'draw', 'loss']);
export const colorEnum = pgEnum('color', ['white', 'black']);
export const syncStatusEnum = pgEnum('sync_status', ['pending', 'running', 'completed', 'failed']);
export const analysisMode = pgEnum('analysis_mode', ['fast', 'deep']);
export const analysisJobStatus = pgEnum('analysis_job_status', [
  'queued',
  'running',
  'completed',
  'failed',
]);

// ─── Core Tables ───

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash'),
  name: varchar('name', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chessAccounts = pgTable(
  'chess_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 50 }).notNull().default('chesscom'),
    username: varchar('username', { length: 100 }).notNull(),
    lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chess_accounts_user_id_platform_idx').on(table.userId, table.platform),
    index('chess_accounts_user_id_idx').on(table.userId),
  ],
);

export const syncRuns = pgTable(
  'sync_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: syncStatusEnum('status').notNull().default('pending'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    fetchedGames: integer('fetched_games').notNull().default(0),
    newGames: integer('new_games').notNull().default(0),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sync_runs_user_id_idx').on(table.userId)],
);

export const games = pgTable(
  'games',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platformGameId: varchar('platform_game_id', { length: 255 }).notNull(),
    gameUrl: text('game_url'),
    endTime: timestamp('end_time', { withTimezone: true }).notNull(),
    timeClass: timeClassEnum('time_class').notNull(),
    timeControl: varchar('time_control', { length: 50 }),
    rated: boolean('rated').notNull().default(true),
    color: colorEnum('color').notNull(),
    result: gameResultEnum('result').notNull(),
    opponent: varchar('opponent', { length: 100 }).notNull(),
    playerRating: integer('player_rating').notNull(),
    opponentRating: integer('opponent_rating').notNull(),
    eco: varchar('eco', { length: 10 }),
    openingName: varchar('opening_name', { length: 255 }),
    pgn: text('pgn'),
    totalMoves: integer('total_moves'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('games_user_platform_game_idx').on(table.userId, table.platformGameId),
    index('games_user_end_time_idx').on(table.userId, table.endTime),
    index('games_user_time_class_idx').on(table.userId, table.timeClass),
    index('games_user_result_idx').on(table.userId, table.result),
    index('games_user_eco_idx').on(table.userId, table.eco),
  ],
);

// ─── Analysis Tables ───

export const analysisJobs = pgTable(
  'analysis_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    mode: analysisMode('mode').notNull(),
    status: analysisJobStatus('status').notNull().default('queued'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    error: text('error'),
  },
  (table) => [
    uniqueIndex('analysis_jobs_game_id_mode_idx').on(table.gameId, table.mode),
    index('analysis_jobs_status_idx').on(table.status),
  ],
);

export const analysisTurningPoints = pgTable(
  'analysis_turning_points',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    ply: integer('ply').notNull(),
    fen: text('fen').notNull(),
    evalBeforeCp: integer('eval_before_cp').notNull(),
    evalAfterCp: integer('eval_after_cp').notNull(),
    swingCp: integer('swing_cp').notNull(),
    playedMoveUci: varchar('played_move_uci', { length: 10 }).notNull(),
    bestMoveUci: varchar('best_move_uci', { length: 10 }).notNull(),
    bestLinePv: text('best_line_pv'),
    category: varchar('category', { length: 50 }),
  },
  (table) => [
    index('analysis_tp_game_id_idx').on(table.gameId),
    index('analysis_tp_swing_idx').on(table.gameId, table.swingCp),
  ],
);

export const analysisPositions = pgTable(
  'analysis_positions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    ply: integer('ply').notNull(),
    fen: text('fen').notNull(),
    movePlayed: varchar('move_played', { length: 10 }),
    evalCp: integer('eval_cp').notNull().default(0),
    isMate: boolean('is_mate').notNull().default(false),
    mateIn: integer('mate_in'),
    bestMoveUci: varchar('best_move_uci', { length: 10 }),
    bestLinePv: text('best_line_pv'),
    classification: varchar('classification', { length: 20 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('analysis_positions_game_ply_idx').on(table.gameId, table.ply),
    index('analysis_positions_game_id_idx').on(table.gameId),
  ],
);

export const analysisSummary = pgTable('analysis_summary', {
  gameId: uuid('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
  accuracyLike: real('accuracy_like'),
  keyLessons: jsonb('key_lessons').$type<string[]>().default([]),
  openingNote: text('opening_note'),
  endgameNote: text('endgame_note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ─── Groups & Leaderboards ───

export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerUserId: uuid('owner_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    platform: varchar('platform', { length: 50 }).notNull().default('chesscom'),
    username: varchar('username', { length: 100 }).notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_members_unique_idx').on(table.groupId, table.platform, table.username),
    index('group_members_group_id_idx').on(table.groupId),
  ],
);

export const aggGroupWeekly = pgTable(
  'agg_group_weekly',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    weekStart: timestamp('week_start', { withTimezone: true }).notNull(),
    username: varchar('username', { length: 100 }).notNull(),
    gamesPlayed: integer('games_played').notNull().default(0),
    ratingDeltaBullet: integer('rating_delta_bullet').default(0),
    ratingDeltaBlitz: integer('rating_delta_blitz').default(0),
    ratingDeltaRapid: integer('rating_delta_rapid').default(0),
  },
  (table) => [
    uniqueIndex('agg_group_weekly_unique_idx').on(table.groupId, table.weekStart, table.username),
    index('agg_group_weekly_group_week_idx').on(table.groupId, table.weekStart),
  ],
);

// ─── Relations ───

export const usersRelations = relations(users, ({ many }) => ({
  chessAccounts: many(chessAccounts),
  syncRuns: many(syncRuns),
  games: many(games),
  ownedGroups: many(groups),
}));

export const chessAccountsRelations = relations(chessAccounts, ({ one }) => ({
  user: one(users, { fields: [chessAccounts.userId], references: [users.id] }),
}));

export const syncRunsRelations = relations(syncRuns, ({ one }) => ({
  user: one(users, { fields: [syncRuns.userId], references: [users.id] }),
}));

export const gamesRelations = relations(games, ({ one, many }) => ({
  user: one(users, { fields: [games.userId], references: [users.id] }),
  analysisJobs: many(analysisJobs),
  turningPoints: many(analysisTurningPoints),
  positions: many(analysisPositions),
  analysisSummary: one(analysisSummary),
}));

export const analysisJobsRelations = relations(analysisJobs, ({ one }) => ({
  game: one(games, { fields: [analysisJobs.gameId], references: [games.id] }),
}));

export const analysisTurningPointsRelations = relations(analysisTurningPoints, ({ one }) => ({
  game: one(games, { fields: [analysisTurningPoints.gameId], references: [games.id] }),
}));

export const analysisSummaryRelations = relations(analysisSummary, ({ one }) => ({
  game: one(games, { fields: [analysisSummary.gameId], references: [games.id] }),
}));

export const analysisPositionsRelations = relations(analysisPositions, ({ one }) => ({
  game: one(games, { fields: [analysisPositions.gameId], references: [games.id] }),
}));

export const groupsRelations = relations(groups, ({ one, many }) => ({
  owner: one(users, { fields: [groups.ownerUserId], references: [users.id] }),
  members: many(groupMembers),
  weeklyAggs: many(aggGroupWeekly),
}));

export const groupMembersRelations = relations(groupMembers, ({ one }) => ({
  group: one(groups, { fields: [groupMembers.groupId], references: [groups.id] }),
}));

export const aggGroupWeeklyRelations = relations(aggGroupWeekly, ({ one }) => ({
  group: one(groups, { fields: [aggGroupWeekly.groupId], references: [groups.id] }),
}));

// ─── Opponent Analyzer (Phase 8) ───

export const opponentProfiles = pgTable(
  'opponent_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    platform: varchar('platform', { length: 50 }).notNull().default('chesscom'),
    username: varchar('username', { length: 100 }).notNull(),
    statSummary: jsonb('stat_summary'),
    gamesAnalyzed: integer('games_analyzed').notNull().default(0),
    lastStatAt: timestamp('last_stat_at', { withTimezone: true }),
    stockfishPatterns: jsonb('stockfish_patterns'),
    stockfishStatus: varchar('stockfish_status', { length: 20 }).notNull().default('none'),
    stockfishError: text('stockfish_error'),
    stockfishGamesAnalyzed: integer('stockfish_games_analyzed').notNull().default(0),
    lastStockfishAt: timestamp('last_stockfish_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('opponent_profiles_platform_username_idx').on(table.platform, table.username),
    index('opponent_profiles_username_idx').on(table.username),
    index('opponent_profiles_stockfish_status_idx').on(table.stockfishStatus),
  ],
);
