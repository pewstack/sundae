import { hasChurchAccess } from '@sundae/app-churches/queries';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, not, sql } from 'drizzle-orm';
import { songCollectionTable as collection } from '../index';

type Scope = { db: DbExecutor; churchId: string; userId: string };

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
