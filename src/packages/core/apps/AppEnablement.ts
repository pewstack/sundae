import type { AppDefinition } from './AppDefinition';

/** The part of a catalog enablement needs, so a caller can pass a plain list. */
export type AppEnablementCatalog<TransKey extends string = string> = {
  apps: readonly AppDefinition<TransKey>[];
};

const withMetDependencies = <TransKey extends string>(apps: readonly AppDefinition<TransKey>[]) => {
  const present = new Set(apps.map((app) => app.id));

  return apps.filter((app) => (app.depends_on ?? []).every((id) => present.has(id)));
};

/**
 * Resolves which of a church's enabled apps actually run.
 *
 * An app runs when the deployment offers it, the church enabled it and every
 * app it depends on also runs. Dropping an app can leave another one without
 * its dependency, so the set is narrowed until it stops changing: switching
 * Services off stops Scheduling too, rather than leaving it half-running.
 * @param options Resolution inputs.
 * @param options.catalog Apps this deployment offers.
 * @param options.enabledIds App identifiers the church enabled.
 * @returns The apps that run, in catalog order.
 */
export const resolveEnabledApps = <TransKey extends string>(options: {
  catalog: AppEnablementCatalog<TransKey>;
  enabledIds: Iterable<string>;
}) => {
  const enabled = new Set(options.enabledIds);
  let apps = options.catalog.apps.filter((app) => enabled.has(app.id));
  let settled = false;

  while (!settled) {
    const kept = withMetDependencies(apps);

    settled = kept.length === apps.length;
    apps = kept;
  }

  return apps;
};
