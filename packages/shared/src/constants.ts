export const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily'] as const;
export type TimeClass = (typeof TIME_CLASSES)[number];

export const GAME_RESULTS = ['win', 'draw', 'loss'] as const;
export type GameResult = (typeof GAME_RESULTS)[number];

export const COLORS = ['white', 'black'] as const;
export type Color = (typeof COLORS)[number];

export const SYNC_STATUSES = ['pending', 'running', 'completed', 'failed'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

export const ANALYSIS_MODES = ['fast', 'deep'] as const;
export type AnalysisMode = (typeof ANALYSIS_MODES)[number];

export const ANALYSIS_JOB_STATUSES = ['queued', 'running', 'completed', 'failed'] as const;
export type AnalysisJobStatus = (typeof ANALYSIS_JOB_STATUSES)[number];

export const JOB_TYPES = {
  SYNC_USER: 'SYNC_USER',
  SYNC_GROUP: 'SYNC_GROUP',
  SYNC_HISTORY: 'SYNC_HISTORY',
  ANALYZE_GAME_FAST: 'ANALYZE_GAME_FAST',
  ANALYZE_GAME_DEEP: 'ANALYZE_GAME_DEEP',
  ANALYZE_OPPONENT: 'ANALYZE_OPPONENT',
  REBUILD_AGGS_USER: 'REBUILD_AGGS_USER',
  REBUILD_AGGS_GROUP: 'REBUILD_AGGS_GROUP',
  HEARTBEAT: 'HEARTBEAT',
} as const;
export type JobType = (typeof JOB_TYPES)[keyof typeof JOB_TYPES];

export const QUEUE_NAMES = {
  SYNC: 'sync-queue',
  ANALYSIS: 'analysis-queue',
  AGGREGATION: 'agg-queue',
  OPPONENT: 'opponent-queue',
  HEARTBEAT: 'heartbeat-queue',
} as const;

export const SESSION_GAP_MINUTES = 25;
export const TILT_LOSS_THRESHOLD = 2;
export const MAX_SESSION_MINUTES = 45;

export const PUBAPI_BASE_URL = 'https://api.chess.com/pub';
