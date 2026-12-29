import type { AppDefinition } from './AppDefinition';

/** The part of a catalog enablement needs, so a caller can pass a plain list. */
export type AppEnablementCatalog<TransKey extends string = string> = {
  apps: readonly AppDefinition<TransKey>[];
};

const withMetDependencies = <TransKey extends string>(apps: readonly AppDefinition<TransKey>[]) => {
  const present = new Set(apps.map((app) => app.id));

  return apps.filter((app) => (app.depends_on ?? []).every((id) => present.has(id)));
};

const reachable = (start: string, edgesFrom: (id: string) => readonly string[]) => {
  const seen = new Set([start]);
  const stack = [start];

  while (stack.length > 0) {
    const id = stack.pop();

    if (id === undefined) {
      continue;
    }

    for (const neighbor of edgesFrom(id)) {
      if (!seen.has(neighbor)) {
        seen.add(neighbor);
        stack.push(neighbor);
      }
    }
  }

  return seen;
};

/**
 * Finds the apps that must switch together with an app.
 *
 * Two apps belong to the same group when each depends on the other, directly
 * or through a chain: enabling or disabling one without the rest would leave
 * the group half-satisfied and stuck. An app with no cycle back to it forms a
 * group of one.
 * @param apps - Catalog apps to search.
 * @param appId - App whose group to find.
 * @returns Identifiers in the same dependency group as `appId`, including it.
 */
export const dependencyGroup = <TransKey extends string>(
  apps: readonly AppDefinition<TransKey>[],
  appId: string,
) => {
  const dependsOn = new Map(apps.map((app) => [app.id, app.depends_on ?? []]));
  const dependedOnBy = new Map<string, string[]>();

  for (const app of apps) {
    for (const id of app.depends_on ?? []) {
      const dependents = dependedOnBy.get(id) ?? [];
      dependents.push(app.id);
      dependedOnBy.set(id, dependents);
    }
  }

  const dependencies = reachable(appId, (id) => dependsOn.get(id) ?? []);
  const dependents = reachable(appId, (id) => dependedOnBy.get(id) ?? []);

  return [...dependencies].filter((id) => dependents.has(id));
};

/**
 * Resolves which of a church's enabled apps actually run.
 *
 * An app runs when the deployment offers it, the church enabled it and every
 * app it depends on also runs. Dropping an app can leave another one without
 * its dependency, so the set is narrowed until it stops changing: switching
 * Services off stops Scheduling too, rather than leaving it half-running.
 * A required app always runs, so no church records a choice about it.
 * @param options - Resolution inputs.
 * @param options.catalog - Apps this deployment offers.
 * @param options.enabledIds - App identifiers the church enabled.
 * @returns The apps that run, in catalog order.
 */
export const resolveEnabledApps = <TransKey extends string>(options: {
  catalog: AppEnablementCatalog<TransKey>;
  enabledIds: Iterable<string>;
}) => {
  const enabled = new Set(options.enabledIds);
  let apps = options.catalog.apps.filter((app) => app.required === true || enabled.has(app.id));
  let settled = false;

  while (!settled) {
    const kept = withMetDependencies(apps);

    settled = kept.length === apps.length;
    apps = kept;
  }

  return apps;
};
