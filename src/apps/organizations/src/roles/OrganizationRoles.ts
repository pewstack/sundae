/**
 * The whole fixed vocabulary of an organization. Everything else a tenant
 * needs — a director, a coordinator — is a custom role it defines itself.
 *
 * `owner` and `admin` hold every permission the deployment declares and
 * cannot be edited. `member` holds nothing until an admin configures it, so
 * the stored role row is the whole truth about what a plain member may do.
 */
export const builtInOrganizationRoles = ['owner', 'admin', 'member'] as const;

export type BuiltInOrganizationRole = (typeof builtInOrganizationRoles)[number];

/** Built-in roles an invitation may hand out. Ownership transfers instead. */
export const grantableOrganizationRoles = ['admin', 'member'] as const;

/** Roles whose permissions are fixed, so a custom role may not take the name. */
const reservedRoleNames = new Set<string>(['owner', 'admin']);

/**
 * Reports whether a role name belongs to a built-in role that cannot change.
 *
 * `member` is deliberately absent: it is built in, but its permissions are
 * what an admin configures.
 * @param name - Role name to check.
 * @returns Whether the name is reserved for a fixed built-in role.
 */
export const isReservedRoleName = (name: string) => reservedRoleNames.has(name);

/**
 * Reports whether a role carries every permission by virtue of being built in.
 * @param role - Role held in the organization.
 * @returns Whether the role administers the organization.
 */
export const administersOrganization = (role: string) => role === 'owner' || role === 'admin';
