import { hasChurchAccess } from '@sundae/app-churches/queries';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, not, or, sql } from 'drizzle-orm';
import type { CollectionEdit, SongsGrants } from '../../contracts';
import { songCollectionTable as collection } from '../index';

export type SongsReader = { churchId: string; userId: string; grants: SongsGrants };
type Scope = SongsReader & { db: DbExecutor };

export function visibleCollections(reader: SongsReader) {
  const personal = and(eq(collection.ownerId, reader.userId), eq(collection.isPublic, false));
  return and(
    eq(collection.churchId, reader.churchId),
    or(
      personal,
      reader.grants.sharedCollections === 'none' ? undefined : eq(collection.isPublic, true),
    ),
  );
}

/**
 * Tests the stored visibility at the write, even for a request marked private.
 * @param reader - Signed-in musician and verified permissions.
 * @param next - Proposed collection settings for a full edit, omitted for an append.
 * @returns The ownership and sharing conditions for the versioned update.
 */
export function writableCollection(reader: SongsReader, next?: CollectionEdit) {
  const owner = eq(collection.ownerId, reader.userId);
  if (reader.grants.sharedCollections !== 'write') {
    return and(owner, eq(collection.isPublic, false));
  }
  // Only the owner can hide or lock a rehearsal, or edit one already locked.
  if (next && (!next.isPublic || next.isLocked)) {
    return owner;
  }
  return or(owner, and(eq(collection.isPublic, true), eq(collection.isLocked, false)));
}

/**
 * Limits recovery to public collections whose owner no longer belongs to the church.
 * @param scope - Database, verified church and signed-in editor.
 * @returns A predicate requiring an administrator and an absent owner.
 */
export function canClaimCollection(scope: Scope) {
  const admin = hasChurchAccess({ ...scope, adminOnly: true });
  const owner = hasChurchAccess({ ...scope, userId: collection.ownerId });
  return sql<boolean>`${collection.isPublic} and ${admin} and ${not(owner)}`;
}

/**
 * Rechecks both memberships at the write and leaves the shared rehearsal intact.
 * @param scope - Database, verified church and signed-in editor.
 * @param change - Collection and version the editor requested.
 * @returns A conflict if the collection changed or cannot be claimed.
 */
export async function claimCollection(
  scope: Scope,
  change: { collectionId: string; version: number },
) {
  const [claimed] = await scope.db
    .update(collection)
    .set({ ownerId: scope.userId, version: change.version + 1 })
    .where(
      and(
        eq(collection.churchId, scope.churchId),
        eq(collection.id, change.collectionId),
        eq(collection.version, change.version),
        canClaimCollection(scope),
      ),
    )
    .returning({ id: collection.id });
  return claimed ? 'ok' : 'conflict';
}
