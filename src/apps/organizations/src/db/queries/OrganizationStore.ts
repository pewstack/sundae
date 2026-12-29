import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import { organizationTable } from '../schema/Organization';
import { organizationMemberTable } from '../schema/OrganizationMember';

/**
 * Reads a user's membership of one organization.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization to check.
 * @param options.userId - User asking for it.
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

/**
 * Reads what a settings save needs to know about the stored organization: the
 * logo it is about to replace, and the metadata it must merge into rather than
 * overwrite.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization being saved.
 * @returns The stored logo and metadata, or `null` when no such organization exists.
 */
export const findOrganizationSettings = async (options: {
  db: Database;
  organizationId: string;
}) => {
  const [organization] = await options.db
    .select({ logo: organizationTable.logo, metadata: organizationTable.metadata })
    .from(organizationTable)
    .where(eq(organizationTable.id, options.organizationId))
    .limit(1);

  return organization ?? null;
};

/**
 * Hands an organization on to another of its members.
 *
 * An organization has exactly one owner, enforced by the database, so the
 * outgoing and incoming owner change in one transaction: updating either
 * alone would collide with that constraint rather than report a conflict.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization to hand on.
 * @param options.toUserId - Member who becomes the owner.
 * @param options.demotedRole - Role the outgoing owner keeps.
 * @throws {Error} When the organization has no owner, or the new owner is not a member of it.
 */
export const transferOrganizationOwnership = async (options: {
  db: Database;
  organizationId: string;
  toUserId: string;
  demotedRole?: string;
}) => {
  const { db, organizationId, toUserId } = options;

  await db.transaction(async (tx) => {
    const [currentOwner] = await tx
      .select({ id: organizationMemberTable.id, userId: organizationMemberTable.userId })
      .from(organizationMemberTable)
      .where(
        and(
          eq(organizationMemberTable.organizationId, organizationId),
          eq(organizationMemberTable.role, 'owner'),
        ),
      )
      .for('update')
      .limit(1);

    if (!currentOwner) {
      throw new Error('This organization has no owner');
    }

    if (currentOwner.userId === toUserId) {
      return;
    }

    await tx
      .update(organizationMemberTable)
      .set({ role: options.demotedRole ?? 'admin' })
      .where(eq(organizationMemberTable.id, currentOwner.id));

    const promoted = await tx
      .update(organizationMemberTable)
      .set({ role: 'owner' })
      .where(
        and(
          eq(organizationMemberTable.organizationId, organizationId),
          eq(organizationMemberTable.userId, toUserId),
        ),
      )
      .returning({ id: organizationMemberTable.id });

    if (promoted.length === 0) {
      throw new Error('The new owner is not a member of this organization');
    }
  });
};

/**
 * Lists the user's route slugs without loading organization logos or member directories.
 * @param options - Membership lookup.
 * @param options.db - Database connection.
 * @param options.userId - User requesting a workspace.
 * @returns Identifiers, names and current slugs of the user's organizations.
 */
export async function listOrganizationSlugs(options: { db: Database; userId: string }) {
  return await options.db
    .select({
      id: organizationTable.id,
      name: organizationTable.name,
      slug: organizationTable.slug,
    })
    .from(organizationTable)
    .innerJoin(
      organizationMemberTable,
      eq(organizationTable.id, organizationMemberTable.organizationId),
    )
    .where(eq(organizationMemberTable.userId, options.userId));
}
