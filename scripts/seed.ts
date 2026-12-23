/**
 * Populates a migrated database with a repeatable scenario: a sample editor
 * and a sample read-only account, their organization and church, and a bit of
 * data in whichever optional apps this deployment offers.
 *
 * Never wired into `db:migrate`, `build` or either Docker entrypoint, so
 * nothing runs this on its own — the `NODE_ENV` check below is a second guard
 * against pointing it at a production database by hand.
 */
import process from 'node:process';
import { sampleAccountPassword } from '@sundae/app-users/seed';
import { createDbConnection } from '@sundae/libs/db';
import { createLogger } from '@sundae/libs/logger';
import { createFileStorage } from '@sundae/libs/storage';
import { seedScenario } from './seed/Scenario';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed a production database. Point DATABASE_URL at a local one.');
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}

const db = createDbConnection({ connectionString: databaseUrl });
const logger = await createLogger({ level: 'info' });
const storage = createFileStorage({ directory: process.env.FILE_STORAGE_DIRECTORY ?? '.storage' });

const ids = await seedScenario({ db, logger, storage });

console.log(`Seeded: ${Object.keys(ids).join(', ')}`);
console.log(
  `Sign in as editor@sundae.sample or reader@sundae.sample, password "${sampleAccountPassword}".`,
);

await db.$client.end();
