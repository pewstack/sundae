import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import { churchMemberTable, churchRoleTable } from '@sundae/app-churches/db';
import { findChurchRole } from '@sundae/app-churches/queries';
import type { ChurchesSeed } from '@sundae/app-churches/seed';
import { counterTable } from '@sundae/app-counter/db';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import { plannerPlanTable, plannerServiceTypeTable } from '@sundae/app-planner/db';
import { songTable } from '@sundae/app-songs/db';
import { changeSongs } from '@sundae/app-songs/queries';
import { userTable } from '@sundae/app-users/db';
import { createDbConnection } from '@sundae/libs/db';
import { createLogger } from '@sundae/libs/logger';
import { requireSeed } from '@sundae/libs/registry';
import type { ObjectStorage } from '@sundae/libs/storage';
import { eq } from 'drizzle-orm';
import { seedScenario } from '../../../../scripts/seed/Scenario';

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

async function applyMigrations(execute: (sql: string) => Promise<unknown>) {
  const folder = new URL('../../../../migrations/', import.meta.url);
  const contents = await readdir(folder);
  const files = contents.filter((file) => file.endsWith('.sql')).toSorted();
  const sources = await Promise.all(
    files.map(async (file) => await readFile(new URL(file, folder), 'utf-8')),
  );
  await execute(sources.join('\n'));
}

async function openStore() {
  const data = await PGlite.create({ extensions: { pg_trgm } });
  await applyMigrations(async (sql) => await data.exec(sql));
  const server = new PGLiteSocketServer({ db: data, port: 0 });
  await server.start();
  const db = createDbConnection({
    connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    maxConnections: 1,
  });
  const logger = await createLogger({ level: 'error' });
  return {
    db,
    seed: async (offered = ['counter', 'songs', 'planner']) =>
      await seedScenario({ db, logger, storage: noopStorage }, offered),
    close: async () => {
      await db.$client.end();
      await server.stop();
      await data.close();
    },
  };
}

test.describe('seed scenario', () => {
  test('creates the editor/reader scenario and is safe to rerun', async () => {
    const store = await openStore();

    try {
      const first = await store.seed();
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
          expect(memberGrant?.['planner.serviceTypes']).toEqual(['read']);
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

      // Rerunning must not create a second church, song or counter row.
      await store.seed();

      await Promise.all(
        [east, west].map(async ({ churchId }) => {
          const songRows = await store.db
            .select()
            .from(songTable)
            .where(eq(songTable.churchId, churchId));
          expect(songRows).toHaveLength(1);
          const types = await store.db
            .select()
            .from(plannerServiceTypeTable)
            .where(eq(plannerServiceTypeTable.churchId, churchId));
          expect(types).toMatchObject([{ name: 'Sunday worship', time: '10:00' }]);
          const plans = await store.db
            .select()
            .from(plannerPlanTable)
            .where(eq(plannerPlanTable.churchId, churchId));
          expect(plans).toMatchObject([
            { title: 'The good Samaritan', version: 1, serviceTypeId: types[0]?.id },
          ]);
        }),
      );

      const recounted = await store.db.select().from(counterTable);
      expect(recounted).toHaveLength(1);
      expect(recounted[0]?.count).toBe(counterRows[0]?.count);

      const rechurched = await store.db.select().from(churchMemberTable);
      expect(rechurched).toHaveLength(4);

      const roleRows = await store.db.select().from(churchRoleTable);
      expect(roleRows).toHaveLength(2);
    } finally {
      await store.close();
    }
  });

  test('omits service types and grants when Planner is disabled', async () => {
    const store = await openStore();
    try {
      const result = await store.seed(['counter', 'songs']);
      const church = requireSeed<ChurchesSeed>(result, 'churches');
      expect(result).not.toHaveProperty('planner');
      expect(await store.db.select().from(plannerServiceTypeTable)).toHaveLength(0);
      expect(await store.db.select().from(plannerPlanTable)).toHaveLength(0);
      const member = await findChurchRole({
        db: store.db,
        churchId: church.churches.east.churchId,
        name: 'member',
      });
      expect(member?.['planner.plans']).toBeUndefined();
      expect(member?.['planner.serviceTypes']).toBeUndefined();
    } finally {
      await store.close();
    }
  });
});
