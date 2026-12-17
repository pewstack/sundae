import type { AppDefinition } from './AppDefinition';
import { createNavigationResolver } from './AppNavigation';

const checkPermissions = (app: AppDefinition) => {
  const keys = new Set<string>();
  for (const { key } of app.permissions ?? []) {
    if (keys.has(key)) {
      throw new Error(`Duplicate permission in "${app.id}": ${key}`);
    }
    keys.add(key);
  }

  for (const item of [...(app.home?.sections ?? []), ...(app.contributes ?? [])]) {
    if ('permission' in item && item.permission !== undefined && !keys.has(item.permission)) {
      throw new Error(`Undeclared permission in "${app.id}": ${item.permission}`);
    }
  }
};

/**
 * Resolves which of the installed apps a deployment runs.
 * @param options Registry settings.
 * @param options.installed Every app package the host has linked in.
 * @param options.enabled Identifiers to enable, or `undefined` to run all installed apps.
 * @returns A registry over the apps this deployment runs.
 * @throws {Error} When apps have invalid IDs, dependencies, permissions or menu entries.
 */
export const createAppRegistry = <Key extends string>(options: {
  installed: readonly AppDefinition<Key>[];
  enabled?: readonly string[];
}) => {
  const { installed, enabled } = options;
  const installedIds = new Set<string>();

  for (const app of installed) {
    if (installedIds.has(app.id)) {
      throw new Error(`Duplicate app ID: ${app.id}`);
    }

    installedIds.add(app.id);
  }

  const unknown = enabled?.filter((id) => !installedIds.has(id)) ?? [];

  if (unknown.length > 0) {
    throw new Error(`No installed app package provides: ${unknown.join(', ')}`);
  }

  const enabledIds = enabled === undefined ? installedIds : new Set(enabled);

  /**
   * Reports whether this deployment runs the app.
   * @param id App identifier to look up.
   * @returns Whether the app is installed and enabled.
   */
  const isEnabled = (id: string) => enabledIds.has(id);
  const apps = installed.filter((app) => isEnabled(app.id));

  for (const app of apps) {
    const missing = app.depends_on?.filter((id) => !isEnabled(id));

    if (missing?.length) {
      throw new Error(`Missing dependencies for "${app.id}": ${missing.join(', ')}`);
    }

    checkPermissions(app);
  }

  return {
    /** Apps this deployment runs, in installation order */
    apps,
    isEnabled,
    navigationFor: createNavigationResolver(apps),
  };
};

/** Registry over the apps a deployment runs */
export type AppRegistry = ReturnType<typeof createAppRegistry>;
