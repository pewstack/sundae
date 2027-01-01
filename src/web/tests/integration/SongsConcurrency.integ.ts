import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import type { PreferenceEdit } from '@sundae/app-songs/contracts';
import { changeSongs } from '@sundae/app-songs/queries';
import { createDbConnection } from '@sundae/libs/db';
import type { Database } from '@sundae/libs/db';
import { initializeSongs } from './SongsFixture';

const run = promisify(execFile);

// PGlite shares one backend. Use a private Unix socket so competing writes actually overlap.
async function withPostgres(exercise: (db: Database) => Promise<void>) {
  const installed = spawnSync('pg_config', ['--bindir'], { encoding: 'utf-8' }).stdout?.trim();
  const bin = ['', installed].find(
    (dir) => dir !== undefined && spawnSync(path.join(dir, 'initdb'), ['--version']).status === 0,
  );
  if (bin === undefined || process.getuid?.() === 0) {
    test.skip(true, 'Requires working local PostgreSQL server tools and an unprivileged user');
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
      await initializeSongs(async (sql) => await db.$client.query(sql));
      await exercise(db);
    } finally {
      await db.$client.end();
      await run(control, ['-D', folder, '-m', 'fast', 'stop']);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

test.describe('Songs preferences', () => {
  test('keeps both device edits when two transactions contend for the same row', async () => {
    await withPostgres(async (db) => {
      const save = async (edit: PreferenceEdit) =>
        await changeSongs({
          db,
          userId: 'reader',
          churchId: 'north',
          grants: { canEditLibrary: false, sharedCollections: 'read' },
          change: { type: 'preferences', edit },
        });
      await save({ setting: 'large', value: false });
      const blocker = await db.$client.connect();
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT * FROM song_preferences FOR UPDATE');
        const writes = Promise.all([
          save({ setting: 'large', value: true }),
          save({ setting: 'chords', value: false }),
        ]);
        try {
          await expect
            .poll(async () => {
              const waiting = await db.$client.query(
                "SELECT pid FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
              );
              return waiting.rowCount;
            })
            .toBe(2);
        } finally {
          await blocker.query('ROLLBACK');
          await writes;
        }
      } finally {
        blocker.release();
      }
      const result = await db.$client.query('SELECT preferences FROM song_preferences');
      expect(result.rows).toMatchObject([{ preferences: { large: true, chords: false } }]);
    });
  });
});
