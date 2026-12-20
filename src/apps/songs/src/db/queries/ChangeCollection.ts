import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, inArray, sql } from 'drizzle-orm';
import type { Setlist, SongEdit, SongsChange } from '../../contracts';
import { songsChangeSchema } from '../../validations';
import {
  songDraftTable as draft,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songSetEntryTable as entry,
  songSetlistTable as setlist,
  songTable as song,
} from '../index';
import { publish } from './Publish';

type Scope = { db: DbExecutor; churchId: string; userId: string };

async function saveDraft(scope: Scope, edit: SongEdit) {
  const { db, churchId, userId } = scope;
  const { id, songId, version, ...fields } = edit;
  if (!version) {
    await db.insert(draft).values({ churchId, id, authorId: userId, fields });
    return 'ok';
  }
  const [updated] = await db
    .update(draft)
    .set({ fields, version: version + 1 })
    .where(
      and(
        eq(draft.churchId, churchId),
        eq(draft.authorId, userId),
        eq(draft.id, songId),
        eq(draft.version, version),
      ),
    )
    .returning({ id: draft.id });
  return updated ? 'ok' : 'conflict';
}

async function copyDraft(scope: Scope, change: Extract<SongsChange, { type: 'copy' }>) {
  const { db, churchId, userId } = scope;
  const [original] = await db
    .select({ fields: draft.fields })
    .from(draft)
    .where(
      and(
        eq(draft.churchId, churchId),
        eq(draft.authorId, userId),
        eq(draft.id, change.id),
        eq(draft.version, change.version),
      ),
    )
    .for('share');
  if (!original) {
    return 'conflict';
  }
  return await publish({
    ...scope,
    edit: {
      ...original.fields,
      title: change.title,
      id: change.arrangementId,
      songId: change.songId,
      version: 0,
    },
  });
}

async function saveSet(scope: Scope, set: Setlist) {
  const { db, churchId } = scope;
  const { id, title, version, entries } = set;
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
    await db.insert(setlist).values({ churchId, id, title });
  } else {
    const [updated] = await db
      .update(setlist)
      .set({ title, version: version + 1 })
      .where(and(eq(setlist.churchId, churchId), eq(setlist.id, id), eq(setlist.version, version)))
      .returning({ id: setlist.id });
    if (!updated) {
      return 'conflict';
    }
    await db.delete(entry).where(and(eq(entry.churchId, churchId), eq(entry.setId, id)));
  }
  if (entries.length) {
    await db
      .insert(entry)
      .values(entries.map((item, position) => ({ ...item, churchId, setId: id, position })));
  }
  return 'ok';
}

async function applyChange(scope: Scope, change: SongsChange) {
  const { db, churchId, userId } = scope;
  switch (change.type) {
    case 'publish': {
      return await publish({ ...scope, edit: change.song });
    }
    case 'copy': {
      return await copyDraft(scope, change);
    }
    case 'draft': {
      return await saveDraft(scope, change.song);
    }
    case 'set': {
      return await saveSet(scope, change.set);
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
export async function changeCollection(options: {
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
  if (!canEdit && change.type !== 'draft' && change.type !== 'preferences') {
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
