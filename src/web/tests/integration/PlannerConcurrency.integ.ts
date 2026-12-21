import { expect, test } from '@playwright/test';
import { setChurchMembership } from '@sundae/app-churches/queries';
import { changeSchedule } from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import { waitForBlockedQueries, withPostgres } from './PostgresFixture';
import { initializeSongs } from './SongsFixture';

async function assignReader(db: Database) {
  await initializeSongs(async (sql) => await db.$client.query(sql));
  const id = crypto.randomUUID();
  const positionId = crypto.randomUUID();
  await db.$client.query(`
    INSERT INTO church_app (id, church_id, app_id, enabled) VALUES ('planner-north', 'north', 'planner', true);
    UPDATE church_role SET permission = '{"planner.plans":["read"]}' WHERE id = 'north-member';
    INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
      VALUES ('north', 'sunday', 'Sunday', '', 'UTC', '09:00');
    INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
      VALUES ('north', '${id}', 'sunday', CURRENT_DATE + 7, 'UTC', 'Sunday', '', '', '', '',
        '[{"id":"service","dayOffset":0,"kind":"service","time":"09:00","label":""}]');
    INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status)
      VALUES ('north', '${id}', '${positionId}', 'Piano', 'reader', '["two","north-reader"]', 'assigned');
  `);
  return { id, positionId };
}

test.describe('Planner dispatch', () => {
  test('waits for church membership removal without deadlocking or sending a request', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      const recipients: string[] = [];
      // Queue removal first, then dispatch, behind the same organization membership lock.
      const pending = await db.transaction(async (tx) => {
        await tx.execute("SELECT id FROM organization_member WHERE id = 'two' FOR UPDATE");
        const removal = setChurchMembership({
          db,
          churchId: 'north',
          organizationId: 'org',
          memberId: 'two',
          assigned: false,
        });
        await waitForBlockedQueries(db, 1);
        const request = changeSchedule({
          db,
          churchId: 'north',
          userId: 'editor',
          locale: 'en',
          change: { type: 'request', id, positionId, version: 1 },
          reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
          dispatch: async (message) => {
            recipients.push(message.to);
            return await Promise.resolve('sent' as const);
          },
        });
        await waitForBlockedQueries(db, 2);
        return { removal, request };
      });
      const [, result] = await Promise.all([pending.removal, pending.request]);
      expect(result).toBe('unavailable');
      expect(recipients).toHaveLength(0);
    });
  });
});
