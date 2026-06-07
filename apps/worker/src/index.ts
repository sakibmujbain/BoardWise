import 'dotenv/config';
import { runPoller, stopPoller } from './poller';

console.log('[worker] Starting BoardWise Worker (DB-polling mode, no Redis)...');

runPoller().catch((err) => {
  console.error('[worker] Fatal poller error:', err);
  process.exit(1);
});

function shutdown() {
  console.log('[worker] Shutting down...');
  stopPoller();
  // Give the current poll tick a moment to finish, then exit
  setTimeout(() => process.exit(0), 1000);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('[worker] Ready — polling Postgres for sync, analysis, and opponent jobs');
