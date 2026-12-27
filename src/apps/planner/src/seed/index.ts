import { findChurchRole, upsertChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import type { SeededChart, SongsSeed } from '@sundae/app-songs/seed';
import type { UsersSeed } from '@sundae/app-users/seed';
import type { DbExecutor } from '@sundae/libs/db';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { plannerPlanTable, plannerPositionTable, plannerServiceTypeTable } from '../db';
import { newItem } from '../Order';
import { plannerResources } from '../permissions';
import { dateAtOffset, localDate } from '../Schedule';

const service = {
  id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9001',
  name: 'Sunday worship',
  venue: 'Sanctuary',
  timezone: 'UTC',
  time: '10:00',
};

const planId = 'b6bf1dd0-9952-4338-aea5-33a0a9de9002';

function sundayPlan(options: {
  churchId: string;
  speaker: string;
  id: string;
  date: string;
  scripture: string;
  title: string;
  theme: string;
  chart?: SeededChart;
}): typeof plannerPlanTable.$inferInsert {
  const { chart, ...plan } = options;
  return {
    ...plan,
    serviceTypeId: service.id,
    timezone: service.timezone,
    venue: service.venue,
    series: 'Encounters in Luke',
    notes: '',
    times: [
      {
        id: crypto.randomUUID(),
        kind: 'rehearsal',
        dayOffset: 0,
        time: '09:00',
        label: 'Band',
        minutes: 45,
      },
      {
        id: crypto.randomUUID(),
        kind: 'service',
        dayOffset: 0,
        time: service.time,
        label: '',
        minutes: 45,
      },
    ],
    order: {
      targetMinutes: 45,
      items: [
        { ...newItem(), title: 'Welcome and prayer', duration: 300, cue: 'Fade the house music' },
        {
          ...newItem(),
          kind: 'reading',
          title: plan.scripture,
          duration: 300,
          technical: 'Lectern mic',
        },
        { ...newItem(), title: plan.title, leader: plan.speaker, duration: 1500 },
        {
          ...newItem(),
          kind: 'song',
          ...(chart ?? { title: 'Be Thou My Vision' }),
          placement: 'response',
          duration: 300,
        },
        { ...newItem(), title: 'Blessing and dismissal', duration: 300 },
      ],
    },
  };
}

async function seedChurch(options: {
  db: DbExecutor;
  churchId: string;
  speaker: string;
  sunday: string;
  chart?: SeededChart;
}) {
  const { db, churchId, speaker, sunday, chart } = options;
  // Create the series once so reseeding preserves local edits.
  const [created] = await db
    .insert(plannerServiceTypeTable)
    .values({ ...service, churchId })
    .onConflictDoNothing()
    .returning({ id: plannerServiceTypeTable.id });
  if (!created) {
    return;
  }

  const member = { db, churchId, name: 'member' };
  const current = await findChurchRole(member);
  await upsertChurchRole({
    ...member,
    permissions: { ...current, [plannerResources.plans]: ['read'] },
  });

  await db.insert(plannerPlanTable).values([
    sundayPlan({
      churchId,
      speaker,
      id: planId,
      date: sunday,
      title: 'Who is my neighbor?',
      scripture: 'Luke 10:25–37',
      theme: 'Mercy',
      chart,
    }),
    sundayPlan({
      churchId,
      speaker,
      id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9003',
      date: dateAtOffset(sunday, 7),
      title: 'A place at the table',
      scripture: 'Luke 14:12–24',
      theme: 'Hospitality',
    }),
  ]);
  await db.insert(plannerPositionTable).values({
    churchId,
    planId,
    id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9004',
    name: 'Sound engineer',
    group: 'Production',
  });
}

/** Creates two consecutive Sunday plans for editors and readers. */
export const seeder: Seeder = {
  appId: 'planner',
  run: async ({ runtime, ids }) => {
    const { churches, enabledAppIds } = requireSeed<ChurchesSeed>(ids, 'churches');
    if (!enabledAppIds.includes('planner')) {
      return;
    }
    const { editor } = requireSeed<UsersSeed>(ids, 'users').accounts;
    const charts = enabledAppIds.includes('songs')
      ? requireSeed<SongsSeed>(ids, 'songs')
      : undefined;
    const now = new Date();
    const sunday = dateAtOffset(localDate(service.timezone, now), 7 - now.getUTCDay());

    await Promise.all(
      Object.values(churches).map(async ({ churchId }) => {
        await runtime.db.transaction(async (db) => {
          await seedChurch({
            db,
            churchId,
            speaker: editor.name,
            sunday,
            chart: charts?.get(churchId),
          });
        });
      }),
    );
  },
};
