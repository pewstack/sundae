import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, inArray, or } from 'drizzle-orm';
import { chartTargetSchema } from '../../validations';
import {
  songArrangementTable as arrangement,
  songCollectionEntryTable as entry,
  songCollectionTable as collection,
  songRevisionTable as revision,
  songTable as song,
} from '../index';

export async function readableLibraryRevisions(options: {
  db: DbExecutor;
  churchId: string;
  canEdit: boolean;
  ids: string[];
}) {
  const { db, churchId, canEdit, ids } = options;
  if (!ids.length) {
    return [];
  }
  return await db
    .select({ id: revision.id })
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
        canEdit ? undefined : eq(song.archived, false),
      ),
    );
}

/**
 * Rechecks the displayed revision without fetching the chart or changing the rehearsal.
 * @param options - Verified church access and the untrusted chart selection.
 * @returns Whether the user can still open this library revision or exact collection entry.
 */
export async function canReadChart(options: {
  db: DbExecutor;
  churchId: string;
  userId: string;
  canEdit: boolean;
  chart: unknown;
}) {
  const { db, churchId, userId, canEdit } = options;
  const parsed = chartTargetSchema.safeParse(options.chart);
  if (!parsed.success) {
    return false;
  }
  const { revisionId, pin } = parsed.data;
  if (pin) {
    // The entry's foreign key guarantees this revision exists in the same church.
    const [match] = await db
      .select({ id: entry.id })
      .from(entry)
      .innerJoin(
        collection,
        and(eq(entry.churchId, collection.churchId), eq(entry.collectionId, collection.id)),
      )
      .where(
        and(
          eq(entry.churchId, churchId),
          eq(entry.id, pin.entryId),
          eq(entry.collectionId, pin.collectionId),
          eq(entry.revisionId, revisionId),
          or(eq(collection.ownerId, userId), eq(collection.isPublic, true)),
        ),
      );
    return Boolean(match);
  }

  const [match] = await readableLibraryRevisions({ db, churchId, canEdit, ids: [revisionId] });
  return Boolean(match);
}
