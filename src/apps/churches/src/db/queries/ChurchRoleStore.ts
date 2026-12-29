import { parsePermissionSet } from '@sundae/app-organizations/validations';
import type { Database, DbExecutor } from '@sundae/libs/db';
import type { PermissionSet } from '@sundae/libs/registry';
import { and, eq } from 'drizzle-orm';
import { isReservedChurchRoleName } from '../../roles';
import { churchMemberTable } from '../schema/ChurchMember';
import { churchRoleTable } from '../schema/ChurchRole';

/**
 * Lists the roles a church defines, including its configured `member` role.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema, or an open transaction.
 * @param options.churchId - Church to read.
 * @returns Each role with the permissions it grants, by name.
 */
export const listChurchRoles = async (options: { db: DbExecutor; churchId: string }) => {
  const rows = await options.db
    .select({ name: churchRoleTable.name, permission: churchRoleTable.permission })
    .from(churchRoleTable)
    .where(eq(churchRoleTable.churchId, options.churchId))
    .orderBy(churchRoleTable.name);

  return rows.map((row) => ({ name: row.name, permissions: parsePermissionSet(row.permission) }));
};

/**
 * Reads what one role of a church grants.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.churchId - Church the role belongs to.
 * @param options.name - Role to read.
 * @returns The permissions the role grants, or `null` when the church defines no such role.
 */
export const findChurchRole = async (options: {
  db: DbExecutor;
  churchId: string;
  name: string;
}) => {
  const [role] = await options.db
    .select({ permission: churchRoleTable.permission })
    .from(churchRoleTable)
    .where(
      and(eq(churchRoleTable.churchId, options.churchId), eq(churchRoleTable.name, options.name)),
    )
    .limit(1);

  return role ? parsePermissionSet(role.permission) : null;
};

/**
 * Creates a church role or replaces what it grants.
 *
 * `member` is writable on purpose: it is the default role, and configuring it
 * is how a church decides what a plain member may do. `admin` is refused,
 * since an administrator holds everything the church's apps declare and that
 * is not something a grant should be able to narrow or widen.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.churchId - Church to change.
 * @param options.name - Role to write.
 * @param options.permissions - What the role grants.
 * @throws {Error} When the name belongs to a fixed built-in role.
 */
export const upsertChurchRole = async (options: {
  db: DbExecutor;
  churchId: string;
  name: string;
  permissions: PermissionSet;
}) => {
  if (isReservedChurchRoleName(options.name)) {
    throw new Error(`Cannot change a built-in church role: ${options.name}`);
  }

  await options.db
    .insert(churchRoleTable)
    .values({
      id: crypto.randomUUID(),
      churchId: options.churchId,
      name: options.name,
      permission: JSON.stringify(options.permissions),
    })
    .onConflictDoUpdate({
      target: [churchRoleTable.churchId, churchRoleTable.name],
      set: { permission: JSON.stringify(options.permissions), updatedAt: new Date() },
    });
};

/**
 * Deletes a custom church role and moves whoever held it back to `member`.
 *
 * Both happen in one transaction, so no membership is ever left naming a role
 * the church no longer defines.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.churchId - Church to change.
 * @param options.name - Role to delete.
 * @throws {Error} When the name belongs to a built-in role.
 */
export const deleteChurchRole = async (options: {
  db: Database;
  churchId: string;
  name: string;
}) => {
  if (isReservedChurchRoleName(options.name) || options.name === 'member') {
    throw new Error(`Cannot delete a built-in church role: ${options.name}`);
  }

  await options.db.transaction(async (tx) => {
    await tx
      .update(churchMemberTable)
      .set({ role: 'member' })
      .where(
        and(
          eq(churchMemberTable.churchId, options.churchId),
          eq(churchMemberTable.role, options.name),
        ),
      );

    await tx
      .delete(churchRoleTable)
      .where(
        and(eq(churchRoleTable.churchId, options.churchId), eq(churchRoleTable.name, options.name)),
      );
  });
};
