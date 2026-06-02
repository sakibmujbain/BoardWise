import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@chess/shared';
import { createRedisConnection } from './redis';

export const syncQueue = new Queue(QUEUE_NAMES.SYNC, { connection: createRedisConnection() });
export const analysisQueue = new Queue(QUEUE_NAMES.ANALYSIS, { connection: createRedisConnection() });
export const opponentQueue = new Queue(QUEUE_NAMES.OPPONENT, { connection: createRedisConnection() });
export const aggQueue = new Queue(QUEUE_NAMES.AGGREGATION, { connection: createRedisConnection() });
export const heartbeatQueue = new Queue(QUEUE_NAMES.HEARTBEAT, { connection: createRedisConnection() });

export interface SyncUserJobData {
  userId: string;
  username: string;
}

export interface SyncHistoryJobData {
  userId: string;
  username: string;
}

export interface SyncGroupJobData {
  groupId: string;
}

export interface AnalyzeGameJobData {
  gameId: string;
  mode: 'fast' | 'deep';
}

export interface RebuildAggsUserJobData {
  userId: string;
  window?: string;
}

export interface RebuildAggsGroupJobData {
  groupId: string;
  weekStart: string;
}

export interface AnalyzeOpponentJobData {
  username: string;
  platform: string;
  requestedByUserId: string;
  gameCount: number;
}
