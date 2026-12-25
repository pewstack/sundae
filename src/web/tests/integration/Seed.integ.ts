import { expect, test } from '@playwright/test';
import { churchMemberTable, churchRoleTable } from '@sundae/app-churches/db';
import { findChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import { counterTable } from '@sundae/app-counter/db';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import { plannerPlanTable } from '@sundae/app-planner/db';
import { plannerApp } from '@sundae/app-planner/definition';
import { plannerRights } from '@sundae/app-planner/permissions';
import { changePlanner, readPlanner, readPlannerMusic } from '@sundae/app-planner/queries';
import { songTable } from '@sundae/app-songs/db';
import { changeSongs } from '@sundae/app-songs/queries';
import { userTable } from '@sundae/app-users/db';
import { createLogger } from '@sundae/libs/logger';
import { fullPermissionSet, requireSeed } from '@sundae/libs/registry';
import type { ObjectStorage } from '@sundae/libs/storage';
import { eq } from 'drizzle-orm';
import { seedScenario } from '../../../../scripts/seed/Scenario';
import { openStore } from './StoreFixture';

const noopStorage: ObjectStorage = {
  put: async () => {
    await Promise.resolve();
  },
  get: async () => {
    await Promise.resolve();
  },
  remove: async () => {
    await Promise.resolve();
  },
};

const admin = plannerRights(fullPermissionSet([plannerApp]));
const publishedOnly = plannerRights({ 'planner.plans': ['read'] });
const upcoming = { tab: 'upcoming', page: 0 } as const;

async function openScenario() {
  const store = await openStore('TRUNCATE counter;');
  const logger = await createLogger({ level: 'error' });
  const runtime = { db: store.db, logger, storage: noopStorage };
  return {
    ...store,
    seed: async (offered: string[]) => await seedScenario(runtime, offered),
  };
}

test.describe('seed scenario', () => {
  let store: Awaited<ReturnType<typeof openScenario>>;

  test.beforeAll(async () => {
    store = await openScenario();
  });

  test.beforeEach(async () => {
    await store.reset();
  });

  test.afterAll(async () => {
    await store.close();
  });

  test('creates the editor/reader scenario and is safe to rerun', async () => {
    const first = await store.seed(['counter', 'songs', 'planner']);
    const church = requireSeed<ChurchesSeed>(first, 'churches');

    const accounts = await store.db.select().from(userTable).orderBy(userTable.email);
    expect(accounts.map((account) => account.email)).toEqual([
      'editor@sundae.sample',
      'reader@sundae.sample',
    ]);

    const memberships = await store.db
      .select({ role: organizationMemberTable.role })
      .from(organizationMemberTable)
      .orderBy(organizationMemberTable.role);
    expect(memberships.map((membership) => membership.role)).toEqual(['member', 'owner']);

    const { east, west } = church.churches;

    const churchMembers = await store.db
      .select({ userId: churchMemberTable.userId, role: churchMemberTable.role })
      .from(churchMemberTable);
    expect(churchMembers).toContainEqual({ userId: church.editorId, role: 'admin' });
    expect(churchMembers).toContainEqual({ userId: church.readerId, role: 'member' });

    await Promise.all(
      [east, west].map(async ({ churchId }) => {
        const memberGrant = await findChurchRole({ db: store.db, churchId, name: 'member' });
        expect(memberGrant?.['songs.library']).toEqual(['read']);
        expect(memberGrant?.['planner.plans']).toEqual(['read']);
        expect(memberGrant?.['planner.publication']).toBeUndefined();
        expect(memberGrant?.['planner.scheduling']).toBeUndefined();
      }),
    );

    // The editor published through the real Songs seeder; the reader cannot change it.
    const blocked = await changeSongs({
      db: store.db,
      churchId: east.churchId,
      userId: church.readerId,
      canEdit: false,
      change: {
        type: 'archive',
        songId: 'a1b2c3d4-0002-4000-8000-000000000002',
        version: 1,
        archived: true,
      },
    });
    expect(blocked).toBe('unavailable');

    const counterRows = await store.db.select().from(counterTable);
    expect(counterRows).toHaveLength(1);

    // Rerunning must not duplicate the sample records.
    await store.seed(['counter', 'songs', 'planner']);

    await Promise.all(
      [east, west].map(async ({ churchId }) => {
        const songRows = await store.db
          .select()
          .from(songTable)
          .where(eq(songTable.churchId, churchId));
        expect(songRows).toHaveLength(1);

        const scope = { db: store.db, churchId, view: upcoming };
        const editor = await readPlanner({
          ...scope,
          rights: admin,
          coordinatorId: church.editorId,
        });
        expect(editor?.types).toHaveLength(1);
        expect(editor?.plans.map((plan) => plan.publication)).toEqual(['published', 'draft']);
        expect(editor?.plans[0]?.coverage).toEqual({ accepted: 0, required: 1 });

        const reader = await readPlanner({ ...scope, rights: publishedOnly });
        expect(reader?.plans).toHaveLength(1);
        const published = reader?.plans[0];
        if (!published) {
          throw new Error('Missing published plan');
        }
        const songs = { userId: church.readerId, canEdit: false };
        const detail = await readPlanner({
          ...scope,
          rights: publishedOnly,
          songs,
          view: { ...upcoming, plan: published.id },
        });
        if (!detail?.active) {
          throw new Error('Missing service order');
        }
        const music = await readPlannerMusic({
          db: store.db,
          churchId,
          rights: publishedOnly,
          songs,
          target: { source: 'published', id: published.id, version: detail.active.version },
        });
        expect(music?.charts.map((chart) => chart.songId)).toEqual([songRows[0]?.id]);
      }),
    );

    const recounted = await store.db.select().from(counterTable);
    expect(recounted).toHaveLength(1);
    expect(recounted[0]?.count).toBe(counterRows[0]?.count);

    const rechurched = await store.db.select().from(churchMemberTable);
    expect(rechurched).toHaveLength(4);

    const roleRows = await store.db.select().from(churchRoleTable);
    expect(roleRows).toHaveLength(2);
  });

  test('preserves local edits and the published order when seeding without Songs', async () => {
    const church = requireSeed<ChurchesSeed>(await store.seed(['planner']), 'churches');
    const scope = { db: store.db, churchId: church.churches.east.churchId };
    const reader = await readPlanner({
      ...scope,
      rights: publishedOnly,
      view: upcoming,
    });
    const view = { ...upcoming, plan: reader?.plans[0]?.id };
    const original = await readPlanner({
      ...scope,
      rights: publishedOnly,
      view,
    });
    const active = original?.active;
    if (!active) {
      throw new Error('Missing published plan');
    }
    expect(active.order.items.some((item) => item.kind === 'reading')).toBe(true);
    expect(active.order.items.some((item) => item.revisionId)).toBe(false);
    const edit = await changePlanner({
      ...scope,
      userId: church.editorId,
      rights: admin,
      change: {
        type: 'order',
        id: active.id,
        version: active.version,
        order: { ...active.order, targetMinutes: 55 },
      },
    });
    expect(edit).toBe('ok');
    await store.seed(['planner']);
    const draft = await readPlanner({ ...scope, rights: admin, view });
    expect(draft?.active?.order.targetMinutes).toBe(55);
    const published = await readPlanner({
      ...scope,
      rights: publishedOnly,
      view,
    });
    expect(published?.active).toEqual(active);
  });

  test('skips plans and permissions when Planner is unavailable', async () => {
    const result = await store.seed(['songs']);
    const { churches } = requireSeed<ChurchesSeed>(result, 'churches');
    expect(result).not.toHaveProperty('planner');
    expect(await store.db.select().from(plannerPlanTable)).toHaveLength(0);
    const member = await findChurchRole({
      db: store.db,
      churchId: churches.east.churchId,
      name: 'member',
    });
    expect(member?.['planner.plans']).toBeUndefined();
  });
});
