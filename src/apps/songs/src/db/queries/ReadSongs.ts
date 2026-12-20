import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { Collection, Song, SongsSnapshot } from '../../contracts';
import {
  songArrangementTable as arrangement,
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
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

async function readCollections(options: { db: DbExecutor; churchId: string; userId: string }) {
  const { db, churchId, userId } = options;
  const isOwner = sql<boolean>`coalesce(${collectionTable.ownerId} = ${userId}, false)`;
  const rows = await db
    .select({
      id: collectionTable.id,
      title: collectionTable.title,
      isPublic: collectionTable.isPublic,
      isOwner,
      version: collectionTable.version,
      entry: { id: entry.id, key: entry.key, revisionId: entry.revisionId },
    })
    .from(collectionTable)
    .leftJoin(
      entry,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .where(
      and(eq(collectionTable.churchId, churchId), or(isOwner, eq(collectionTable.isPublic, true))),
    )
    .orderBy(desc(collectionTable.updatedAt), collectionTable.id, entry.position);

  const collections = new Map<string, Collection>();
  for (const { entry: appearance, ...row } of rows) {
    const collection = collections.get(row.id) ?? { ...row, entries: [] };
    if (appearance) {
      collection.entries.push(appearance);
    }
    collections.set(row.id, collection);
  }
  return [...collections.values()];
}

async function readPreferences(options: { db: DbExecutor; churchId: string; userId: string }) {
  const { db, churchId, userId } = options;
  const [settings] = await db
    .select()
    .from(preference)
    .where(and(eq(preference.churchId, churchId), eq(preference.userId, userId)));

  return settings?.preferences ?? { chords: true, large: false, capos: {} };
}

/**
 * Reads one consistent snapshot so a concurrent collection edit cannot reference a missing revision.
 * @param options Database, verified church and signed-in musician.
 * @returns The church's arrangements, visible collections and the musician's preferences.
 */
export async function readSongs(options: {
  db: Database;
  churchId: string;
  userId: string;
}): Promise<SongsSnapshot> {
  const { db, churchId, userId } = options;
  return await db.transaction(
    async (tx) => ({
      ...(await readRevisions(tx, churchId)),
      collections: await readCollections({ db: tx, churchId, userId }),
      preferences: await readPreferences({ db: tx, churchId, userId }),
    }),
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
