import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, inArray, or, sql } from 'drizzle-orm';
import type { CollectionEdit, SongsChange } from '../../contracts';
import { songsChangeSchema } from '../../validations';
import {
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import { publish } from './Publish';

type Scope = { db: DbExecutor; churchId: string; userId: string };

async function saveCollection(scope: Scope, collection: CollectionEdit) {
  const { db, churchId, userId } = scope;
  const { id, title, isPublic, version, entries } = collection;
  if (entries.length) {
    const rows = await db
      .select({ id: revision.id, key: sql<string>`${revision.fields}->>'key'` })
      .from(revision)
      .where(
        and(
          eq(revision.churchId, churchId),
          inArray(
            revision.id,
            entries.map((item) => item.revisionId),
          ),
        ),
      );
    const modes = new Map(rows.map((item) => [item.id, item.key.endsWith('m')]));
    if (entries.some((item) => modes.get(item.revisionId) !== item.key.endsWith('m'))) {
      return 'invalid';
    }
  }

  if (version === 0) {
    await db.insert(collectionTable).values({ churchId, id, title, ownerId: userId, isPublic });
  } else {
    const [updated] = await db
      .update(collectionTable)
      .set({ title, isPublic, version: version + 1 })
      .where(
        and(
          eq(collectionTable.churchId, churchId),
          eq(collectionTable.id, id),
          eq(collectionTable.version, version),
          // Other editors can only update a collection that stays public.
          or(
            eq(collectionTable.ownerId, userId),
            isPublic ? eq(collectionTable.isPublic, true) : undefined,
          ),
        ),
      )
      .returning({ id: collectionTable.id });
    if (!updated) {
      return 'conflict';
    }
    await db.delete(entry).where(and(eq(entry.churchId, churchId), eq(entry.collectionId, id)));
  }
  if (entries.length) {
    await db
      .insert(entry)
      .values(entries.map((item, position) => ({ ...item, churchId, collectionId: id, position })));
  }
  return 'ok';
}

async function applyChange(scope: Scope, change: SongsChange) {
  const { db, churchId, userId } = scope;
  switch (change.type) {
    case 'publish': {
      return await publish({ ...scope, edit: change.song });
    }
    case 'collection': {
      return await saveCollection(scope, change.collection);
    }
    case 'preferences': {
      const { preferences } = change;
      await db
        .insert(preference)
        .values({ churchId, userId, preferences })
        .onConflictDoUpdate({
          target: [preference.churchId, preference.userId],
          set: { preferences },
        });
      return 'ok';
    }
    case 'archive': {
      const [updated] = await db
        .update(song)
        .set({ archived: change.archived, version: change.version + 1 })
        .where(
          and(
            eq(song.churchId, churchId),
            eq(song.id, change.songId),
            eq(song.version, change.version),
          ),
        )
        .returning({ id: song.id });
      return updated ? 'ok' : 'conflict';
    }
    default: {
      return 'invalid';
    }
  }
}

/**
 * Validates and commits one change in the workspace verified by the client.
 * @param options Database, verified access and untrusted change.
 * @returns The outcome after all dependent changes commit or roll back.
 */
export async function changeSongs(options: {
  db: Database;
  churchId: string;
  userId: string;
  canEdit: boolean;
  change: unknown;
}): Promise<'ok' | 'invalid' | 'conflict' | 'unavailable'> {
  const { db, churchId, userId, canEdit } = options;
  const parsed = songsChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const change = parsed.data;
  if (!canEdit && change.type !== 'preferences') {
    return 'unavailable';
  }
  try {
    return await db.transaction(
      async (tx) => await applyChange({ db: tx, churchId, userId }, change),
    );
  } catch (error) {
    // Duplicate IDs (including a retry after a lost response) never replace an existing record.
    const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
    if (cause && 'code' in cause && cause.code === '23505') {
      return 'constraint' in cause && cause.constraint === 'song_arrangement_name_idx'
        ? 'invalid'
        : 'conflict';
    }
    throw error;
  }
}
