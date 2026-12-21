import { churchesApp } from '@sundae/app-churches/definition';
import { seeder as churchesSeeder } from '@sundae/app-churches/seed';
import { counterApp } from '@sundae/app-counter/definition';
import { seeder as counterSeeder } from '@sundae/app-counter/seed';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { seeder as organizationsSeeder } from '@sundae/app-organizations/seed';
import { plannerApp } from '@sundae/app-planner/definition';
import { songsApp } from '@sundae/app-songs/definition';
import { seeder as songsSeeder } from '@sundae/app-songs/seed';
import { usersApp } from '@sundae/app-users/definition';
import { seeder as usersSeeder } from '@sundae/app-users/seed';
import type { AppRuntime } from '@sundae/libs/registry';
import { createAppCatalog, runSeeders } from '@sundae/libs/registry';
import { sundaeConfig } from '../../sundae.config';

/**
 * Seeds the shared sample scenario — two accounts, an organization, a church
 * and whatever optional apps this deployment offers — against an already
 * open runtime. Used by both `scripts/seed.ts` and `scripts/demo-reset.ts`,
 * so both commands build the exact same data.
 * @param runtime The database, logger and storage to seed into.
 * @returns Each seeder's output, keyed by app id.
 */
export const seedScenario = async (runtime: AppRuntime) => {
  const catalog = createAppCatalog({
    installed: [usersApp, organizationsApp, churchesApp, counterApp, songsApp, plannerApp],
    offered: sundaeConfig.settings.apps,
  });

  const seeders = [usersSeeder, organizationsSeeder, churchesSeeder, songsSeeder, counterSeeder];

  return await runSeeders({ runtime, catalog, seeders });
};
