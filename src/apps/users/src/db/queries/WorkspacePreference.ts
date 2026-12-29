import type { Database } from '@sundae/libs/db';
import { eq } from 'drizzle-orm';
import { userTable } from '../schema/User';

export async function readWorkspacePreference(options: { db: Database; userId: string }) {
  const [preference] = await options.db
    .select({
      organizationId: userTable.lastOrganizationId,
      churchId: userTable.lastChurchId,
    })
    .from(userTable)
    .where(eq(userTable.id, options.userId));
  return preference;
}

/**
 * Saves both identifiers together so selecting an organization clears the previous church.
 * @param options - Verified selection.
 * @param options.db - Database connection.
 * @param options.userId - Signed-in user.
 * @param options.organizationId - Selected organization.
 * @param options.churchId - Church in the selected organization, or null for organization setup.
 */
export async function saveWorkspacePreference(options: {
  db: Database;
  userId: string;
  organizationId: string;
  churchId: string | null;
}) {
  await options.db
    .update(userTable)
    .set({ lastOrganizationId: options.organizationId, lastChurchId: options.churchId })
    .where(eq(userTable.id, options.userId));
}
