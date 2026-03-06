import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Database = ReturnType<typeof drizzle<typeof schema>>;

let _db: Database | null = null;

function getDb(): Database {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Make sure your .env is loaded before importing @chess/db.');
  _db = drizzle(postgres(url), { schema });
  return _db;
}

// Proxy preserves the `import { db } from '@chess/db'` API everywhere,
// but defers the actual connection until first use (after dotenv loads).
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    return (getDb() as unknown as Record<string | symbol, unknown>)[prop];
  },
});
