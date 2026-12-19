import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import { organizationMemberTable } from '../db/schema/OrganizationMember';

/**
 * Reads a user's membership of one organization.
 * @param options Lookup settings.
 * @param options.db Connection to the platform schema.
 * @param options.organizationId Organization to check.
 * @param options.userId User asking for it.
 * @returns The membership, or `null` when the user does not belong to it.
 */
export const findOrganizationMembership = async (options: {
  db: Database;
  organizationId: string;
  userId: string;
}) => {
  const [membership] = await options.db
    .select({ id: organizationMemberTable.id, role: organizationMemberTable.role })
    .from(organizationMemberTable)
    .where(
      and(
        eq(organizationMemberTable.organizationId, options.organizationId),
        eq(organizationMemberTable.userId, options.userId),
      ),
    )
    .limit(1);

  return membership ?? null;
};
