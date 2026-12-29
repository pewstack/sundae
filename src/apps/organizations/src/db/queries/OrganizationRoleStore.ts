import type { Database, DbExecutor } from '@sundae/libs/db';
import type { PermissionSet } from '@sundae/libs/registry';
import { and, eq } from 'drizzle-orm';
import { isReservedRoleName } from '../../roles';
import { parsePermissionSet } from '../../validations';
import { organizationMemberTable } from '../schema/OrganizationMember';
import { organizationRoleTable } from '../schema/OrganizationRole';

/**
 * Lists the roles an organization defines, including its configured `member`.
 *
 * The rows are written here rather than through Better Auth's role endpoints,
 * which refuse any name a built-in role already uses. Reading is unaffected:
 * dynamic access control merges each row into the role of the same name, so
 * configuring `member` is what gives the default role its permissions.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema, or an open transaction.
 * @param options.organizationId - Organization to read.
 * @returns Each role with the permissions it grants, by name.
 */
export const listOrganizationRoles = async (options: {
  db: DbExecutor;
  organizationId: string;
}) => {
  const rows = await options.db
    .select({ name: organizationRoleTable.role, permission: organizationRoleTable.permission })
    .from(organizationRoleTable)
    .where(eq(organizationRoleTable.organizationId, options.organizationId))
    .orderBy(organizationRoleTable.role);

  return rows.map((row) => ({ name: row.name, permissions: parsePermissionSet(row.permission) }));
};

/**
 * Creates an organization role or replaces what it grants.
 *
 * `owner` and `admin` are refused: a stored row merges into the built-in of
 * the same name, so writing one could only widen what is meant to be fixed.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization to change.
 * @param options.name - Role to write.
 * @param options.permissions - What the role grants.
 * @throws {Error} When the name belongs to a fixed built-in role.
 */
export const upsertOrganizationRole = async (options: {
  db: DbExecutor;
  organizationId: string;
  name: string;
  permissions: PermissionSet;
}) => {
  if (isReservedRoleName(options.name)) {
    throw new Error(`Cannot change a built-in role: ${options.name}`);
  }

  await options.db
    .insert(organizationRoleTable)
    .values({
      id: crypto.randomUUID(),
      organizationId: options.organizationId,
      role: options.name,
      permission: JSON.stringify(options.permissions),
    })
    .onConflictDoUpdate({
      target: [organizationRoleTable.organizationId, organizationRoleTable.role],
      set: { permission: JSON.stringify(options.permissions), updatedAt: new Date() },
    });
};

/**
 * Deletes a custom organization role and moves whoever held it to `member`.
 *
 * Both happen in one transaction, so no membership is left naming a role the
 * organization no longer defines.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization to change.
 * @param options.name - Role to delete.
 * @throws {Error} When the name belongs to a built-in role.
 */
export const deleteOrganizationRole = async (options: {
  db: Database;
  organizationId: string;
  name: string;
}) => {
  if (isReservedRoleName(options.name) || options.name === 'member') {
    throw new Error(`Cannot delete a built-in role: ${options.name}`);
  }

  await options.db.transaction(async (tx) => {
    await tx
      .update(organizationMemberTable)
      .set({ role: 'member' })
      .where(
        and(
          eq(organizationMemberTable.organizationId, options.organizationId),
          eq(organizationMemberTable.role, options.name),
        ),
      );

    await tx
      .delete(organizationRoleTable)
      .where(
        and(
          eq(organizationRoleTable.organizationId, options.organizationId),
          eq(organizationRoleTable.role, options.name),
        ),
      );
  });
};
