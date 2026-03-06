import 'dotenv/config';
import { db } from './connection';
import { users } from './schema';

async function main() {
  console.log('Seeding database...');

  await db
    .insert(users)
    .values({
      email: 'dev@chess-insights.local',
      name: 'Dev User',
    })
    .onConflictDoNothing();

  console.log('Seeding complete.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
