import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@chess/shared';
import { getRedis } from './redis';

let _syncQueue: Queue | null = null;

export function getSyncQueue(): Queue {
  if (!_syncQueue) {
    _syncQueue = new Queue(QUEUE_NAMES.SYNC, { connection: getRedis() });
  }
  return _syncQueue;
}
