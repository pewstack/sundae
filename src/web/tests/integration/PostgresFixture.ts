import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { createDbConnection } from '@sundae/libs/db';
import type { Database } from '@sundae/libs/db';

const run = promisify(execFile);

// PGlite shares one backend. Use a private Unix socket so competing writes actually overlap.
export async function withPostgres(exercise: (db: Database) => Promise<void>) {
  const installed = spawnSync('pg_config', ['--bindir'], { encoding: 'utf-8' }).stdout?.trim();
  const bin = ['', installed].find(
    (dir) =>
      dir !== undefined &&
      ['initdb', 'pg_ctl', 'postgres'].every(
        (tool) => spawnSync(path.join(dir, tool), ['--version']).status === 0,
      ),
  );
  if (bin === undefined || process.getuid?.() === 0) {
    const reason =
      'PostgreSQL tests require initdb, pg_ctl and postgres on PATH or in pg_config --bindir and an unprivileged user';
    if (test.info().project.metadata.requirePostgres) {
      throw new Error(reason);
    }
    test.skip(true, reason);
    return;
  }
  const folder = await mkdtemp('/tmp/sundae-postgres-');
  const control = path.join(bin, 'pg_ctl');
  try {
    await run(path.join(bin, 'initdb'), [
      '-D',
      folder,
      '-U',
      'postgres',
      '--no-sync',
      '--no-locale',
      '-E',
      'utf-8',
    ]);
    await run(control, [
      '-D',
      folder,
      '-l',
      path.join(folder, 'server.log'),
      '-o',
      `-h '' -k ${folder}`,
      'start',
    ]);
    const db = createDbConnection({
      connectionString: `postgresql://postgres@localhost/postgres?host=${encodeURIComponent(folder)}`,
      maxConnections: 4,
    });
    try {
      await exercise(db);
    } finally {
      await db.$client.end();
      await run(control, ['-D', folder, '-m', 'fast', 'stop']);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

export async function waitForBlockedQueries(db: Database, count: number) {
  await expect
    .poll(async () => {
      const waiting = await db.$client.query(
        "SELECT pid FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
      );
      return waiting.rowCount;
    })
    .toBe(count);
}
