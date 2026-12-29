import { organizationMemberTable } from '@sundae/app-organizations/db';
import { builtInOrganizationRoles } from '@sundae/app-organizations/roles';
import type { DbExecutor } from '@sundae/libs/db';
import type { SQLWrapper } from 'drizzle-orm';
import { and, eq, exists, inArray, isNotNull, or } from 'drizzle-orm';
import { builtInChurchRoles, inheritsChurchAdmin, managesChurch } from '../../roles';
import { churchTable } from '../schema/Church';
import { churchMemberTable } from '../schema/ChurchMember';

/**
 * Applies the direct and inherited membership rules of resolveChurchRole inside a query.
 * @param options - Church, account ID or owner column, and whether to require an admin.
 * @returns A membership predicate for the current statement.
 */
export function hasChurchAccess(options: {
  db: DbExecutor;
  churchId: string;
  userId: string | SQLWrapper;
  adminOnly?: boolean;
}) {
  const { db, churchId, userId, adminOnly } = options;
  return exists(
    db
      .select({ id: organizationMemberTable.id })
      .from(churchTable)
      .innerJoin(
        organizationMemberTable,
        and(
          eq(organizationMemberTable.organizationId, churchTable.organizationId),
          eq(organizationMemberTable.userId, userId),
        ),
      )
      .leftJoin(
        churchMemberTable,
        and(
          eq(churchMemberTable.churchId, churchTable.id),
          eq(churchMemberTable.userId, organizationMemberTable.userId),
        ),
      )
      .where(
        and(
          eq(churchTable.id, churchId),
          or(
            inArray(
              organizationMemberTable.role,
              builtInOrganizationRoles.filter(inheritsChurchAdmin),
            ),
            adminOnly
              ? inArray(churchMemberTable.role, builtInChurchRoles.filter(managesChurch))
              : isNotNull(churchMemberTable.userId),
          ),
        ),
      ),
  );
}
