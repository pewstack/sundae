import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { chartSections } from '../../Chart';
import type {
  CollectionEdit,
  PreferenceEdit,
  Preferences,
  Song,
  SongsChange,
} from '../../contracts';
import { maxCollectionEntries } from '../../Limits';
import { applyPreference, defaultPreferences } from '../../Preferences';
import { validSequence } from '../../Sequence';
import { songsChangeSchema } from '../../validations';
import {
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import { claimCollection } from './CollectionOwnership';
import { publish } from './Publish';
import { changeUsage } from './Usage';

type Scope = { db: DbExecutor; churchId: string; userId: string };

// An archived song can still be rehearsed. Read the source only for pins with overrides.
async function validEntries(scope: Scope, entries: CollectionEdit['entries']) {
  const pins = Map.groupBy(entries, (item) => item.revisionId);
  const custom = [...pins].filter(([, items]) => items.some((item) => item.sequence));
  const rows = await scope.db
    .select({
      id: revision.id,
      key: sql<string>`${revision.fields}->>'key'`,
      chart: sql<string | null>`case when ${inArray(
        revision.id,
        custom.map(([id]) => id),
      )}
        then ${revision.fields}->>'chart' end`,
    })
    .from(revision)
    .where(and(eq(revision.churchId, scope.churchId), inArray(revision.id, [...pins.keys()])));
  if (rows.length !== pins.size) {
    return false;
  }
  for (const row of rows) {
    const sections = row.chart ? chartSections(row.chart) : [];
    for (const item of pins.get(row.id) ?? []) {
      if (row.key.endsWith('m') !== item.key.endsWith('m')) {
        return false;
      }
      if (item.sequence && !validSequence(sections, item.sequence)) {
        return false;
      }
    }
  }
  return true;
}

async function saveCollection(scope: Scope, collection: CollectionEdit) {
  const { db, churchId, userId } = scope;
  const { id, title, isPublic, version, entries } = collection;
  if (entries.length && !(await validEntries(scope, entries))) {
    return 'invalid';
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

async function appendEntry(scope: Scope, change: Extract<SongsChange, { type: 'appendEntry' }>) {
  const { db, churchId, userId } = scope;
  const { collectionId, version, revisionId } = change;
  const [chart] = await db
    .select({ key: sql<Song['key']>`${revision.fields}->>'key'` })
    .from(revision)
    .where(and(eq(revision.churchId, churchId), eq(revision.id, revisionId)));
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
        or(eq(collectionTable.ownerId, userId), eq(collectionTable.isPublic, true)),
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
    case 'usage':
    case 'removeUsage': {
      return await changeUsage(scope, change);
    }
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
export async function changeSongs(options: {
  db: Database;
  churchId: string;
  userId: string;
  canEdit: boolean;
  change: unknown;
}): Promise<'ok' | 'invalid' | 'conflict' | 'unavailable' | { preferences: Preferences }> {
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
