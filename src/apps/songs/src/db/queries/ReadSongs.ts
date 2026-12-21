import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { Collection, Song, SongsSnapshot } from '../../contracts';
import { defaultPreferences } from '../../Preferences';
import {
  songArrangementTable as arrangement,
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import { canClaimCollection } from './CollectionOwnership';

type Reader = { churchId: string; userId: string; canEdit: boolean };

function visibleCollections(reader: Reader) {
  return and(
    eq(collectionTable.churchId, reader.churchId),
    or(eq(collectionTable.ownerId, reader.userId), eq(collectionTable.isPublic, true)),
  );
}

async function readRevisions(db: DbExecutor, reader: Reader) {
  // Readers only need archived revisions that are pinned in a collection they can open.
  const pinned = db
    .select({ id: entry.revisionId })
    .from(entry)
    .innerJoin(
      collectionTable,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .where(visibleCollections(reader));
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
    .where(
      and(
        eq(revision.churchId, reader.churchId),
        reader.canEdit ? undefined : or(eq(song.archived, false), inArray(revision.id, pinned)),
      ),
    )
    .orderBy(song.title, arrangement.name, desc(revision.revision));

  const library: Song[] = [];
  const history: Song[] = [];
  for (const { fields, current, publishedAt, ...row } of rows) {
    const target = row.revision === current ? library : history;
    target.push({ ...fields, ...row, publishedAt: publishedAt.toISOString() });
  }
  return { library, history };
}

async function readCollections(db: DbExecutor, reader: Reader) {
  const { userId } = reader;
  const isOwner = sql<boolean>`coalesce(${collectionTable.ownerId} = ${userId}, false)`;
  const rows = await db
    .select({
      id: collectionTable.id,
      title: collectionTable.title,
      isPublic: collectionTable.isPublic,
      isOwner,
      canClaim: reader.canEdit ? canClaimCollection({ db, ...reader }) : sql<boolean>`false`,
      version: collectionTable.version,
      entry: { id: entry.id, key: entry.key, revisionId: entry.revisionId },
    })
    .from(collectionTable)
    .leftJoin(
      entry,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .where(visibleCollections(reader))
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

/**
 * Rechecks sharing without replacing a musician's open chart or rehearsal order.
 * @param options Database and verified church.
 * @returns IDs of collections still shared with the church.
 */
export async function readPublicCollectionIds(options: { db: DbExecutor; churchId: string }) {
  const rows = await options.db
    .select({ id: collectionTable.id })
    .from(collectionTable)
    .where(and(eq(collectionTable.churchId, options.churchId), eq(collectionTable.isPublic, true)));
  return rows.map((row) => row.id);
}

async function readPreferences(options: { db: DbExecutor; churchId: string; userId: string }) {
  const { db, churchId, userId } = options;
  const [settings] = await db
    .select()
    .from(preference)
    .where(and(eq(preference.churchId, churchId), eq(preference.userId, userId)));

  return settings?.preferences ?? defaultPreferences;
}

/**
 * Reads one consistent snapshot so a concurrent collection edit cannot reference a missing revision.
 * @param options Database, verified church, signed-in musician and edit permission.
 * @returns The church's arrangements, visible collections and the musician's preferences.
 */
export async function readSongs(options: Reader & { db: Database }): Promise<SongsSnapshot> {
  const { db, ...reader } = options;
  return await db.transaction(
    async (tx) => ({
      ...(await readRevisions(tx, reader)),
      collections: await readCollections(tx, reader),
      preferences: await readPreferences({ db: tx, ...reader }),
    }),
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
