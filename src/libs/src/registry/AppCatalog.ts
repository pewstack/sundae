import type { AppDefinition } from './AppDefinition';
import { fullPermissionSet, permissionStatements } from './Permissions';

const checkPermissions = (app: AppDefinition) => {
  const keys = new Set<string>();

  for (const { key, actions } of app.permissions ?? []) {
    if (keys.has(key)) {
      throw new Error(`Duplicate permission in "${app.id}": ${key}`);
    }

    if (!key.startsWith(`${app.id}.`)) {
      throw new Error(`Permission in "${app.id}" must be namespaced to it: ${key}`);
    }

    if (actions.length === 0) {
      throw new Error(`Permission without actions in "${app.id}": ${key}`);
    }

    keys.add(key);
  }
};

/**
 * Collects the apps a deployment offers its churches.
 *
 * Offering an app says only that a church may run it. Which churches actually
 * do is per-church state, resolved by `resolveEnabledApps` on each request.
 * Required apps carry the platform itself, so they are offered whether or not
 * the deployment names them.
 * @param options - Catalog settings.
 * @param options.installed - Every app package the host has linked in.
 * @param options.offered - Identifiers to offer beyond the required apps, or `undefined` to offer every installed app.
 * @returns A catalog over the apps this deployment offers.
 * @throws {Error} When apps have invalid IDs, dependencies or permissions.
 */
export const createAppCatalog = <TransKey extends string>(options: {
  installed: readonly AppDefinition<TransKey>[];
  offered?: readonly string[];
}) => {
  const { installed, offered } = options;
  const installedIds = new Set<string>();

  for (const app of installed) {
    if (installedIds.has(app.id)) {
      throw new Error(`Duplicate app ID: ${app.id}`);
    }

    installedIds.add(app.id);
  }

  const unknown = offered?.filter((id) => !installedIds.has(id)) ?? [];

  if (unknown.length > 0) {
    throw new Error(`No installed app package provides: ${unknown.join(', ')}`);
  }

  const required = installed.filter((app) => app.required).map((app) => app.id);
  const offeredIds = offered === undefined ? installedIds : new Set([...required, ...offered]);

  /**
   * Reports whether this deployment lets a church run the app.
   * @param id - App identifier to look up.
   * @returns Whether the app is installed and offered.
   */
  const offers = (id: string) => offeredIds.has(id);
  const apps = installed.filter((app) => offers(app.id));

  for (const app of apps) {
    const missing = app.depends_on?.filter((id) => !offers(id));

    if (missing?.length) {
      throw new Error(`Missing dependencies for "${app.id}": ${missing.join(', ')}`);
    }

    checkPermissions(app);
  }

  return {
    /** Apps this deployment offers, in installation order */
    apps,
    offers,
    /** Every resource the offered apps declare, with the actions it offers */
    statements: permissionStatements(apps),
    /** The grant an owner or an admin holds: everything the offered apps declare */
    fullPermissions: fullPermissionSet(apps),
  };
};

/** Catalog over the apps a deployment offers */
export type AppCatalog = ReturnType<typeof createAppCatalog>;
