import type { AppDefinition, PermissionAction, PermissionSet } from './AppDefinition';

/**
 * Reports whether a grant covers everything an action needs.
 *
 * Containment is the only rule: a resource missing from the grant, or an
 * action the grant omits, denies. Both levels evaluate by this, so a church
 * role and an organization role never disagree about what a set means.
 * @param granted - Permissions the role holds.
 * @param required - Permissions the action asks for.
 * @returns Whether every required action is granted.
 */
export const allows = (granted: PermissionSet, required: PermissionSet) =>
  Object.entries(required).every(([resource, actions]) => {
    const held = granted[resource];

    return held !== undefined && actions.every((action) => held.includes(action));
  });

/**
 * Collects every resource the given apps declare.
 *
 * The result is the full vocabulary a deployment can grant: role editors list
 * it, and access control is declared from it, so a new app resource takes
 * effect the moment the app declares it.
 * @param apps - Apps whose resources to collect.
 * @returns Each resource key with the actions it offers.
 */
export const permissionStatements = <TransKey extends string>(
  apps: readonly AppDefinition<TransKey>[],
) => {
  const statements: Record<string, PermissionAction[]> = {};

  for (const app of apps) {
    for (const { key, actions } of app.permissions ?? []) {
      statements[key] = [...new Set([...(statements[key] ?? []), ...actions])];
    }
  }

  return statements;
};

/**
 * Builds the grant that holds everything the given apps declare.
 *
 * This is what an owner and an admin hold. It is derived rather than written
 * out, so neither can fall behind a newly declared resource.
 * @param apps - Apps whose resources to grant.
 * @returns A permission set covering every declared resource and action.
 */
export const fullPermissionSet = <TransKey extends string>(
  apps: readonly AppDefinition<TransKey>[],
): PermissionSet => permissionStatements(apps);

/**
 * Drops grants for resources the given apps do not declare.
 *
 * A church runs its own apps, so a role may name a resource that is switched
 * off there. Narrowing on read keeps a stored grant intact for when the app
 * comes back.
 * @param granted - Permissions the role holds.
 * @param apps - Apps that currently run.
 * @returns The grant limited to resources those apps declare.
 */
export const limitToApps = <TransKey extends string>(
  granted: PermissionSet,
  apps: readonly AppDefinition<TransKey>[],
): PermissionSet => {
  const declared = permissionStatements(apps);
  const limited: Record<string, readonly PermissionAction[]> = {};

  for (const [resource, actions] of Object.entries(granted)) {
    const offered = declared[resource];

    if (offered) {
      limited[resource] = actions.filter((action) => offered.includes(action));
    }
  }

  return limited;
};
