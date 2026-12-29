import { expect, test } from '@playwright/test';
import type { PreferenceEdit } from '@sundae/app-songs/contracts';
import { changeSongs } from '@sundae/app-songs/queries';
import { waitForBlockedQueries, withPostgres } from './PostgresFixture';
import { initializeSongs } from './SongsFixture';

test.describe('Songs preferences', () => {
  test('keeps both device edits when two transactions contend for the same row', async () => {
    await withPostgres(async (db) => {
      await initializeSongs(async (sql) => await db.$client.query(sql));
      const save = async (edit: PreferenceEdit) =>
        await changeSongs({
          db,
          userId: 'reader',
          churchId: 'north',
          canEdit: false,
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
          await waitForBlockedQueries(db, 2);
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
