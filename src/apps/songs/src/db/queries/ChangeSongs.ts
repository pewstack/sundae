import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, exists, inArray, lt, or, sql } from 'drizzle-orm';
import type {
  CollectionEdit,
  PreferenceEdit,
  Preferences,
  Song,
  SongsChange,
} from '../../contracts';
import { maxCollectionEntries } from '../../Limits';
import { canChangeSongs } from '../../permissions';
import { applyPreference, defaultPreferences } from '../../Preferences';
import { songsChangeSchema } from '../../validations';
import {
  songArrangementTable as arrangement,
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import type { SongsReader } from './CollectionOwnership';
import { claimCollection, visibleCollections, writableCollection } from './CollectionOwnership';
import { publish } from './Publish';

type Scope = SongsReader & { db: DbExecutor };

// A reader may keep or duplicate an archived pin they can still see. Knowing an old
// revision ID alone must never let them bring a hidden chart back into view.
function collectionRevisions(scope: Scope, ids: string[]) {
  const { db, churchId, grants } = scope;
  const pinned = db
    .select({ id: entry.id })
    .from(entry)
    .innerJoin(
      collectionTable,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .where(and(visibleCollections(scope), eq(entry.revisionId, revision.id)));
  return db
    .select({ id: revision.id, key: sql<Song['key']>`${revision.fields}->>'key'` })
    .from(revision)
    .innerJoin(
      arrangement,
      and(eq(revision.churchId, arrangement.churchId), eq(revision.arrangementId, arrangement.id)),
    )
    .innerJoin(song, and(eq(arrangement.churchId, song.churchId), eq(arrangement.songId, song.id)))
    .where(
      and(
        eq(revision.churchId, churchId),
        inArray(revision.id, ids),
        grants.canEditLibrary ? undefined : or(eq(song.archived, false), exists(pinned)),
      ),
    );
}

async function saveCollection(scope: Scope, collection: CollectionEdit) {
  const { db, churchId, userId } = scope;
  const { id, title, isPublic, isLocked, version, entries } = collection;
  if (entries.length) {
    const rows = await collectionRevisions(
      scope,
      entries.map((item) => item.revisionId),
    );
    const modes = new Map(rows.map((item) => [item.id, item.key.endsWith('m')]));
    if (entries.some((item) => modes.get(item.revisionId) !== item.key.endsWith('m'))) {
      return 'invalid';
    }
  }

  if (version === 0) {
    await db
      .insert(collectionTable)
      .values({ churchId, id, title, ownerId: userId, isPublic, isLocked });
  } else {
    const [updated] = await db
      .update(collectionTable)
      .set({ title, isPublic, isLocked, version: version + 1 })
      .where(
        and(
          eq(collectionTable.churchId, churchId),
          eq(collectionTable.id, id),
          eq(collectionTable.version, version),
          writableCollection(scope, collection),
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

async function appendEntry(scope: Scope, change: Extract<SongsChange, { type: 'appendEntry' }>) {
  const { db, churchId } = scope;
  const { collectionId, version, revisionId } = change;
  const [chart] = await collectionRevisions(scope, [revisionId]);
  if (!chart) {
    return 'invalid';
  }

  // Every edit advances the collection version and positions start at zero.
  const size = db.$count(
    entry,
    and(eq(entry.churchId, churchId), eq(entry.collectionId, collectionId)),
  );
  const [updated] = await db
    .update(collectionTable)
    .set({ version: version + 1 })
    .where(
      and(
        eq(collectionTable.churchId, churchId),
        eq(collectionTable.id, collectionId),
        eq(collectionTable.version, version),
        eq(collectionTable.isPublic, change.isPublic),
        writableCollection(scope),
        lt(size, maxCollectionEntries),
      ),
    )
    .returning({ position: size });
  if (!updated) {
    return 'conflict';
  }
  await db.insert(entry).values({
    churchId,
    collectionId,
    id: crypto.randomUUID(),
    revisionId,
    key: chart.key,
    position: updated.position,
  });
  return 'ok';
}

async function savePreference(scope: Scope, edit: PreferenceEdit) {
  const { db, churchId, userId } = scope;
  // Concurrent first saves must also lock the same row before reading the latest settings.
  await db
    .insert(preference)
    .values({ churchId, userId, preferences: defaultPreferences })
    .onConflictDoNothing();
  const owner = and(eq(preference.churchId, churchId), eq(preference.userId, userId));
  const [current] = await db.select().from(preference).where(owner).for('update');
  if (!current) {
    return 'unavailable';
  }
  const preferences = applyPreference(current.preferences, edit);
  await db.update(preference).set({ preferences }).where(owner);
  return { preferences };
}

async function applyChange(scope: Scope, change: SongsChange) {
  const { db, churchId } = scope;
  switch (change.type) {
    case 'publish': {
      return await publish({ ...scope, edit: change.song });
    }
    case 'collection': {
      return await saveCollection(scope, change.collection);
    }
    case 'appendEntry': {
      return await appendEntry(scope, change);
    }
    case 'claimCollection': {
      return await claimCollection(scope, change);
    }
    case 'preferences': {
      return await savePreference(scope, change.edit);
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
 * @param options - Database, verified access and untrusted change.
 * @returns The outcome after all dependent changes commit or roll back.
 */
export async function changeSongs(
  options: SongsReader & {
    db: Database;
    change: unknown;
  },
): Promise<'ok' | 'invalid' | 'conflict' | 'unavailable' | { preferences: Preferences }> {
  const { db, churchId, userId, grants } = options;
  const parsed = songsChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const change = parsed.data;
  if (!canChangeSongs(grants, change)) {
    return 'unavailable';
  }
  try {
    return await db.transaction(
      async (tx) => await applyChange({ db: tx, churchId, userId, grants }, change),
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
