/**
 * Wipes every app's tables and reseeds the same sample scenario `scripts/seed.ts`
 * creates, so a public demo deployment resets to a clean, known state daily.
 *
 * Only ever intended for a deployment with `DEMO_MODE=true` — the check below
 * is the guard against running this against real data. Nothing in the stack
 * schedules it; see docs/self-hosting.md for a cron example.
 */
import process from 'node:process';
import * as churchesDb from '@sundae/app-churches/db';
import * as counterDb from '@sundae/app-counter/db';
import * as organizationsDb from '@sundae/app-organizations/db';
import * as plannerDb from '@sundae/app-planner/db';
import * as songsDb from '@sundae/app-songs/db';
import * as usersDb from '@sundae/app-users/db';
import { createDbConnection } from '@sundae/libs/db';
import { createLogger } from '@sundae/libs/logger';
import { createFileStorage } from '@sundae/libs/storage';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { seedScenario } from './seed/Scenario';

if (process.env.DEMO_MODE !== 'true') {
  throw new Error('Refusing to reset: only safe on a deployment with DEMO_MODE=true.');
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}

const db = createDbConnection({ connectionString: databaseUrl });

const tables: PgTable[] = Object.values({
  ...churchesDb,
  ...counterDb,
  ...organizationsDb,
  ...plannerDb,
  ...songsDb,
  ...usersDb,
}).filter((value) => is(value, PgTable));

const tableNames = tables.map((table) => `"${getTableName(table)}"`).join(', ');

await db.execute(sql.raw(`TRUNCATE TABLE ${tableNames} RESTART IDENTITY CASCADE`));

const logger = await createLogger({ level: 'info' });
const storage = createFileStorage({ directory: process.env.FILE_STORAGE_DIRECTORY ?? '.storage' });

await seedScenario({ db, logger, storage });

console.log('Demo data reset and reseeded.');

await db.$client.end();
