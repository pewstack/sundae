import { expect, test } from '@playwright/test';
import { setChurchMembership } from '@sundae/app-churches/queries';
import type { DeliveryOutcome, Dispatch } from '@sundae/app-planner/contracts';
import { changeSchedule, readPersonalSchedule } from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import { waitForBlockedQueries, withPostgres } from './PostgresFixture';
import { initializeSongs } from './SongsFixture';

async function assignReader(db: Database) {
  await initializeSongs(async (sql) => await db.$client.query(sql));
  const id = crypto.randomUUID();
  const positionId = crypto.randomUUID();
  await db.$client.query(`
    UPDATE "user" SET email_verified = true WHERE id = 'reader';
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

function pausedDispatch() {
  const started = Promise.withResolvers<string>();
  const result = Promise.withResolvers<DeliveryOutcome>();
  const dispatch: Dispatch = async (message) => {
    started.resolve(message.idempotencyKey);
    return await result.promise;
  };
  return { dispatch, started: started.promise, finish: result.resolve };
}

test.describe('Planner positions', () => {
  test('commits only one of two concurrent changes to the same group', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      const groups = ['Worship', 'Production'];
      const recipients: string[] = [];
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const writes = groups.map(
          async (group) =>
            await changeSchedule({
              db,
              churchId: 'north',
              userId: 'editor',
              locale: 'en',
              change: { type: 'regroup', id, positionId, version: 1, group },
              dispatch: async (message) => {
                recipients.push(message.to);
                return await Promise.resolve('sent' as const);
              },
            }),
        );
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      expect(recipients).toHaveLength(0);
      const rows = await db.$client.query(`
        SELECT version, group_label, user_id, status FROM planner_position
        JOIN planner_plan ON planner_plan.id = planner_position.plan_id
      `);
      expect(rows.rows).toEqual([
        {
          version: 2,
          group_label: groups[results.indexOf('ok')],
          user_id: 'reader',
          status: 'assigned',
        },
      ]);
    });
  });
});

test.describe('Planner dispatch', () => {
  test('releases the connection for edits and a volunteer response while email is pending', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      const email = pausedDispatch();
      const scope = {
        db,
        churchId: 'north',
        userId: 'editor',
        locale: 'en',
        dispatch: email.dispatch,
      };
      const request = changeSchedule({
        ...scope,
        change: { type: 'request', id, positionId, version: 1 },
        reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
      });
      try {
        await email.started;
        expect(db.$client.idleCount).toBe(db.$client.totalCount);
        const edit = { type: 'position', id, name: 'Guitar', serviceId: null, version: 2 };
        expect(await changeSchedule({ ...scope, change: edit })).toBe('ok');
        const reader = { db, churchId: 'north', userId: 'reader' };
        const inbox = await readPersonalSchedule(reader);
        const requestId = inbox?.duties[0]?.requestId;
        const reply = { type: 'respond', id, requestId, response: 'accepted' };
        expect(await changeSchedule({ ...scope, ...reader, change: reply })).toBe('ok');
      } finally {
        email.finish('sent');
        await request;
      }
      const row = await db.$client.query(
        'SELECT status, outcome FROM planner_position JOIN planner_delivery USING (request_id)',
      );
      expect(row.rows).toStrictEqual([{ status: 'accepted', outcome: 'sent' }]);
    });
  });

  test('keeps a stale completion from finalizing a retry with the same provider key', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      const original = pausedDispatch();
      const retry = pausedDispatch();
      const scope = {
        db,
        churchId: 'north',
        userId: 'editor',
        locale: 'en',
        reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
      };
      const request = changeSchedule({
        ...scope,
        change: { type: 'request', id, positionId, version: 1 },
        dispatch: original.dispatch,
      });
      const key = await original.started;
      await db.$client.query("UPDATE planner_delivery SET created_at=now()-interval '3 minutes'");
      const change = { type: 'retry', id, positionId, version: 2 };
      const recovery = changeSchedule({ ...scope, change, dispatch: retry.dispatch });
      try {
        expect(await retry.started).toBe(key);
        original.finish('failed');
        expect(await request).toBe('ok');
        const pending = await db.$client.query('SELECT outcome FROM planner_delivery');
        expect(pending.rows).toStrictEqual([{ outcome: 'sending' }]);
        const duplicate = await changeSchedule({
          ...scope,
          change: { ...change, version: 3 },
          dispatch: original.dispatch,
        });
        expect(duplicate).toBe('conflict');
      } finally {
        original.finish('failed');
        retry.finish('sent');
        await Promise.all([request, recovery]);
      }
      const sent = await db.$client.query('SELECT id, outcome FROM planner_delivery');
      expect(sent.rows).toStrictEqual([{ id: key, outcome: 'sent' }]);
    });
  });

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
