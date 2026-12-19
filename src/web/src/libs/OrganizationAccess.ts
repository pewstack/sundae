import { createAccessControl } from 'better-auth/plugins/access';
import { appCatalog } from '@/libs/Apps';

/**
 * Everything a role can be granted: the resources the offered apps declare,
 * alongside the tenancy actions Better Auth decides for itself.
 *
 * App resources are read from the catalog rather than listed here, so
 * declaring a permission in an app package is all it takes to make it
 * grantable.
 */
const statements = {
  ...appCatalog.statements,
  organization: ['update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  ac: ['create', 'read', 'update', 'delete'],
} as const;

export const organizationAccessControl = createAccessControl(statements);

const tenancy = {
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  ac: ['create', 'read', 'update', 'delete'],
} as const;

/**
 * The built-in roles, and only those. An owner and an admin hold every
 * declared permission, so neither can fall behind a newly declared resource;
 * what separates them is deleting the organization and handing it on.
 *
 * `member` grants nothing. Dynamic access control merges the stored
 * `organization_role` row named `member` into it, which makes that row the
 * whole truth about what a plain member may do.
 */
export const organizationAccessRoles = {
  owner: organizationAccessControl.newRole({
    ...appCatalog.fullPermissions,
    ...tenancy,
    organization: ['update', 'delete'],
  }),
  admin: organizationAccessControl.newRole({
    ...appCatalog.fullPermissions,
    ...tenancy,
    organization: ['update'],
  }),
  member: organizationAccessControl.newRole({}),
};
