// Runs `drizzle-kit migrate` while holding a Postgres advisory lock, so two
// containers starting at once serialize on the same lock instead of racing
// drizzle-kit against each other. The lock ID is arbitrary but fixed, since
// every instance must agree on it to serialize on the same lock.
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { Client } from 'pg';

const MIGRATION_LOCK_ID = 472_391_002;

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);

const result = spawnSync('npx', ['drizzle-kit', 'migrate'], { stdio: 'inherit' });

await client.query('select pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
await client.end();

process.exit(result.status ?? 1);
