import type { AppDefinition } from './AppDefinition';

/**
 * Resolves which of the installed apps a deployment runs.
 * @param options Registry settings.
 * @param options.installed Every app package the host has linked in.
 * @param options.enabled Identifiers to enable, or `undefined` to run all installed apps.
 * @returns A registry over the apps this deployment runs.
 * @throws {Error} When an enabled identifier matches no installed app.
 */
export const createAppRegistry = (options: {
  installed: readonly AppDefinition[];
  enabled?: readonly string[];
}) => {
  const { installed, enabled } = options;
  const unknown = enabled?.filter((id) => !installed.some((app) => app.id === id)) ?? [];

  if (unknown.length > 0) {
    throw new Error(`No installed app package provides: ${unknown.join(', ')}`);
  }

  const apps =
    enabled === undefined ? [...installed] : installed.filter((app) => enabled.includes(app.id));

  return {
    /** Apps this deployment runs, in installation order */
    apps,

    /**
     * Reports whether an app runs in this deployment.
     * @param id The app identifier to look up.
     * @returns `true` when the app is installed and enabled.
     */
    isEnabled: (id: string) => apps.some((app) => app.id === id),
  };
};

/** Registry over the apps a deployment runs */
export type AppRegistry = ReturnType<typeof createAppRegistry>;
