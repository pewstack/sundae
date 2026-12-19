'use server';

import {
  deleteOrganizationRole,
  listOrganizationRoles,
  upsertOrganizationRole,
} from '@sundae/app-organizations/queries';
import { RoleValidation } from '@sundae/app-organizations/validations';
import type { PermissionSet } from '@sundae/libs/registry';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

/**
 * Requires that the caller may manage roles, and names the organization.
 *
 * The roles themselves are written through this app's own store, because
 * Better Auth's role endpoints refuse any name a built-in role already uses
 * and `member` is precisely the row a tenant must be able to configure.
 * Whether the caller may do so is still Better Auth's decision.
 * @returns The organization the caller acts on.
 * @throws {Error} When no organization is active, or the role may not manage roles.
 */
const requireRoleAdministration = async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId;

  if (!organizationId) {
    throw new Error('No active organization');
  }

  const { success } = await auth.api.hasPermission({
    headers: await headers(),
    body: { permissions: { ac: ['create'] } },
  });

  if (!success) {
    throw new Error('Not allowed to manage roles');
  }

  return organizationId;
};

/**
 * Reads the roles the active organization defines.
 *
 * The built-in roles are not listed: they are the same in every tenant and
 * carry no stored grant. A row named `member` is listed, since configuring it
 * is what gives the default role its permissions.
 * @returns Each role with what it grants.
 */
export const listOrganizationRolesAction = async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId;

  return organizationId ? await listOrganizationRoles({ db, organizationId }) : [];
};

/**
 * Creates an organization role or replaces what it grants.
 * @param input Role name and the permissions it carries.
 * @throws {Error} When the name is reserved, or the caller may not manage roles.
 */
export const saveOrganizationRoleAction = async (input: {
  name: string;
  permissions: PermissionSet;
}) => {
  const organizationId = await requireRoleAdministration();
  const { name, permissions } = RoleValidation.parse(input);

  await upsertOrganizationRole({ db, organizationId, name, permissions });

  revalidatePath('/dashboard', 'layout');
};

/**
 * Deletes a custom organization role, moving whoever held it back to `member`.
 * @param name Role to delete.
 * @throws {Error} When the name is built in, or the caller may not manage roles.
 */
export const deleteOrganizationRoleAction = async (name: string) => {
  const organizationId = await requireRoleAdministration();

  await deleteOrganizationRole({ db, organizationId, name });

  revalidatePath('/dashboard', 'layout');
};
