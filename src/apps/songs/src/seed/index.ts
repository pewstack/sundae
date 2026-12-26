import { findChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { and, eq } from 'drizzle-orm';
import type { Song, SongEdit } from '../contracts';
import { changeSongs } from '../db/queries';
import { songRevisionTable as revision } from '../db/schema/SongRevision';

const chart = [
  '{custom: Hosanna}',
  '{start_of_grid}',
  '| D/F# G | Asus | D/F# Gmaj7 | Asus |',
  '{end_of_grid}',
  '{start_of_verse: Verse 1}',
  '[D5]I see the King of glory',
  '[Bm]Coming on the clouds with fire',
  'The whole earth [Em7]shakes',
  'The whole earth [A]shakes',
  '{end_of_verse}',
  '{start_of_verse: Verse 2}',
  '[D]I see His love and mercy',
  '[Bm]Washing over all our sin',
  'The people [Em]sing',
  'The people [A]sing',
  '{end_of_verse}',
  '{start_of_chorus: Chorus}',
  'Ho[D/F#]san[G]na, Ho[Asus]san[Bm]na',
  '[G]Hosanna in [Bm]the [A5]highest',
  'Ho[D/F#]san[G]na, Ho[A5]san[Bm]na',
  '[G5]Hosanna in [A5]the [D5]highest',
  '{end_of_chorus}',
  '{start_of_verse: Verse 3}',
  '[D5]I see a generation',
  '[Bm]Rising up to take their place',
  'With selfless [Em7]faith',
  'With selfless [A]faith',
  '{end_of_verse}',
  '{start_of_verse: Verse 4}',
  '[D]I see a near revival',
  'Oh, it\u2019s [A/C#]stirring as we pray and [Bm]seek',
  'We\u2019re on our [Em7]knees',
  'We\u2019re on our [Asus]knees [A]',
  '{end_of_verse}',
  '{start_of_chorus: Chorus}',
  'Ho[D/F#]san[G]na, Ho[Aadd4]san[Bm]na',
  '[G]Hosanna in [Bm]the [A]highest',
  'Ho[D/F#]san[G]na, Ho[Aadd4]san[Bm]na',
  '[G]Hosanna in [A]the [G]highest [D/F#]',
  '{end_of_chorus}',
  '{start_of_bridge}',
  '[Em]Heal my heart and make it [A]clean',
  '[D]Open up my eyes to the things [Bm]unseen',
  '[G]Show me how to [Asus]love like [A]You have [Bm]loved [A]me',
  '[G]Break my heart for what breaks [A]Yours',
  '[D]Everything I am for Your [Bm]kingdom\u2019s cause',
  '[G]As I walk from [A]earth into [G]eternity',
  '{end_of_bridge}',
  '{chorus}',
  '{chorus}',
  '{start_of_tag: Tag}',
  '[G]Hosanna in [A]the [Bm]highest',
  '[G]Hosanna in [A]the highest',
  '{end_of_tag}',
  '{start_of_grid}',
  '| Gmaj7 | Gmaj7 | Gmaj7 | Gsus2 |',
  '{end_of_grid}',
].join('\r\n');

const song: SongEdit = {
  id: 'a1b2c3d4-0001-4000-8000-000000000001',
  songId: 'a1b2c3d4-0002-4000-8000-000000000002',
  version: 0,
  title: 'Hosanna',
  writer: 'Brooke Ligertwood',
  artist: 'Hillsong United',
  language: 'en',
  credits: 'Hillsong Music Publishing',
  source: 'Hillsong United, All of the Above',
  chart,
  arrangement: 'Full band',
  key: 'D',
  tempo: 72,
  meter: '4/4',
};

export type SeededChart = Pick<Song, 'revisionId' | 'title' | 'key'>;

/** The original sample chart in each church, keyed by church ID. */
export type SongsSeed = Map<string, SeededChart>;

/**
 * Seeds the same sample song in each seeded church, published by the editor,
 * and grants each church's `member` role read access so the read-only
 * account can open it without being able to change it.
 *
 * Does nothing when the church did not enable Songs, which only happens when
 * this deployment does not offer it: the runner skips a seeder outright when
 * its own app is not offered, but a church enables apps one at a time.
 */
export const seeder: Seeder<SongsSeed> = {
  appId: 'songs',
  run: async ({ runtime, ids }) => {
    const church = requireSeed<ChurchesSeed>(ids, 'churches');
    const charts: SongsSeed = new Map();

    if (!church.enabledAppIds.includes('songs')) {
      return charts;
    }

    await Promise.all(
      Object.values(church.churches).map(async ({ churchId }) => {
        await changeSongs({
          db: runtime.db,
          churchId,
          userId: church.editorId,
          canEdit: true,
          change: { type: 'publish', song },
        });

        const [original] = await runtime.db
          .select({ revisionId: revision.id, fields: revision.fields })
          .from(revision)
          .where(
            and(
              eq(revision.churchId, churchId),
              eq(revision.arrangementId, song.id),
              eq(revision.revision, 1),
            ),
          );
        if (original) {
          const { title, key } = original.fields;
          charts.set(churchId, { revisionId: original.revisionId, title, key });
        }

        const current = await findChurchRole({ db: runtime.db, churchId, name: 'member' });
        await upsertChurchRole({
          db: runtime.db,
          churchId,
          name: 'member',
          permissions: { ...current, 'songs.library': ['read'] },
        });
      }),
    );
    return charts;
  },
};
