import type { Database } from '@sundae/libs/db';
import { and, desc, eq, gt } from 'drizzle-orm';
import { organizationTable } from '../schema/Organization';
import { organizationInvitationTable } from '../schema/OrganizationInvitation';

/**
 * Reads an invitation that is still open, by the identifier its link carries.
 *
 * The sign-in and sign-up pages read it before an account exists, which is why
 * it answers without a session and tells the caller nothing beyond what the
 * link already holds.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.invitationId - Invitation the link points at.
 * @returns The invitation, or `null` when it is unknown, already answered or expired.
 */
export const findPendingInvitation = async (options: { db: Database; invitationId: string }) => {
  const [invitation] = await options.db
    .select({
      id: organizationInvitationTable.id,
      email: organizationInvitationTable.email,
      expiresAt: organizationInvitationTable.expiresAt,
      organizationId: organizationTable.id,
      organizationName: organizationTable.name,
    })
    .from(organizationInvitationTable)
    .innerJoin(
      organizationTable,
      eq(organizationTable.id, organizationInvitationTable.organizationId),
    )
    .where(
      and(
        eq(organizationInvitationTable.id, options.invitationId),
        eq(organizationInvitationTable.status, 'pending'),
      ),
    )
    .limit(1);

  if (!invitation || invitation.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  return {
    id: invitation.id,
    email: invitation.email,
    organizationId: invitation.organizationId,
    organizationName: invitation.organizationName,
  };
};

/**
 * Lists pending invitations independently of the bounded organization join.
 * @param options - Organization and database connection.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization shown in the directory.
 * @returns Active invitations with the newest first.
 */
export function listPendingInvitations(options: { db: Database; organizationId: string }) {
  const { id, email, role, status, expiresAt, createdAt, organizationId } =
    organizationInvitationTable;
  return options.db
    .select({ id, email, role })
    .from(organizationInvitationTable)
    .where(
      and(
        eq(organizationId, options.organizationId),
        eq(status, 'pending'),
        gt(expiresAt, new Date()),
      ),
    )
    .orderBy(desc(createdAt), desc(id));
}
