import { findChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { plannerPlanTable, plannerServiceTypeTable } from '../db';
import { plannerResources } from '../permissions';
import { dateAtOffset, localDate } from '../Schedule';

const serviceTypeId = 'b6bf1dd0-9952-4338-aea5-33a0a9de9001';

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
            id: serviceTypeId,
            name: 'Sunday worship',
            venue: 'Sanctuary',
            timezone: 'UTC',
            time: '10:00',
          })
          .onConflictDoNothing();
        const today = localDate('UTC');
        const sunday = dateAtOffset(today, 7 - new Date(today).getUTCDay());
        await db
          .insert(plannerPlanTable)
          .values({
            churchId,
            serviceTypeId,
            id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9002',
            date: sunday,
            timezone: 'UTC',
            venue: 'Sanctuary',
            title: 'The good Samaritan',
            theme: 'Love your neighbour',
            series: 'Encounters in Luke',
            scripture: 'Luke 10:25–37',
            notes: '',
            times: [
              {
                id: crypto.randomUUID(),
                kind: 'rehearsal',
                dayOffset: 0,
                time: '09:00',
                minutes: 45,
                label: 'Band',
              },
              {
                id: crypto.randomUUID(),
                kind: 'service',
                dayOffset: 0,
                time: '10:00',
                minutes: 60,
                label: '',
              },
            ],
          })
          .onConflictDoNothing();
        const current = await findChurchRole({ db, churchId, name: 'member' });
        await upsertChurchRole({
          db,
          churchId,
          name: 'member',
          permissions: {
            ...current,
            [plannerResources.serviceTypes]: ['read'],
            [plannerResources.plans]: ['read'],
          },
        });
      }),
    );
  },
};
