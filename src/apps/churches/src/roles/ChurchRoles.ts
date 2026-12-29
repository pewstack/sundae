import type { AppDefinition, PermissionSet } from '@sundae/libs/registry';
import { fullPermissionSet, limitToApps } from '@sundae/libs/registry';

/**
 * The whole fixed vocabulary of a church. A church admin holds everything the
 * church's apps declare; a church member holds nothing until an admin
 * configures the role. Anything else is a custom role the church defines.
 */
export const builtInChurchRoles = ['admin', 'member'] as const;

export type BuiltInChurchRole = (typeof builtInChurchRoles)[number];

/**
 * Reports whether a church role name is reserved for a fixed built-in role.
 *
 * `member` is absent: it is built in, but its permissions are configured.
 * @param name - Role name to check.
 * @returns Whether a custom role may not take the name.
 */
export const isReservedChurchRoleName = (name: string) => name === 'admin';

/**
 * Reports whether an organization role reaches every church as its admin.
 * @param organizationRole - Role in the organization above the church, or `null` without membership.
 * @returns Whether the organization role overrides the stored church membership.
 */
export const inheritsChurchAdmin = (organizationRole: string | null) =>
  organizationRole === 'owner' || organizationRole === 'admin';

/**
 * Resolves the role a user holds in one church.
 *
 * An explicit membership is the normal path in. Organization owners and
 * admins additionally reach every church their organization runs, so nobody
 * can be locked out of a church their tenant owns.
 * @param options - Roles the user holds.
 * @param options.organizationRole - Role in the organization above the church, or `null` without membership.
 * @param options.churchRole - Role recorded on the church membership, or `null` without one.
 * @returns The role to act with, or `null` when the user may not open the church.
 */
export const resolveChurchRole = (options: {
  organizationRole: string | null;
  churchRole: string | null;
}) => {
  if (options.organizationRole === null) {
    return null;
  }

  if (inheritsChurchAdmin(options.organizationRole)) {
    return 'admin';
  }

  return options.churchRole;
};

/**
 * Resolves what a role may do in a church.
 *
 * A church admin holds everything its running apps declare, derived rather
 * than stored, so a newly declared resource is covered at once. Any other
 * role holds what its stored grant names, narrowed to the apps the church
 * actually runs: a permission for an app that is switched off grants nothing.
 * @param options - Resolution inputs.
 * @param options.role - Role held in the church.
 * @param options.grant - Permissions stored for a custom or configured role.
 * @param options.apps - Apps that run in this church.
 * @returns The permissions to decide with.
 */
export const permissionsForChurchRole = <TransKey extends string>(options: {
  role: string;
  grant?: PermissionSet | null;
  apps: readonly AppDefinition<TransKey>[];
}): PermissionSet =>
  options.role === 'admin'
    ? fullPermissionSet(options.apps)
    : limitToApps(options.grant ?? {}, options.apps);

/**
 * Reports whether a role may change a church's settings by virtue of its name.
 * @param role - Role held in the church.
 * @returns Whether the role administers the church.
 */
export const managesChurch = (role: string) => role === 'admin';
