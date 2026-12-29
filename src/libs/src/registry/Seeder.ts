import type { AppCatalog } from './AppCatalog';
import type { AppRuntime } from './AppRuntime';

/**
 * Shared state a seeder reads and extends: the platform services every
 * seeder writes through, the apps this deployment offers, and what seeders
 * before it produced, keyed by their own app ID.
 */
export type SeedContext = {
  runtime: AppRuntime;
  catalog: AppCatalog;
  ids: Record<string, unknown>;
};

/**
 * One app's seed logic. `run` receives what seeders before it produced and
 * returns what seeders after it may need, kept in the runner's output under
 * this seeder's own `appId`.
 *
 * An app with nothing to seed exports `null` in its place, so leaving one out
 * is a deliberate, visible choice rather than a silent gap.
 */
export type Seeder<TOutput = unknown> = {
  appId: string;
  run: (context: SeedContext) => Promise<TOutput>;
};

/**
 * Reads what an earlier seeder produced, for one that depends on it.
 *
 * The registrations list is what actually enforces order, so this is a
 * guard against that list drifting out of sync rather than the thing
 * deciding it: a missing entry means two seeders were registered out of
 * dependency order, or the dependency was skipped.
 * @param ids - Accumulated output so far.
 * @param appId - App whose output to read.
 * @returns The output that app's seeder returned.
 * @throws {Error} When the app has not seeded yet.
 */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- TOutput is instantiated explicitly at each call site (e.g. requireSeed<ChurchesSeed>(ids, 'churches')) to type a prior seeder's trusted output.
export const requireSeed = <TOutput>(ids: Record<string, unknown>, appId: string): TOutput => {
  if (!(appId in ids)) {
    throw new Error(`Seeder for "${appId}" must run before reading its output`);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Trusted output from an earlier seeder in this same run, not external input.
  return ids[appId] as TOutput;
};

/**
 * Runs seeders in dependency order, skipping any app this deployment does not
 * offer and threading each seeder's output to the ones that follow.
 * @param options - Runner settings.
 * @param options.runtime - Platform services passed to every seeder.
 * @param options.catalog - Apps this deployment offers.
 * @param options.seeders - Seeders to run, in dependency order.
 * @returns Every seeder's output, keyed by its `appId`. A skipped app is absent.
 */
export const runSeeders = async (options: {
  runtime: AppRuntime;
  catalog: AppCatalog;
  seeders: readonly Seeder[];
}) => {
  const { runtime, catalog } = options;
  const ids: Record<string, unknown> = {};

  // A seeder may read an earlier one's output through `ids`, so these run in
  // registration order rather than in parallel.
  /* oxlint-disable no-await-in-loop */
  for (const seeder of options.seeders) {
    if (!catalog.offers(seeder.appId)) {
      continue;
    }

    ids[seeder.appId] = await seeder.run({ runtime, catalog, ids });
  }
  /* oxlint-enable no-await-in-loop */

  return ids;
};
