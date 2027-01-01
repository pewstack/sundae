import { findChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { plannerServiceTypeTable } from '../db';
import { plannerPermissions } from '../permissions';

export const seeder: Seeder = {
  appId: 'planner',
  run: async ({ runtime, ids }) => {
    const church = requireSeed<ChurchesSeed>(ids, 'churches');
    if (!church.enabledAppIds.includes('planner')) {
      return;
    }
    const { db } = runtime;
    await Promise.all(
      Object.values(church.churches).map(async ({ churchId }) => {
        await db
          .insert(plannerServiceTypeTable)
          .values({
            churchId,
            id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9001',
            name: 'Sunday worship',
            venue: 'Sanctuary',
            timezone: 'UTC',
            time: '10:00',
          })
          .onConflictDoNothing();
        const current = await findChurchRole({ db, churchId, name: 'member' });
        await upsertChurchRole({
          db,
          churchId,
          name: 'member',
          permissions: { ...current, [plannerPermissions[0].key]: ['read'] },
        });
      }),
    );
  },
};
