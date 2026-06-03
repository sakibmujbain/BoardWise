import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@chess/shared';
import { getRedis } from './redis';

let _syncQueue: Queue | null = null;
let _analysisQueue: Queue | null = null;

export function getSyncQueue(): Queue {
  if (!_syncQueue) {
    _syncQueue = new Queue(QUEUE_NAMES.SYNC, { connection: getRedis() });
  }
  return _syncQueue;
}

export function getAnalysisQueue(): Queue {
  if (!_analysisQueue) {
    _analysisQueue = new Queue(QUEUE_NAMES.ANALYSIS, { connection: getRedis() });
  }
  return _analysisQueue;
}
