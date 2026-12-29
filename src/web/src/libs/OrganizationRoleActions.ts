'use server';

import {
  deleteOrganizationRole,
  listOrganizationRoles,
  upsertOrganizationRole,
} from '@sundae/app-organizations/queries';
import { RoleValidation } from '@sundae/app-organizations/validations';
import type { PermissionSet } from '@sundae/libs/registry';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

/**
 * Requires that the caller may manage roles in the requested organization.
 *
 * The roles themselves are written through this app's own store, because
 * Better Auth's role endpoints refuse any name a built-in role already uses
 * and `member` is precisely the row a tenant must be able to configure.
 * Whether the caller may do so is still Better Auth's decision.
 * @param organizationId - Organization shown in the editor.
 * @throws {Error} When no organization is active, or the role may not manage roles.
 */
const requireRoleAdministration = async (organizationId: string) => {
  if (!(await organizationPermissions(organizationId).can('ac', 'create'))) {
    throw new Error('Not allowed to manage roles');
  }
};

/**
 * Reads the roles the active organization defines.
 *
 * The built-in roles are not listed: they are the same in every tenant and
 * carry no stored grant. A row named `member` is listed, since configuring it
 * is what gives the default role its permissions.
 * @param organizationId - Organization to read.
 * @returns Each role with what it grants.
 */
export const listOrganizationRolesAction = async (organizationId: string) =>
  (await organizationPermissions(organizationId).can('organizations.settings', 'read'))
    ? await listOrganizationRoles({ db, organizationId })
    : [];

/**
 * Creates an organization role or replaces what it grants.
 * @param organizationId - Organization shown in the editor.
 * @param input - Role name and the permissions it carries.
 * @throws {Error} When the name is reserved, or the caller may not manage roles.
 */
export const saveOrganizationRoleAction = async (
  organizationId: string,
  input: {
    name: string;
    permissions: PermissionSet;
  },
) => {
  await requireRoleAdministration(organizationId);
  const { name, permissions } = RoleValidation.parse(input);

  await upsertOrganizationRole({ db, organizationId, name, permissions });

  revalidateDashboard();
};

/**
 * Deletes a custom organization role, moving whoever held it back to `member`.
 * @param organizationId - Organization shown in the editor.
 * @param name - Role to delete.
 * @throws {Error} When the name is built in, or the caller may not manage roles.
 */
export const deleteOrganizationRoleAction = async (organizationId: string, name: string) => {
  await requireRoleAdministration(organizationId);

  await deleteOrganizationRole({ db, organizationId, name });

  revalidateDashboard();
};
