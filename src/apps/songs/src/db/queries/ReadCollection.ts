import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq } from 'drizzle-orm';
import type { Collection, Setlist, Song } from '../../contracts';
import {
  songArrangementTable as arrangement,
  songDraftTable as draft,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songSetEntryTable as entry,
  songSetlistTable as setlist,
  songTable as song,
} from '../index';

async function readRevisions(db: DbExecutor, churchId: string) {
  const rows = await db
    .select({
      id: arrangement.id,
      songId: song.id,
      version: song.version,
      archived: song.archived,
      current: arrangement.revision,
      revision: revision.revision,
      revisionId: revision.id,
      publishedAt: revision.publishedAt,
      publishedBy: revision.publishedBy,
      fields: revision.fields,
    })
    .from(revision)
    .innerJoin(
      arrangement,
      and(eq(revision.churchId, arrangement.churchId), eq(revision.arrangementId, arrangement.id)),
    )
    .innerJoin(song, and(eq(arrangement.churchId, song.churchId), eq(arrangement.songId, song.id)))
    .where(eq(revision.churchId, churchId))
    .orderBy(song.title, arrangement.name, desc(revision.revision));

  const library: Song[] = [];
  const history: Song[] = [];
  for (const { fields, current, publishedAt, ...row } of rows) {
    const target = row.revision === current ? library : history;
    target.push({ ...fields, ...row, publishedAt: publishedAt.toISOString() });
  }
  return { library, history };
}

async function readSets(db: DbExecutor, churchId: string) {
  const rows = await db
    .select({
      id: setlist.id,
      title: setlist.title,
      version: setlist.version,
      entry: { id: entry.id, key: entry.key, revisionId: entry.revisionId },
    })
    .from(setlist)
    .leftJoin(entry, and(eq(entry.churchId, setlist.churchId), eq(entry.setId, setlist.id)))
    .where(eq(setlist.churchId, churchId))
    .orderBy(desc(setlist.updatedAt), setlist.id, entry.position);

  const sets = new Map<string, Setlist>();
  for (const { entry: appearance, ...row } of rows) {
    const set = sets.get(row.id) ?? { ...row, entries: [] };
    if (appearance) {
      set.entries.push(appearance);
    }
    sets.set(row.id, set);
  }
  return [...sets.values()];
}

async function readPrivate(options: { db: DbExecutor; churchId: string; userId: string }) {
  const { db, churchId, userId } = options;
  const rows = await db
    .select()
    .from(draft)
    .where(and(eq(draft.churchId, churchId), eq(draft.authorId, userId)))
    .orderBy(desc(draft.updatedAt), draft.id);
  const [settings] = await db
    .select()
    .from(preference)
    .where(and(eq(preference.churchId, churchId), eq(preference.userId, userId)));

  return {
    drafts: rows.map(({ fields, id, version, updatedAt }) => ({
      ...fields,
      id,
      songId: id,
      version,
      archived: false,
      revision: version,
      revisionId: id,
      publishedAt: updatedAt.toISOString(),
      publishedBy: '',
    })),
    preferences: settings?.preferences ?? { chords: true, large: false, capos: {} },
  };
}

/**
 * Reads one consistent snapshot so a concurrent set edit cannot reference a missing revision.
 * @param options Database, verified church and signed-in musician.
 * @returns The church's arrangements and setlists plus just this musician's private records.
 */
export async function readCollection(options: {
  db: Database;
  churchId: string;
  userId: string;
}): Promise<Collection> {
  const { db, churchId, userId } = options;
  return await db.transaction(
    async (tx) => ({
      ...(await readRevisions(tx, churchId)),
      sets: await readSets(tx, churchId),
      ...(await readPrivate({ db: tx, churchId, userId })),
    }),
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
