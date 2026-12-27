import { mock } from 'node:test';
import { expect, test } from '@playwright/test';
import { setChurchMembership } from '@sundae/app-churches/queries';
import type {
  DeliveryOutcome,
  Dispatch,
  OrderItem,
  PlannerResult,
  MediaResult,
  ServiceOrder,
} from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import { plannerRights } from '@sundae/app-planner/permissions';
import {
  changePlanner,
  changeMedia,
  changeLive,
  copyItems,
  readLive,
  previewMailing,
  previewReschedule,
  sendMailing,
  deliverNotifications,
  changeSchedule,
  automaticSchedule,
  changePreset,
  staffMatrix,
  readOverview,
  planBatch,
  readCandidates,
  readSubstitutes,
  readCompletion,
  readPersonalSchedule,
  readPlanner,
  readSongDestinations,
  saveCompletion,
} from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import { fullPermissionSet } from '@sundae/libs/registry';
import { createFileStorage } from '@sundae/libs/storage';
import { deliverEmail } from '@/libs/EmailTransport';
import { waitForBlockedQueries, withPostgres } from './PostgresFixture';
import { initializeSongs } from './SongsFixture';

const admin = plannerRights(fullPermissionSet([plannerApp]));
const readerRights = plannerRights({ 'planner.plans': ['read'] });

async function createPlan(db: Database) {
  await initializeSongs(async (sql) => await db.$client.query(sql));
  const id = crypto.randomUUID();
  const serviceId = crypto.randomUUID();
  const serviceTypeId = crypto.randomUUID();
  await db.$client.query(`
    UPDATE "user" SET email_verified = true WHERE id = 'reader';
    INSERT INTO church_app (id, church_id, app_id, enabled) VALUES ('planner-north', 'north', 'planner', true);
    UPDATE church_role SET permission = '{"planner.plans":["read"]}' WHERE id = 'north-member';
    INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
      VALUES ('north', '${serviceTypeId}', 'Sunday', '', 'UTC', '09:00');
    INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
      VALUES ('north', '${id}', '${serviceTypeId}', CURRENT_DATE + 7, 'UTC', 'Sunday', '', '', '', '',
        '[{"id":"${serviceId}","dayOffset":0,"kind":"service","time":"09:00","label":""}]');
  `);
  return { id, serviceId, serviceTypeId };
}

async function assignReader(db: Database) {
  const { id } = await createPlan(db);
  const positionId = crypto.randomUUID();
  await db.$client.query(`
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

function rateLimitedDispatch(retryAfter = '2') {
  const paused = Promise.withResolvers<number>();
  const resume = Promise.withResolvers<null>();
  let attempts = 0;
  const dispatch: Dispatch = async ({ to, idempotencyKey }, canRetry) =>
    await deliverEmail({
      apiKey: 'test-key',
      from: 'church@example.org',
      message: { to, idempotencyKey, subject: 'Request', text: 'Open My schedule' },
      canRetry,
      request: async () => {
        attempts += 1;
        return await Promise.resolve(
          attempts === 1
            ? new Response(null, { status: 429, headers: { 'Retry-After': retryAfter } })
            : Response.json({ id: 'mail-1' }),
        );
      },
      pause: async (delay) => {
        paused.resolve(delay);
        await resume.promise;
      },
    });
  return {
    dispatch,
    paused: paused.promise,
    resume: () => {
      resume.resolve(null);
    },
    attempts: () => attempts,
  };
}

async function anotherOpening(db: Database) {
  const id = crypto.randomUUID();
  const positionId = crypto.randomUUID();
  await db.$client.query(`
    INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
      SELECT church_id, '${id}', service_type_id, date, timezone, title, theme, scripture, venue, notes, times
      FROM planner_plan;
    INSERT INTO planner_position (church_id, plan_id, id, name)
      VALUES ('north', '${id}', '${positionId}', 'Slides');
  `);
  return { id, positionId, version: 1 };
}

async function rotationOpenings(db: Database) {
  const { serviceTypeId } = await createPlan(db);
  const other = crypto.randomUUID();
  // The rotations share one date and list volunteers in opposite orders.
  await db.$client.query(`
    UPDATE organization_member SET role = 'member' WHERE id = 'one';
    INSERT INTO church_member (id, church_id, user_id, role)
      VALUES ('north-coordinator', 'north', 'editor', 'coordinator');
    INSERT INTO church_role (id, church_id, name, permission)
      VALUES ('north-coordinator', 'north', 'coordinator', '{"planner.plans":["read"],"planner.scheduling":["read","write"],"planner.requests":["write"]}');
    UPDATE church_role SET permission = '{"planner.plans":["read"]}' WHERE id = 'north-editor';
    INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
      VALUES ('north', '${other}', 'Chapel', '', 'UTC', '09:00');
    INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
      SELECT church_id, gen_random_uuid(), slot.type_id, date + slot.days, timezone, title, theme, scripture, venue, notes, times
      FROM planner_plan CROSS JOIN (VALUES ('${serviceTypeId}', 7), ('${other}', 7), ('${other}', 14)) AS slot(type_id, days);
    INSERT INTO planner_position (church_id, plan_id, id, name)
      SELECT church_id, id, gen_random_uuid(), 'Piano' FROM planner_plan;
  `);
  return { serviceTypeId, other };
}

async function reviewRotation(db: Database, rotation: { serviceTypeId: string; users: string[] }) {
  const period = await db.$client.query<{ from: string; to: string }>(
    `SELECT min(date)::text AS "from", max(date)::text AS "to",
      json_agg(json_build_object('id', id, 'version', version)) AS plans
      FROM planner_plan WHERE service_type_id = $1`,
    [rotation.serviceTypeId],
  );
  const input = {
    type: 'rotate',
    name: 'Piano',
    time: null,
    every: 1,
    ...period.rows[0],
    ...rotation,
  };
  const options = {
    db,
    churchId: 'north',
    rights: admin,
    coordinatorId: 'editor',
    input,
  };
  const review = await planBatch(options);
  if (typeof review === 'string') {
    throw new TypeError(review);
  }
  expect(review.dates).toMatchObject(
    rotation.users.map((userId) => ({ userId, warnings: { overlap: false, unavailable: false } })),
  );
  return { ...options, fingerprint: review.fingerprint };
}

function manualSong(): OrderItem {
  return {
    id: crypto.randomUUID(),
    kind: 'song',
    section: 'during',
    title: 'Living hope',
    key: 'D',
    leader: 'Maya',
    duration: 240,
    serviceIds: null,
    cue: '',
    notes: '',
    music: '',
    technical: '',
  };
}

async function pinSong(db: Database) {
  const item = { ...manualSong(), revisionId: crypto.randomUUID(), sequence: [0] };
  await db.$client.query(`
    INSERT INTO song (church_id, id, title, writer, artist, credits, language, source)
      VALUES ('north', 'song', 'Living hope', '', '', '', '', '');
    INSERT INTO song_arrangement VALUES ('north', 'band', 'song', 'Band', 1);
    INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
      VALUES ('north', '${item.revisionId}', 'band', 1, '{"title":"Living hope","key":"D","chart":"[D]"}', '', 'Jo');
  `);
  const order = { targetMinutes: null, items: [item] };
  await db.$client.query('UPDATE planner_plan SET service_order = $1', [JSON.stringify(order)]);
  return order;
}

async function pastPlan(db: Database) {
  const { id, serviceId, serviceTypeId } = await createPlan(db);
  await db.$client.query(`
    UPDATE planner_plan SET date = CURRENT_DATE - 1;
    UPDATE church_role SET permission =
      '{"planner.plans":["read"],"planner.order":["write"],"planner.status":["write"],"planner.reports":["write"],"songs.library":["read"],"planner.scheduling":["read","write"],"planner.requests":["write"]}'
      WHERE id = 'north-member';
  `);
  const scope = {
    db,
    churchId: 'north',
    userId: 'reader',
    rights: admin,
    songs: { userId: 'reader', canEdit: false },
    coordinatorId: 'reader',
  };
  const saveOrder = async (order: ServiceOrder) =>
    await changePlanner({ ...scope, change: { type: 'order', id, version: 1, order } });
  return { id, serviceId, serviceTypeId, saveOrder, scope };
}

async function revokeWhileQueued(
  db: Database,
  options: {
    write: () => Promise<PlannerResult | MediaResult>;
    revoke: string;
  },
) {
  const pending = await db.transaction(async (tx) => {
    await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
    const write = options.write();
    await waitForBlockedQueries(db, 1);
    await db.transaction(async (access) => {
      await access.execute("SET LOCAL lock_timeout = '2s'");
      await access.execute(options.revoke);
    });
    return { write };
  });
  return await pending.write;
}

function movedPlan(target: Awaited<ReturnType<typeof createPlan>>) {
  const { id, serviceTypeId, serviceId } = target;
  return {
    id,
    serviceTypeId,
    version: 1,
    date: '2099-04-04',
    timezone: 'UTC',
    venue: 'Hall',
    title: 'Sunday',
    theme: '',
    scripture: '',
    notes: '',
    times: [{ id: serviceId, kind: 'service' as const, time: '09:00', dayOffset: 0, label: '' }],
  };
}

async function invitation(db: Database) {
  const { id, serviceId, serviceTypeId } = await createPlan(db);
  const requestId = crypto.randomUUID();
  await db.$client.query(`
    UPDATE church_role SET permission =
      '{"planner.plans":["read","write"],"planner.scheduling":["read","write"],"planner.requests":["write"]}'
      WHERE id = 'north-member';
    INSERT INTO planner_position (church_id,plan_id,id,name,user_id,membership,status,request_id)
      VALUES ('north','${id}',gen_random_uuid(),'Piano','reader','["two","north-reader"]','pending','${requestId}');
  `);
  const scope = { db, churchId: 'north', userId: 'reader', rights: admin };
  const plan = movedPlan({ id, serviceId, serviceTypeId });
  const result = await previewReschedule({ ...scope, plan });
  if (typeof result === 'string') {
    throw new TypeError(result);
  }
  const change = { type: 'plan', plan, review: { token: result.token, reconfirm: true } };
  const write = async () => await changePlanner({ ...scope, change });
  return { write, id, serviceId, requestId, scope };
}

test.describe('Planner rescheduling', () => {
  test('commits either a reply or the reviewed move and never loses a concurrent response', async () => {
    await withPostgres(async (db) => {
      const { write, id, serviceId, requestId, scope } = await invitation(db);
      const reply = async () =>
        await changeSchedule({
          ...scope,
          locale: 'en',
          dispatch: async () => await Promise.resolve('sent' as const),
          change: { type: 'respond', id, requestId, response: 'accepted' },
        });
      const [moved, answered] = await Promise.all([write(), reply()]);
      expect([moved, answered].toSorted()).toEqual(['conflict', 'ok']);
      const schedule = await readPersonalSchedule(scope);
      const [duty] = schedule?.duties ?? [];
      expect(duty?.status).toBe(moved === 'ok' ? 'pending' : 'accepted');
      expect(duty?.requestId === requestId).toBe(answered === 'ok');
      expect(duty?.orderServiceIds).toEqual([serviceId]);
      const history = await db.$client.query('SELECT version FROM planner_reschedule');
      expect(history.rows).toEqual(moved === 'ok' ? [{ version: 2 }] : []);
    });
  });

  test('rejects a move when request permission is revoked behind the plan lock', async () => {
    await withPostgres(async (db) => {
      const { write } = await invitation(db);
      expect(
        await revokeWhileQueued(db, {
          write,
          revoke: `UPDATE church_role SET permission = (permission::jsonb - 'planner.requests')::text
          WHERE id = 'north-member'`,
        }),
      ).toBe('reschedule_access');
      const plan = await db.$client.query('SELECT version FROM planner_plan');
      expect(plan.rows).toEqual([{ version: 1 }]);
      const notices = await db.$client.query('SELECT id FROM planner_notice');
      expect(notices.rows).toEqual([]);
    });
  });

  test('rechecks the proposal after a competing availability edit releases the volunteer', async () => {
    await withPostgres(async (db) => {
      const { write, scope } = await invitation(db);
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='reader' FOR NO KEY UPDATE`);
        const result = write();
        await waitForBlockedQueries(db, 1);
        await tx.execute(
          `INSERT INTO planner_unavailable(church_id,user_id,date) VALUES ('north','reader','2099-04-04')`,
        );
        return { result };
      });
      expect(await pending.result).toBe('conflict');
      const schedule = await readPersonalSchedule(scope);
      expect(schedule?.duties[0]?.venue).toBe('');
      const deliveries = await db.$client.query('SELECT id FROM planner_delivery');
      expect(deliveries.rows).toEqual([]);
    });
  });
});

test.describe('Planner access limits', () => {
  test('denies a queued order save after an administrator limits access', async () => {
    await withPostgres(async (db) => {
      const { id } = await createPlan(db);
      await db.$client.query(`UPDATE church_role SET permission =
        '{"planner.plans":["read"],"planner.order":["write"]}' WHERE id='north-member'`);
      const result = await revokeWhileQueued(db, {
        write: async () =>
          await changePlanner({
            db,
            churchId: 'north',
            userId: 'reader',
            rights: admin,
            change: { type: 'order', id, version: 1, order: { items: [], targetMinutes: 45 } },
          }),
        revoke: `INSERT INTO planner_settings(church_id, version, restrictions)
          VALUES ('north',1,'[{"userId":"reader","assignedOnly":true,"serviceTypeIds":null}]')`,
      });
      expect(result).toBe('unavailable');
      const plan = await db.$client.query('SELECT version FROM planner_plan');
      expect(plan.rows).toEqual([{ version: 1 }]);
    });
  });
});

test.describe('Planner media access', () => {
  test('rechecks library access after a concurrent plan edit releases its lock', async () => {
    await withPostgres(async (db) => {
      const { id } = await createPlan(db);
      const fileId = crypto.randomUUID();
      await db.$client.query(`
        UPDATE church_role SET permission =
          '{"planner.plans":["read","write"],"planner.media":["write"]}'
          WHERE id = 'north-member';
        INSERT INTO planner_asset (church_id,id,title,latest) VALUES ('north','asset','Stage',1);
        INSERT INTO planner_file (church_id,id,asset_id,revision,filename,content_type,size)
          VALUES ('north','${fileId}','asset',1,'Cue.pdf','application/pdf',8);
      `);
      const storage = createFileStorage({ directory: test.info().outputPath('files') });
      const actor = { db, storage, churchId: 'north', userId: 'reader' };
      const target = { type: 'plan', id, version: 1 };
      const change = { type: 'attach', target, fileId };
      const result = await revokeWhileQueued(db, {
        write: async () => await changeMedia({ ...actor, change }),
        revoke:
          "UPDATE church_role SET permission = (permission::jsonb - 'planner.media')::text WHERE id = 'north-member'",
      });
      expect(result).toBe('unavailable');
      const plan = await db.$client.query('SELECT media, version FROM planner_plan');
      expect(plan.rows).toEqual([{ media: [], version: 1 }]);

      const owner = { ...actor, userId: 'editor' };
      // While the file is locked, deletion must never pass a just-committed reference.
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_file FOR SHARE');
        const remove = changeMedia({ ...owner, change: { type: 'delete', fileId } });
        await waitForBlockedQueries(db, 1);
        await tx.execute(`UPDATE planner_plan SET media = '[{"fileId":"${fileId}"}]'`);
        return { remove };
      });
      expect(await pending.remove).toBe('media_used');
    });
  });
});

test.describe('Planner write access', () => {
  const revokeOrder = `UPDATE church_role SET permission = (permission::jsonb - 'planner.order')::text
    WHERE id = 'north-member'`;
  const revokePlans = `UPDATE church_role SET permission = (permission::jsonb - 'planner.plans')::text
    WHERE id = 'north-member'`;
  const revokeStatus = `UPDATE church_role SET permission = (permission::jsonb - 'planner.status')::text
    WHERE id = 'north-member'`;
  const revokeReports = `UPDATE church_role SET permission = (permission::jsonb - 'planner.reports')::text
    WHERE id = 'north-member'`;
  const disablePlanner = "UPDATE church_app SET enabled = false WHERE id = 'planner-north'";
  const removeMember = "DELETE FROM church_member WHERE id = 'north-reader'";

  test('rejects a queued item copy after losing order access', async () => {
    await withPostgres(async (db) => {
      const { id, scope } = await pastPlan(db);
      const song = manualSong();
      const destination = crypto.randomUUID();
      await db.$client.query('UPDATE planner_plan SET service_order = $1', [
        JSON.stringify({ targetMinutes: null, items: [song] }),
      ]);
      await db.$client.query(
        `INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
         SELECT church_id, $1, service_type_id, CURRENT_DATE + 7, timezone, title, theme, scripture, venue, notes, times
         FROM planner_plan WHERE id = $2`,
        [destination, id],
      );
      const input = {
        source: { id, version: 1 },
        destination: { id: destination, version: 1 },
        items: [song.id],
      };
      const result = await revokeWhileQueued(db, {
        write: async () => await copyItems({ ...scope, input }),
        revoke: revokeOrder,
      });
      expect(result).toBe('unavailable');
      const plan = await db.$client.query(
        'SELECT version, service_order FROM planner_plan WHERE id = $1',
        [destination],
      );
      expect(plan.rows).toEqual([
        { version: 1, service_order: { targetMinutes: null, items: [] } },
      ]);
    });
  });

  for (const { event, revoke } of [
    { event: 'order access is revoked', revoke: revokeOrder },
    { event: 'plan access is revoked', revoke: revokePlans },
    { event: 'church membership ends', revoke: removeMember },
    { event: 'Planner is disabled', revoke: disablePlanner },
  ]) {
    test(`rejects a queued order save when ${event}`, async () => {
      await withPostgres(async (db) => {
        const { saveOrder } = await pastPlan(db);
        const result = await revokeWhileQueued(db, {
          write: async () => await saveOrder({ targetMinutes: 45, items: [manualSong()] }),
          revoke,
        });
        expect(result).toBe('unavailable');
        const plans = await db.$client.query('SELECT version, service_order FROM planner_plan');
        expect(plans.rows).toEqual([
          { version: 1, service_order: { targetMinutes: null, items: [] } },
        ]);
      });
    });
  }

  test('waits for an uncommitted role change before saving an order', async () => {
    await withPostgres(async (db) => {
      const { saveOrder } = await pastPlan(db);
      const pending = await db.transaction(async (tx) => {
        await tx.execute(revokeOrder);
        const write = saveOrder({ targetMinutes: 45, items: [manualSong()] });
        await waitForBlockedQueries(db, 1);
        return { write };
      });
      expect(await pending.write).toBe('unavailable');
    });
  });

  test('requires current Songs access to remove a pinned rehearsal sequence', async () => {
    await withPostgres(async (db) => {
      const { saveOrder } = await pastPlan(db);
      const order = await pinSong(db);
      const result = await revokeWhileQueued(db, {
        write: async () => await saveOrder({ targetMinutes: null, items: [] }),
        revoke: "UPDATE church_app SET enabled = false WHERE id = 'songs-north'",
      });
      expect(result).toBe('invalid_chart');
      const plans = await db.$client.query('SELECT version, service_order FROM planner_plan');
      expect(plans.rows).toEqual([{ version: 1, service_order: order }]);
    });
  });

  for (const type of ['cancel', 'archive'] as const) {
    test(`rejects a queued ${type} after losing status access`, async () => {
      await withPostgres(async (db) => {
        const { id, scope } = await pastPlan(db);
        const change =
          type === 'cancel'
            ? { type, id, version: 1, cancelled: true }
            : { type, id, version: 1, archived: true };
        const write = async () => await changePlanner({ ...scope, change });
        expect(await revokeWhileQueued(db, { revoke: revokeStatus, write })).toBe('unavailable');
        const plans = await db.$client.query(
          'SELECT version, archived, cancelled FROM planner_plan',
        );
        expect(plans.rows).toEqual([{ version: 1, archived: false, cancelled: false }]);
      });
    });
  }

  for (const { operation, revoke } of [
    { operation: 'confirmation', revoke: "DELETE FROM organization_member WHERE id = 'two'" },
    { operation: 'correction', revoke: disablePlanner },
    { operation: 'undo', revoke: revokeReports },
  ]) {
    test(`protects a queued completion ${operation} after revocation`, async () => {
      await withPostgres(async (db) => {
        const { id, serviceId, scope } = await pastPlan(db);
        const target = { id, version: 1 };
        const report = { serviceId, songs: [], token: null };
        if (operation !== 'confirmation') {
          expect(await saveCompletion({ ...scope, target, input: report })).toBe('ok');
        }
        const saved = async () => {
          const result = await db.$client.query<{ token: string }>(
            'SELECT token FROM planner_completion',
          );
          return result.rows;
        };
        const before = await saved();
        const input = { ...report, token: before[0]?.token ?? null, undo: operation === 'undo' };
        const result = await revokeWhileQueued(db, {
          write: async () => await saveCompletion({ ...scope, target, input }),
          revoke,
        });
        expect(result).toBe('unavailable');
        expect(await saved()).toEqual(before);
      });
    });
  }
});

async function completedPlan(db: Database) {
  const { id, serviceId, saveOrder, scope } = await pastPlan(db);
  await pinSong(db);
  const target = { id, version: 1 };
  const read = async (version = target.version) =>
    await readCompletion({ ...scope, target: { id, version }, serviceId });
  const input = await read();
  expect(await saveCompletion({ ...scope, target, input })).toBe('ok');
  const saved = await read();
  const song = saved?.songs[0];
  if (!saved?.token || !song) {
    throw new Error('Missing completed song');
  }
  const correct = async (skipped: boolean) =>
    await saveCompletion({
      ...scope,
      target,
      input: { ...saved, songs: [{ ...song, skipped, key: skipped ? 'D' : 'G' }] },
    });
  const history = async () => {
    const result = await db.$client.query<{ performed: boolean }>(
      'SELECT performed FROM planner_music_appearance ORDER BY performed',
    );
    return result.rows;
  };
  return { scope, id, saved, correct, read, history, saveOrder };
}

async function livePlan(db: Database) {
  const plan = await completedPlan(db);
  const { id, scope } = plan;
  const snapshot = await readPlanner({
    ...scope,
    view: { plan: id, tab: 'past', page: 0 },
  });
  const slot = snapshot?.liveTimes?.[0];
  if (!slot) {
    throw new Error('Missing service start');
  }
  const input = { serviceId: slot.serviceId, start: slot.start, device: crypto.randomUUID() };
  const crew = { ...scope, planId: id, audience: 'backstage' as const };
  const director = { ...crew, userId: 'editor' };
  const load = async (request = input) => {
    const sample = await readLive({ ...director, input: request });
    const backstage = sample?.board?.backstage;
    if (!backstage) {
      throw new Error('Missing Live state');
    }
    return backstage;
  };
  const waiting = await load();
  return { ...plan, input, crew, director, load, waiting };
}

test.describe('Planner Live', () => {
  test('serializes competing devices, rejects stale commands and keeps completion evidence intact', async () => {
    await withPostgres(async (db) => {
      const {
        input: one,
        director: actor,
        load,
        waiting,
        saved,
        read,
        saveOrder,
      } = await livePlan(db);
      const two = { ...one, device: crypto.randomUUID() };
      const start = async (input: typeof one) =>
        await changeLive({
          ...actor,
          input: { ...input, command: { type: 'start' }, token: waiting.token },
        });
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const writes = [start(one), start(two)];
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const running = await load();
      expect(running.startedAt).toBeGreaterThan(0);
      expect(running.orderChanged).toBe(false);
      expect(await saveOrder({ targetMinutes: null, items: [] })).toBe('ok');
      expect(await load()).toMatchObject({
        startedAt: running.startedAt,
        token: running.token,
        orderChanged: true,
        items: running.items,
      });
      const [owner, other] = running.controlling ? [one, two] : [two, one];
      const pause = { token: running.token, command: { type: 'pause' } };
      expect(await changeLive({ ...actor, input: { ...other, ...pause } })).toBe('conflict');
      expect(
        await changeLive({
          ...actor,
          input: {
            ...other,
            token: running.token,
            command: { type: 'takeover' },
          },
        }),
      ).toBe('ok');
      expect(await changeLive({ ...actor, input: { ...owner, ...pause } })).toBe('conflict');
      const former = await load(owner);
      expect(former.controlling).toBeFalsy();
      const { token } = await load(other);
      const end = { ...other, token, command: { type: 'end' } };
      expect(await changeLive({ ...actor, input: end })).toBe('ok');
      expect(await changeLive({ ...actor, input: end })).toBe('conflict');
      expect(await read(2)).toEqual(saved);
    });
  });

  test('limits backstage replies to the active start and hides the channel from plan readers', async () => {
    await withPostgres(async (db) => {
      const { input, crew, director, waiting } = await livePlan(db);
      const start = { ...input, token: waiting.token, command: { type: 'start' } };
      expect(await changeLive({ ...director, input: start })).toBe('ok');
      const running = await readLive({ ...director, input });
      const token = running?.board?.backstage?.token;
      const reply = { ...input, token, command: { type: 'reply', text: 'Ready' } };
      expect(await readLive({ ...crew, input })).toBeNull();
      expect(await changeLive({ ...crew, input: reply })).toBe('unavailable');
      await db.$client.query(`UPDATE church_role SET permission =
        '{"planner.plans":["read"],"planner.live":["read"]}' WHERE id = 'north-member'`);
      const forged = { ...reply, command: { type: 'pause' } };
      expect(await changeLive({ ...crew, input: forged })).toBe('unavailable');
      const cue = { ...reply, command: { type: 'cue', text: 'Stand by' } };
      expect(await changeLive({ ...crew, input: cue })).toBe('unavailable');
      expect(await changeLive({ ...director, input: cue })).toBe('ok');
      expect(await changeLive({ ...crew, input: reply })).toBe('conflict');
      const updated = await readLive({ ...crew, input });
      expect(updated?.board?.backstage).toMatchObject({ canDirect: false, activeCue: 'Stand by' });
      const answer = { ...reply, token: updated?.board?.backstage?.token };
      expect(await changeLive({ ...crew, input: answer })).toBe('ok');
      const backstage = await readLive({ ...director, input });
      expect(backstage?.board?.backstage?.messages).toMatchObject([
        { text: 'Stand by', author: 'Sam' },
        { text: 'Ready', author: 'Jo' },
      ]);
      const display = await readLive({ ...director, input, audience: 'confidence' });
      expect(display?.board?.current).toBe('Living hope');
      expect(JSON.stringify(display)).not.toMatch(/Stand by|Ready|Sam|Jo|backstage|revisionId/u);
      await db.$client.query("UPDATE church_app SET enabled=false WHERE app_id='planner'");
      expect(await readLive({ ...director, input })).toBeNull();
      expect(await changeLive({ ...director, input: answer })).toBe('unavailable');
    });
  });

  test('rechecks the director grant after waiting for the plan lock', async () => {
    await withPostgres(async (db) => {
      const { crew, input } = await livePlan(db);
      await db.$client.query(`UPDATE church_role SET permission =
        (permission::jsonb || '{"planner.live":["read","write"]}')::text WHERE id = 'north-member'`);
      const waiting = await readLive({ ...crew, input });
      expect(waiting?.board?.backstage?.canDirect).toBe(true);
      const start = {
        ...input,
        token: waiting?.board?.backstage?.token,
        command: { type: 'start' },
      };
      const result = await revokeWhileQueued(db, {
        write: async () => await changeLive({ ...crew, input: start }),
        revoke: `UPDATE church_role SET permission = (permission::jsonb - 'planner.live')::text WHERE id = 'north-member'`,
      });
      expect(result).toBe('unavailable');
      const rows = await db.$client.query('SELECT * FROM planner_live');
      expect(rows.rowCount).toBe(0);
    });
  });
});

type PlanWrite = () => Promise<PlannerResult>;

async function queuePlanWrites(db: Database, writes: [PlanWrite, PlanWrite]) {
  const pending = await db.transaction(async (tx) => {
    await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
    const one = writes[0]();
    await waitForBlockedQueries(db, 1);
    const two = writes[1]();
    await waitForBlockedQueries(db, 2);
    return [one, two];
  });
  return await Promise.all(pending);
}

test.describe('Planner completion', () => {
  for (const first of ['report', 'move']) {
    test(`protects the service start with the ${first} queued first`, async () => {
      await withPostgres(async (db) => {
        const original = await pastPlan(db);
        const { id, serviceId, scope } = original;
        const report = async () =>
          await saveCompletion({
            ...scope,
            target: { id, version: 1 },
            input: { serviceId, songs: [], token: null },
          });
        const move = async () =>
          await changePlanner({
            db,
            churchId: scope.churchId,
            userId: 'editor',
            rights: admin,
            change: { type: 'plan', plan: movedPlan(original) },
          });
        const reportFirst = first === 'report';
        const results = await queuePlanWrites(db, reportFirst ? [report, move] : [move, report]);
        expect(results).toEqual(['ok', reportFirst ? 'completed_time' : 'conflict']);
        const plans = await db.$client.query('SELECT version FROM planner_plan');
        expect(plans.rows).toEqual([{ version: reportFirst ? 1 : 2 }]);
        const reports = await db.$client.query('SELECT service_id FROM planner_completion');
        expect(reports.rows).toEqual(reportFirst ? [{ service_id: serviceId }] : []);
      });
    });
  }

  test('commits only one correction to the same completion token', async () => {
    await withPostgres(async (db) => {
      const { saved, correct, read, history } = await completedPlan(db);
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const writes = [correct(true), correct(false)];
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const skipped = results[0] === 'ok';
      const latest = await read();
      expect(latest?.token).not.toBe(saved.token);
      expect(latest?.songs).toMatchObject([{ skipped, key: skipped ? 'D' : 'G' }]);
      expect(await history()).toEqual(
        skipped ? [{ performed: false }] : [{ performed: false }, { performed: true }],
      );
    });
  });

  for (const first of ['correction', 'order edit']) {
    test(`serializes a correction and song removal with ${first} queued first`, async () => {
      await withPostgres(async (db) => {
        const { saved, correct, read, history, saveOrder } = await completedPlan(db);
        const removeSong = async () => await saveOrder({ targetMinutes: null, items: [] });
        const correctionFirst = first === 'correction';
        const skip = async () => await correct(true);
        const results = await queuePlanWrites(
          db,
          correctionFirst ? [skip, removeSong] : [removeSong, skip],
        );
        expect(results).toEqual(['ok', correctionFirst ? 'ok' : 'conflict']);
        expect(await read()).toBeNull();
        const latest = await read(2);
        expect(latest?.songs).toMatchObject([{ skipped: correctionFirst }]);
        expect(latest?.token === saved.token).toBe(!correctionFirst);
        expect(await history()).toEqual(correctionFirst ? [] : [{ performed: true }]);
      });
    });
  }
});

test.describe('Planner order', () => {
  test('skips full plans in Songs and fills the last slot only once', async () => {
    await withPostgres(async (db) => {
      const { id } = await createPlan(db);
      const items = Array.from({ length: 200 }, manualSong);
      await db.$client.query('UPDATE planner_plan SET date = date + 20, service_order = $1', [
        JSON.stringify({ targetMinutes: null, items: items.slice(0, -1) }),
      ]);
      await db.$client.query(
        `INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
                                  scripture, venue, notes, times, service_order)
         SELECT church_id, gen_random_uuid(), service_type_id, date - days, timezone, title, theme,
                scripture, venue, notes, times, $1
         FROM planner_plan CROSS JOIN generate_series(1, 20) AS days`,
        [JSON.stringify({ targetMinutes: null, items })],
      );
      const scope = {
        db,
        churchId: 'north',
        userId: 'editor',
        rights: admin,
        songs: { userId: 'editor', canEdit: true },
      };
      expect(await readSongDestinations(scope)).toMatchObject([{ id, version: 1 }]);

      const revisionId = crypto.randomUUID();
      await db.$client.query(`
        INSERT INTO song (church_id, id, title, writer, artist, credits, language, source)
          VALUES ('north', 'song', 'Light', '', '', '', '', '');
        INSERT INTO song_arrangement (church_id, id, song_id, name, revision)
          VALUES ('north', 'band', 'song', 'Band', 1);
        INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
          VALUES ('north', '${revisionId}', 'band', 1, '{"title":"Light","key":"G"}', 'light', 'Sam');
      `);
      const append = async (version: number) =>
        await changePlanner({
          ...scope,
          change: { type: 'appendSong', id, version, revisionId, key: 'G' },
        });
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const writes = [append(1), append(1)];
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      expect(await append(2)).toBe('collection_limit');
      expect(await readSongDestinations(scope)).toEqual([]);
    });
  });

  test('waits for Songs revocation before authorizing a direct credit', async () => {
    await withPostgres(async (db) => {
      const { id } = await createPlan(db);
      await db.$client.query(`
        UPDATE church_role SET permission =
          '{"planner.plans":["read"],"planner.order":["write"],"planner.scheduling":["read","write"],"planner.requests":["write"],"songs.library":["read"]}'
        WHERE id = 'north-member'
      `);
      const song = { ...manualSong(), memberId: 'editor' };
      const order = { targetMinutes: null, items: [song] };
      const scope = {
        db,
        churchId: 'north',
        userId: 'reader',
        rights: admin,
        coordinatorId: 'reader',
        songs: { userId: 'reader', canEdit: false },
      };
      const view = { tab: 'upcoming', page: 0, plan: id } as const;
      const opened = await readPlanner({ ...scope, view });
      expect(opened?.musicians).toContainEqual({ userId: 'editor', name: 'Sam' });
      const change = { type: 'order', id, version: 1, order };
      const role = await db.transaction(async (tx) => {
        await tx.execute(`
          UPDATE church_role SET permission = (permission::jsonb - 'songs.library')::text
          WHERE id = 'north-member'
        `);
        const save = changePlanner({ ...scope, change });
        await waitForBlockedQueries(db, 1);
        return { save };
      });
      expect(await role.save).toBe('invalid_order');

      const owner = {
        ...scope,
        userId: 'editor',
        coordinatorId: 'editor',
        songs: { userId: 'editor', canEdit: true },
      };
      const app = await db.transaction(async (tx) => {
        await tx.execute("UPDATE church_app SET enabled=false WHERE id='songs-north'");
        const save = changePlanner({ ...owner, change });
        await waitForBlockedQueries(db, 1);
        return { save };
      });
      expect(await app.save).toBe('invalid_order');
      const saved = await readPlanner({ ...scope, view });
      expect(saved?.active).toMatchObject({
        version: 1,
        order: { items: [] },
      });
    });
  });

  test('shows the winning key edit and the recovered edit on the same member link', async () => {
    await withPostgres(async (db) => {
      const { id, serviceId } = await createPlan(db);
      const scope = { db, churchId: 'north', userId: 'editor', rights: admin };
      const view = { tab: 'upcoming', page: 0, plan: id, serviceId } as const;
      const readMember = async () => {
        const snapshot = await readPlanner({
          ...scope,
          userId: 'reader',
          rights: readerRights,
          view,
        });
        return snapshot?.active;
      };
      const readEditor = async () => {
        const snapshot = await readPlanner({ ...scope, view });
        if (!snapshot?.active) {
          throw new Error('Missing plan');
        }
        return snapshot.active;
      };
      const save = async (version: number, order: ServiceOrder) =>
        await changePlanner({ ...scope, change: { type: 'order', id, version, order } });
      const song = manualSong();
      const repeat = { ...song, id: crypto.randomUUID(), key: 'G' };
      const order = { targetMinutes: 50, items: [song, repeat] };
      expect(await save(1, order)).toBe('ok');
      expect(await readMember()).toMatchObject({ version: 2, order });

      const original = await readEditor();
      const firstEdit = { ...song, key: 'E' };
      const secondEdit = { ...repeat, key: 'A' };
      const proposals = [
        { ...original.order, items: [firstEdit, repeat] },
        { ...original.order, items: [song, secondEdit] },
      ];
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const writes = proposals.map(async (proposal) => await save(original.version, proposal));
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const latest = await readEditor();
      expect(latest.version).toBe(original.version + 1);
      expect(latest.order).toEqual(proposals[results.indexOf('ok')]);
      expect(await readMember()).toMatchObject({ version: latest.version, order: latest.order });

      const unsaved = results[0] === 'conflict' ? firstEdit : secondEdit;
      const items = latest.order.items.map((item) => (item.id === unsaved.id ? unsaved : item));
      expect(await save(latest.version, { ...latest.order, items })).toBe('ok');
      const merged = { ...order, items: [firstEdit, secondEdit] };
      expect(await readMember()).toMatchObject({ version: latest.version + 1, order: merged });
    });
  });
});

test.describe('Planner candidate review', () => {
  const clear = { overlap: false, unavailable: false };
  const coordinator = { churchId: 'north', userId: 'editor', locale: 'en' };
  const recipients: string[] = [];
  const dispatch: Dispatch = async (message) => {
    recipients.push(message.to);
    return await Promise.resolve('sent');
  };

  test.afterEach(() => {
    expect(recipients).toHaveLength(0);
  });

  test('books a reviewed bulk request once and leases one email across simultaneous workers', async () => {
    await withPostgres(async (db) => {
      const { id } = await assignReader(db);
      const input = { plans: [{ id, version: 1 }], audience: 'request' };
      const review = await previewMailing({ db, ...coordinator, input });
      expect(review?.recipients).toHaveLength(1);
      const payload = {
        ...input,
        body: '',
        fingerprint: review?.fingerprint,
        nonce: crypto.randomUUID(),
      };
      const send = async () => await sendMailing({ db, ...coordinator, input: payload });
      const result = await Promise.all([send(), send()]);
      expect(result.toSorted()).toEqual(['conflict', 'ok']);
      const provider = pausedDispatch();
      const worker = async () =>
        await deliverNotifications({
          db,
          defaultLocale: 'en',
          dispatch: provider.dispatch,
          render: async () =>
            await Promise.resolve({
              email: { subject: 'Request', text: 'My schedule' },
              title: 'Planner',
              link: 'https://example.org',
            }),
          push: async () => await Promise.resolve('unconfigured' as const),
        });
      const first = worker();
      try {
        expect(await Promise.race([first, provider.started])).toEqual(expect.any(String));
        expect(await worker()).toEqual({});
      } finally {
        provider.finish('sent');
      }
      expect(await first).toEqual({ sent: 1 });
      expect(await worker()).toEqual({});
    });
  });

  test('protects a restored confirmation while a replacement waits for the grant', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      await db.$client.query(`
        UPDATE planner_position SET status='accepted', request_id=gen_random_uuid();
        UPDATE church_role SET permission='{}' WHERE id='north-member';
      `);
      const snapshot = await readPlanner({
        db,
        churchId: 'north',
        rights: admin,
        coordinatorId: 'editor',
        view: { tab: 'upcoming', page: 0, plan: id },
      });
      const reviewedWarnings = snapshot?.team?.positions;
      expect(reviewedWarnings).toMatchObject([{ id: positionId, status: 'revoked' }]);
      const pending = await db.transaction(async (tx) => {
        await tx.execute(
          `UPDATE church_role SET permission='{"planner.plans":["read"]}' WHERE id='north-member'`,
        );
        const replacement = changeSchedule({
          ...coordinator,
          db,
          dispatch,
          reviewedWarnings,
          change: { type: 'assign', id, positionId, version: 1, userId: 'editor' },
        });
        await waitForBlockedQueries(db, 1);
        return { replacement };
      });
      expect(await pending.replacement).toBe('conflict');
      const rows = await db.$client.query('SELECT status, user_id FROM planner_position');
      expect(rows.rows).toEqual([{ status: 'accepted', user_id: 'reader' }]);
    });
  });

  test('serializes competing assignments for the same person on overlapping plans', async () => {
    await withPostgres(async (db) => {
      const first = await assignReader(db);
      await db.$client.query(
        'UPDATE planner_position SET user_id=NULL, membership=NULL, status=NULL',
      );
      const second = await anotherOpening(db);
      const scope = { ...coordinator, db, dispatch };
      const requests = [{ ...first, version: 1 }, second];
      const before = await Promise.all(
        requests.map(async (request) => await readCandidates({ ...scope, request })),
      );
      const reader = { userId: 'reader', name: 'Jo', ...clear };
      expect(before.map((rows) => rows?.[0])).toStrictEqual([reader, reader]);
      const assign = { type: 'assign', userId: 'reader', reviewedWarnings: clear };
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='reader' FOR NO KEY UPDATE`);
        const writes = requests.map(
          async (request) => await changeSchedule({ ...scope, change: { ...request, ...assign } }),
        );
        await waitForBlockedQueries(db, 2);
        return writes;
      });
      const results = await Promise.all(pending);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const request = requests[results.indexOf('conflict')];
      const refreshed = await readCandidates({ ...scope, request });
      expect(refreshed?.at(-1)).toStrictEqual({ ...reader, overlap: true });
      const rows = await db.$client.query(`
        SELECT version, user_id, status, request_id FROM planner_position
        JOIN planner_plan ON planner_plan.id = planner_position.plan_id ORDER BY version
      `);
      expect(rows.rows).toStrictEqual([
        { version: 1, user_id: null, status: null, request_id: null },
        { version: 2, user_id: 'reader', status: 'assigned', request_id: null },
      ]);
    });
  });

  test('keeps volunteers available for assignment while app disablement blocks availability', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      await db.$client.query(
        'UPDATE planner_position SET user_id=NULL, membership=NULL, status=NULL',
      );
      const scope = { ...coordinator, db, dispatch };
      const pending = await db.transaction(async (tx) => {
        await tx.execute("SELECT id FROM church WHERE id='north' FOR UPDATE");
        const availability = changeSchedule({
          ...scope,
          userId: 'reader',
          change: { type: 'availability', date: '2031-04-06', unavailable: true },
        });
        await waitForBlockedQueries(db, 1);
        // Fail immediately if the waiting writer has already locked this volunteer.
        await db.$client.query(`SELECT id FROM "user" WHERE id='reader' FOR NO KEY UPDATE NOWAIT`);
        const change = { type: 'assign', id, positionId, version: 1, userId: 'reader' };
        expect(await changeSchedule({ ...scope, change })).toBe('ok');
        await tx.execute("UPDATE church_app SET enabled=false WHERE id='planner-north'");
        return { availability };
      });
      expect(await pending.availability).toBe('unavailable');
      const dates = await db.$client.query('SELECT date FROM planner_unavailable');
      expect(dates.rows).toEqual([]);
    });
  });

  test('serializes competing preference edits and rejects an assignment reviewed before the limit changed', async () => {
    await withPostgres(async (db) => {
      await assignReader(db);
      const request = await anotherOpening(db);
      const scope = { ...coordinator, db, dispatch };
      const person = { ...scope, userId: 'reader' };
      const initial = await readPersonalSchedule(person);
      const version = initial?.availability?.version;
      const change = {
        type: 'settings',
        version,
        edit: {
          kind: 'preferences',
          preferences: { monthly: 0, weeks: [], times: [], limits: [] },
        },
      };
      const assign = {
        type: 'assign',
        ...request,
        userId: 'reader',
        reviewedWarnings: { ...clear, overlap: true },
      };
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='reader' FOR NO KEY UPDATE`);
        const first = changeSchedule({ ...person, change });
        await waitForBlockedQueries(db, 1);
        const other = changeSchedule({
          ...person,
          change: { type: 'settings', version, edit: { kind: 'sharing', enabled: true } },
        });
        await waitForBlockedQueries(db, 2);
        const booking = changeSchedule({ ...scope, change: assign });
        return { first, other, booking };
      });
      expect(await pending.first).toBe('ok');
      expect(await pending.other).toBe('conflict');
      expect(await pending.booking).toBe('conflict');
      const current = await readPersonalSchedule(person);
      expect(current?.availability).toMatchObject({
        sharing: false,
        preferences: { monthly: 0 },
      });
    });
  });

  test('sees a concurrent availability change only once it commits', async () => {
    await withPostgres(async (db) => {
      await assignReader(db);
      const request = await anotherOpening(db);
      const scope = { ...coordinator, db, dispatch };
      const candidates = async () => await readCandidates({ ...scope, request });
      const reviewedWarnings = { overlap: true, unavailable: false };
      const change = { ...request, type: 'assign', userId: 'reader', reviewedWarnings };
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='reader' FOR NO KEY UPDATE`);
        await tx.execute(`
          INSERT INTO planner_unavailable (church_id, user_id, date)
          VALUES ('north', 'reader', CURRENT_DATE + 7)
        `);
        const before = await candidates();
        expect(before?.at(-1)).toMatchObject(reviewedWarnings);
        const assignment = changeSchedule({ ...scope, change });
        await waitForBlockedQueries(db, 1);
        return { assignment };
      });
      expect(await pending.assignment).toBe('conflict');
      const after = await candidates();
      expect(after?.at(-1)).toMatchObject({ overlap: true, unavailable: true });
    });
  });

  test('rechecks membership on removal and excludes old duties on rejoining', async () => {
    await withPostgres(async (db) => {
      await assignReader(db);
      const request = await anotherOpening(db);
      const scope = { ...coordinator, db, dispatch };
      const candidates = async () => await readCandidates({ ...scope, request });
      const reader = { userId: 'reader', name: 'Jo', ...clear };
      expect(await candidates()).toContainEqual({ ...reader, overlap: true });
      const membership = { db, churchId: 'north', organizationId: 'org', memberId: 'two' };
      const change = {
        ...request,
        type: 'assign',
        userId: 'reader',
        reviewedWarnings: { ...clear, overlap: true },
      };
      const pending = await db.transaction(async (tx) => {
        await tx.execute("SELECT id FROM organization_member WHERE id = 'two' FOR UPDATE");
        const removal = setChurchMembership({ ...membership, assigned: false });
        await waitForBlockedQueries(db, 1);
        const assignment = changeSchedule({ ...scope, change });
        await waitForBlockedQueries(db, 2);
        return { removal, assignment };
      });
      await pending.removal;
      expect(await pending.assignment).toBe('invalid');
      expect(await candidates()).toStrictEqual([{ userId: 'editor', name: 'Sam', ...clear }]);
      await setChurchMembership({ ...membership, assigned: true });
      expect(await candidates()).toContainEqual(reader);
      expect(await changeSchedule({ ...scope, change })).toBe('conflict');
      const reviewed = { ...change, reviewedWarnings: clear };
      expect(await changeSchedule({ ...scope, change: reviewed })).toBe('ok');
      const rows = await db.$client.query(
        `SELECT membership, church_member.id FROM planner_position
         JOIN church_member USING (church_id, user_id) WHERE planner_position.id=$1`,
        [request.positionId],
      );
      expect(rows.rows[0]?.membership).toBe(JSON.stringify(['two', rows.rows[0]?.id]));
    });
  });
});

test.describe('Planner recurrence', () => {
  test('creates one plan per date when two coordinators submit the same preview', async () => {
    await withPostgres(async (db) => {
      const { id, serviceTypeId } = await createPlan(db);
      const first = await db.$client.query<{ date: string }>(
        'SELECT (date + 7)::text AS date FROM planner_plan WHERE id = $1',
        [id],
      );
      const input = {
        type: 'repeat',
        serviceTypeId,
        first: first.rows[0]?.date,
        weeks: 1,
        end: { count: 3 },
        series: 'Spring',
        season: '',
      };
      const options = { db, churchId: 'north', rights: admin, input };
      const review = await planBatch(options);
      if (typeof review === 'string') {
        throw new TypeError(review);
      }
      const submission = { ...options, fingerprint: review.fingerprint };
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_service_type FOR UPDATE');
        const one = planBatch(submission);
        const two = planBatch(submission);
        await waitForBlockedQueries(db, 2);
        return { one, two };
      });
      const results = await Promise.all([pending.one, pending.two]);
      expect(results).toContain('ok');
      expect(results).toContain('conflict');
      const plans = await db.$client.query(
        'SELECT date::text AS date FROM planner_plan WHERE service_type_id = $1 AND id <> $2 ORDER BY date',
        [serviceTypeId, id],
      );
      expect(plans.rows).toHaveLength(3);
      expect(plans.rows).toEqual(review.dates.map(({ date }) => ({ date })));
    });
  });
});

test.describe('Planner rotations', () => {
  const revokeScheduling = `UPDATE church_role SET permission = (permission::jsonb || '{"planner.scheduling":["read"]}')::text
    WHERE id = 'north-coordinator'`;

  for (const { event, change } of [
    { event: 'the coordinator loses scheduling permission', change: revokeScheduling },
    { event: 'a volunteer leaves', change: "DELETE FROM church_member WHERE id = 'north-reader'" },
  ]) {
    test(`rejects the entire rotation when ${event} during a plan lock wait`, async () => {
      await withPostgres(async (db) => {
        const { serviceTypeId } = await rotationOpenings(db);
        const rotation = await reviewRotation(db, { serviceTypeId, users: ['musician', 'reader'] });
        const pending = await db.transaction(async (tx) => {
          await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
          const write = planBatch(rotation);
          await waitForBlockedQueries(db, 1);
          await db.transaction(async (access) => {
            await access.execute("SET LOCAL lock_timeout = '2s'");
            await access.execute(change);
          });
          return { write };
        });
        expect(await pending.write).toBe('unavailable');
        const positions = await db.$client.query(
          `SELECT version, user_id, membership, status FROM planner_position
           JOIN planner_plan ON planner_plan.id = planner_position.plan_id WHERE service_type_id = $1`,
          [serviceTypeId],
        );
        const empty = { version: 1, user_id: null, membership: null, status: null };
        expect(positions.rows).toEqual([empty, empty]);
      });
    });
  }

  test('waits for permission changes before locking volunteers', async () => {
    await withPostgres(async (db) => {
      const { serviceTypeId } = await rotationOpenings(db);
      const rotation = await reviewRotation(db, { serviceTypeId, users: ['musician', 'reader'] });
      const pending = await db.transaction(async (tx) => {
        await tx.execute(revokeScheduling);
        const write = planBatch(rotation);
        await waitForBlockedQueries(db, 1);
        await tx.execute(`SELECT id FROM "user" WHERE id = 'reader' FOR UPDATE NOWAIT`);
        return { write };
      });
      expect(await pending.write).toBe('unavailable');
    });
  });

  test('commits only one of two reviewed rotations across overlapping service types', async () => {
    await withPostgres(async (db) => {
      const { serviceTypeId, other } = await rotationOpenings(db);
      const first = await reviewRotation(db, { serviceTypeId, users: ['musician', 'reader'] });
      const second = await reviewRotation(db, {
        serviceTypeId: other,
        users: ['reader', 'musician'],
      });
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='musician' FOR UPDATE`);
        const one = planBatch(first);
        await waitForBlockedQueries(db, 1);
        const two = planBatch(second);
        await waitForBlockedQueries(db, 2);
        return [one, two];
      });
      const results = await Promise.all(pending);
      expect(results).toContain('ok');
      expect(results).toContain('conflict');
      const winner = results[0] === 'ok' ? first.input : second.input;
      const loser = results[0] === 'ok' ? other : serviceTypeId;
      const rows = await db.$client.query(`
        SELECT service_type_id, version, user_id FROM planner_position
        JOIN planner_plan ON planner_plan.id = planner_position.plan_id ORDER BY version, date
      `);
      expect(rows.rows).toEqual([
        { service_type_id: loser, version: 1, user_id: null },
        { service_type_id: loser, version: 1, user_id: null },
        ...winner.users.map((userId) => ({
          service_type_id: winner.serviceTypeId,
          version: 2,
          user_id: userId,
        })),
      ]);
    });
  });

  test('rejects a reviewed rotation after a concurrent availability change', async () => {
    await withPostgres(async (db) => {
      const { serviceTypeId } = await rotationOpenings(db);
      const rotation = await reviewRotation(db, { serviceTypeId, users: ['musician', 'reader'] });
      const pending = await db.transaction(async (tx) => {
        await tx.execute(`SELECT id FROM "user" WHERE id='reader' FOR UPDATE`);
        const availability = changeSchedule({
          db,
          churchId: 'north',
          userId: 'reader',
          locale: 'en',
          change: { type: 'availability', date: rotation.input.to, unavailable: true },
          dispatch: () => {
            throw new Error('Unexpected dispatch');
          },
        });
        await waitForBlockedQueries(db, 1);
        const write = planBatch(rotation);
        await waitForBlockedQueries(db, 2);
        return { availability, write };
      });
      expect(await pending.availability).toBe('ok');
      expect(await pending.write).toBe('conflict');
      const changed = await db.$client.query(`
        SELECT version, user_id FROM planner_position JOIN planner_plan ON planner_plan.id = planner_position.plan_id
        WHERE version <> 1 OR user_id IS NOT NULL
      `);
      expect(changed.rows).toEqual([]);
    });
  });
});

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
  test('blocks manual retries across refreshes until the provider deadline', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      const email = rateLimitedDispatch('60');
      email.resume();
      const scope = {
        db,
        churchId: 'north',
        userId: 'editor',
        locale: 'en',
        dispatch: email.dispatch,
        reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
      };
      const refresh = async () => {
        const snapshot = await readPlanner({
          db,
          churchId: 'north',
          rights: admin,
          coordinatorId: 'editor',
          view: { tab: 'upcoming', page: 0, plan: id },
        });
        return snapshot?.team?.positions[0];
      };
      const retry = async () =>
        await changeSchedule({ ...scope, change: { type: 'retry', id, positionId, version: 2 } });
      let now = Date.now();
      const clock = mock.method(Date, 'now', () => now);
      try {
        const change = { type: 'request', id, positionId, version: 1 };
        expect(await changeSchedule({ ...scope, change })).toBe('ok');
        const retryAt = new Date(now + 60_000).toISOString();
        expect(await refresh()).toMatchObject({
          delivery: 'failed',
          canRetry: false,
          canRemind: false,
          retryAt,
        });
        expect(await retry()).toBe('conflict');
        now += 59_999;
        expect(await refresh()).toMatchObject({ canRetry: false, retryAt });
        expect(await retry()).toBe('conflict');
        expect(email.attempts()).toBe(1);

        now += 1;
        expect(await refresh()).toMatchObject({ canRetry: true });
        const attempts = await Promise.all([retry(), retry()]);
        expect(attempts.toSorted()).toEqual(['conflict', 'ok']);
        expect(email.attempts()).toBe(2);
        const history = await db.$client.query('SELECT outcome, retry_at FROM planner_delivery');
        expect(history.rows).toEqual([{ outcome: 'sent', retry_at: null }]);
      } finally {
        clock.mock.restore();
      }
    });
  });

  for (const { event, change, outcome, result = 'conflict' } of [
    {
      event: 'the coordinator loses access',
      change: "UPDATE organization_member SET role = 'member' WHERE id = 'one'",
      outcome: 'failed',
      result: 'unavailable',
    },
    {
      event: 'the recipient loses access',
      change: "DELETE FROM church_member WHERE id = 'north-reader'",
      outcome: 'failed',
      result: 'conflict',
    },
    {
      event: 'the plan is cancelled',
      change: 'UPDATE planner_plan SET cancelled = true',
      outcome: 'superseded',
    },
    {
      event: 'the assignment is withdrawn',
      change:
        'UPDATE planner_position SET user_id = NULL, membership = NULL, status = NULL, request_id = NULL',
      outcome: 'superseded',
    },
    {
      event: 'the assignment is replaced',
      change: `UPDATE planner_position SET user_id = 'musician', membership = '["three","north-musician"]',
        status = 'assigned', request_id = NULL`,
      outcome: 'superseded',
    },
    {
      event: 'the recipient loses verification',
      change: `UPDATE "user" SET email_verified = false WHERE id = 'reader'`,
      outcome: 'unverified',
      result: 'ok',
    },
    {
      event: 'the verified address changes',
      change: `UPDATE "user" SET email = 'new@example.com' WHERE id = 'reader'`,
      outcome: 'superseded',
    },
    {
      event: 'another attempt claims the delivery',
      change: 'UPDATE planner_delivery SET retried_at = now()',
      outcome: 'sending',
    },
    {
      event: 'only the plan title changes',
      change: "UPDATE planner_plan SET title = 'Sunday service', version = version + 1",
      outcome: 'sent',
      result: 'ok',
    },
  ]) {
    test(`rechecks delivery when ${event} during provider backoff`, async () => {
      await withPostgres(async (db) => {
        const { id, positionId } = await assignReader(db);
        const email = rateLimitedDispatch();
        const request = changeSchedule({
          db,
          churchId: 'north',
          userId: 'editor',
          locale: 'en',
          dispatch: email.dispatch,
          change: { type: 'request', id, positionId, version: 1 },
          reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
        });
        try {
          expect(await Promise.race([email.paused, request])).toBe(2000);
          expect(db.$client.idleCount).toBe(db.$client.totalCount);
          await db.$client.query(change);
        } finally {
          email.resume();
        }
        expect(await request).toBe(result);
        expect(email.attempts()).toBe(outcome === 'sent' ? 2 : 1);
        const history = await db.$client.query('SELECT outcome FROM planner_delivery');
        expect(history.rows).toStrictEqual([{ outcome }]);
      });
    });
  }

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
      expect(result).toBe('conflict');
      expect(recipients).toHaveLength(0);
    });
  });
});

async function signupPlans(db: Database) {
  const { id } = await createPlan(db);
  const second = crypto.randomUUID();
  await db.$client.query(`
      UPDATE church_role SET permission = '{"planner.plans":["read"]}' WHERE id = 'north-editor';
      INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
        SELECT church_id, '${second}', service_type_id, date, timezone, 'Other', '', '', '', '', times FROM planner_plan;
      INSERT INTO church_team (church_id,id,name) VALUES ('north','band','Band');
      INSERT INTO church_team_member (church_id,team_id,user_id,organization_member_id,church_member_id,active,leader) VALUES
        ('north','band','reader','two','north-reader',true,false),
        ('north','band','musician','three','north-musician',true,false);
      INSERT INTO planner_service_team SELECT church_id, 'band', service_type_id FROM planner_plan LIMIT 1;
      INSERT INTO planner_team_position VALUES ('north','band','keys','Piano',1);
      INSERT INTO planner_qualification VALUES ('north','band','reader','keys'),('north','band','musician','keys');
      INSERT INTO planner_position (church_id,plan_id,id,name,team_id,team_position_id,seat,signup_id)
        SELECT 'north',id,gen_random_uuid(),'Piano','band','keys',1,gen_random_uuid() FROM planner_plan;
    `);
  const scope = { db, churchId: 'north' };
  const personal = async (userId: string) => await readPersonalSchedule({ ...scope, userId });
  const save = async (userId: string, change: unknown) =>
    await changeSchedule({
      ...scope,
      userId,
      locale: 'en',
      change,
      dispatch: pausedDispatch().dispatch,
    });
  const sheet = await personal('reader');
  const claims = sheet?.opportunities?.map(({ id: planId, version, positionId, offerId }) => ({
    type: 'signup',
    id: planId,
    positionId,
    version,
    offerId,
  }));
  expect(claims).toHaveLength(2);
  return {
    id,
    scope,
    personal,
    save,
    first: claims?.find((row) => row.id === id),
    second: claims?.find((row) => row.id === second),
  };
}

test.describe('Automatic scheduling races', () => {
  test('admits only one of two simultaneous proposals for the same volunteer', async () => {
    await withPostgres(async (db) => {
      const { scope, first, second } = await signupPlans(db);
      await db.$client.query("DELETE FROM planner_qualification WHERE user_id='musician'");
      const run = async (input: unknown) =>
        await automaticSchedule({ ...scope, userId: 'editor', input });
      const prepare = async (id?: string) => {
        const input = { plans: [{ id, version: 1 }], choices: [] };
        const proposal = await run({ ...input, type: 'review' });
        if (typeof proposal === 'string' || !('seats' in proposal)) {
          throw new Error('Missing proposal');
        }
        expect(proposal.seats).toMatchObject([{ selected: 'reader' }]);
        return { ...input, type: 'apply', fingerprint: proposal.fingerprint };
      };
      const a = await prepare(first?.id);
      const b = await prepare(second?.id);
      const results = await Promise.all([run(a), run(b)]);
      expect(results).toContain('conflict');
      expect(results).toContainEqual(expect.objectContaining({ runId: expect.any(String) }));
      const saved = await db.$client.query(
        'SELECT user_id, status FROM planner_position WHERE signup_id IS NULL',
      );
      expect(saved.rows).toEqual([{ user_id: 'reader', status: 'assigned' }]);
    });
  });
});

test.describe('Planner signup races', () => {
  test('records only the winning reply and its reason on a pending invitation', async () => {
    await withPostgres(async (db) => {
      const { id } = await assignReader(db);
      const requestId = crypto.randomUUID();
      await db.$client.query("UPDATE planner_position SET status='pending', request_id=$1", [
        requestId,
      ]);
      const request = { type: 'respond', id, requestId };
      const reply = async (change: unknown) =>
        await changeSchedule({
          db,
          churchId: 'north',
          userId: 'reader',
          locale: 'en',
          change,
          dispatch: pausedDispatch().dispatch,
        });
      const accept = { ...request, response: 'accepted' };
      const decline = { ...request, response: 'declined', reason: 'Working' };
      const results = await Promise.all([reply(accept), reply(decline)]);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      expect(await reply(accept)).toBe('conflict');
      expect(await reply(decline)).toBe('conflict');
      const stored = await db.$client.query('SELECT status, decline_reason FROM planner_position');
      expect(stored.rows).toEqual([
        results[0] === 'ok'
          ? { status: 'accepted', decline_reason: null }
          : { status: 'declined', decline_reason: 'Working' },
      ]);
    });
  });

  test('admits one volunteer and serializes withdrawal against substitute confirmation', async () => {
    await withPostgres(async (db) => {
      const { id, scope, personal, save, first } = await signupPlans(db);
      const results = await Promise.all([save('reader', first), save('musician', first)]);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const original = results[0] === 'ok' ? 'reader' : 'musician';
      const other = original === 'reader' ? 'musician' : 'reader';
      const confirmation = await personal(original);
      const request = { id, requestId: confirmation?.duties[0]?.requestId };
      const choices = await readSubstitutes({ ...scope, userId: original, request });
      expect(
        await save(original, {
          type: 'askSubstitute',
          ...request,
          version: choices?.version,
          key: choices?.people[0]?.key,
        }),
      ).toBe('ok');
      const invitations = await personal(other);
      const offer = invitations?.opportunities?.find((row) => row.id === id);
      const answer = {
        ...first,
        type: 'answerSubstitute',
        version: offer?.version,
        offerId: offer?.offerId,
        response: 'accepted',
      };
      const withdraw = { type: 'withdraw', ...request };
      const race = await Promise.all([save(original, withdraw), save(other, answer)]);
      expect(race.toSorted()).toEqual(['conflict', 'ok']);
      expect(await save(other, answer)).toBe('conflict');
      expect(await save(original, withdraw)).toBe('conflict');
      const stored = await db.$client.query(
        'SELECT status, user_id, substitute, signup_id FROM planner_position WHERE plan_id=$1',
        [id],
      );
      expect(stored.rows).toEqual([
        {
          status: race[0] === 'ok' ? 'declined' : 'accepted',
          user_id: race[0] === 'ok' ? original : other,
          substitute: null,
          signup_id: null,
        },
      ]);
    });
  });

  test('admits one of two overlapping bookings on different plans', async () => {
    await withPostgres(async (db) => {
      const { save, personal, first, second } = await signupPlans(db);
      const results = await Promise.all([save('reader', first), save('reader', second)]);
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const current = await personal('reader');
      expect(current?.duties).toMatchObject([{ status: 'accepted' }]);
      expect(current?.opportunities).toBeUndefined();
    });
  });
});

test.describe('Ministry scheduling', () => {
  test('stops a provider retry when the leader loses the team during backoff', async () => {
    await withPostgres(async (db) => {
      const { id, positionId } = await assignReader(db);
      await db.$client.query(`
        UPDATE church_role SET permission = '{"planner.plans":["read"],"planner.scheduling":["read"],"planner.teamRequests":["write"]}'
          WHERE id = 'north-editor';
        INSERT INTO church_team (church_id, id, name) VALUES ('north', 'band', 'Band');
        INSERT INTO church_team_member (church_id, team_id, user_id, organization_member_id, church_member_id, active, leader) VALUES
          ('north', 'band', 'reader', 'two', 'north-reader', true, false),
          ('north', 'band', 'musician', 'three', 'north-musician', true, true);
        INSERT INTO planner_service_team (church_id, team_id, service_type_id)
          SELECT church_id, 'band', service_type_id FROM planner_plan;
        INSERT INTO planner_team_position (church_id, team_id, id, name, needed) VALUES ('north', 'band', 'keys', 'Piano', 1);
        INSERT INTO planner_qualification (church_id, team_id, user_id, position_id) VALUES ('north', 'band', 'reader', 'keys');
        UPDATE planner_position SET team_id='band', team_position_id='keys', seat=1;
      `);
      const provider = rateLimitedDispatch();
      const request = changeSchedule({
        db,
        churchId: 'north',
        userId: 'musician',
        locale: 'en',
        change: { type: 'request', id, version: 1, positionId },
        reviewedWarnings: [{ id: positionId, overlap: false, unavailable: false }],
        dispatch: provider.dispatch,
      });
      try {
        expect(await Promise.race([provider.paused, request])).toBe(2000);
        await db.$client.query(
          "UPDATE church_team_member SET leader=false WHERE user_id='musician'",
        );
      } finally {
        provider.resume();
      }
      expect(await request).toBe('unavailable');
      expect(provider.attempts()).toBe(1);
    });
  });
});

async function matrixPlans(db: Database) {
  const { id, positionId } = await assignReader(db);
  const teamId = crypto.randomUUID();
  const role = crypto.randomUUID();
  const second = crypto.randomUUID();
  const third = crypto.randomUUID();
  const other = crypto.randomUUID();
  const last = crypto.randomUUID();
  await db.$client.query(`
    INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
      VALUES ('north','86c15163-58a7-45b5-9545-ef6ef68b0657','Youth','','UTC','11:00');
    UPDATE church_role SET permission = '{"planner.plans":["read"],"planner.scheduling":["read"],"planner.teamAssignments":["write"],"planner.teamRequests":["write"]}'
      WHERE id='north-editor';
    INSERT INTO church_team (church_id, id, name) VALUES ('north','${teamId}','Band');
    INSERT INTO church_team_member (church_id,team_id,user_id,organization_member_id,church_member_id,active,leader) VALUES
      ('north','${teamId}','reader','two','north-reader',true,false),
      ('north','${teamId}','musician','three','north-musician',true,true);
    INSERT INTO planner_service_team SELECT church_id, '${teamId}', service_type_id FROM planner_plan;
    INSERT INTO planner_team_position VALUES ('north','${teamId}','${role}','Piano',1);
    INSERT INTO planner_qualification VALUES ('north','${teamId}','reader','${role}');
    UPDATE planner_position SET team_id='${teamId}',team_position_id='${role}',seat=1;
    INSERT INTO planner_plan (church_id,id,service_type_id,date,timezone,title,theme,scripture,venue,notes,times)
      SELECT church_id,week.id,service_type_id,date+week.days,timezone,title,theme,scripture,venue,notes,times
      FROM planner_plan CROSS JOIN (VALUES ('${second}',7),('${third}',14)) AS week(id,days);
    INSERT INTO planner_position (church_id,plan_id,id,name,team_id,team_position_id,seat) VALUES
      ('north','${second}','${other}','Piano','${teamId}','${role}',1),
      ('north','${third}','${last}','Piano','${teamId}','${role}',1);
  `);
  const scope = { db, churchId: 'north', userId: 'musician' };
  const plans = [id, second, third].map((planId) => ({ id: planId, version: 1 }));
  const move = (destination: string) => ({
    type: 'cell',
    sourceId: positionId,
    positionId: destination,
    plans: plans.filter(
      (target) => target.id === id || target.id === (destination === other ? second : third),
    ),
  });
  const review = async (input: unknown) => {
    const result = await staffMatrix({ ...scope, input });
    if (typeof result === 'string') {
      throw new TypeError(result);
    }
    return result;
  };
  const rows = async () => {
    const result = await db.$client.query<{
      version: number;
      user_id: string | null;
      status: string | null;
      request_id: string | null;
    }>(`
    SELECT p.version, s.user_id, s.status, s.request_id FROM planner_position s JOIN planner_plan p ON s.plan_id=p.id
    WHERE s.team_position_id='${role}' ORDER BY p.date`);
    return result.rows;
  };
  const overview = async (userId = scope.userId) =>
    await readOverview({
      ...scope,
      userId,
      coordinatorId: userId,
      rights: admin,
      view: {},
    });
  return {
    scope,
    teamId,
    role,
    plans,
    move,
    review,
    rows,
    overview,
    second,
    third,
    other,
    last,
    positionId,
  };
}

test.describe('Compare weeks staffing', () => {
  test('moves an unsent booking only once when two destinations compete', async () => {
    await withPostgres(async (db) => {
      const { scope, move, review, rows, other, last } = await matrixPlans(db);
      const inputs = [move(other), move(last)];
      const reviews = await Promise.all(inputs.map(review));
      const pending = await db.transaction(async (tx) => {
        await tx.execute('SELECT id FROM planner_plan FOR UPDATE');
        const moves = inputs.map(
          async (input, index) =>
            await staffMatrix({
              ...scope,
              input,
              approval: { fingerprint: reviews[index]?.fingerprint },
            }),
        );
        await waitForBlockedQueries(db, 2);
        return { moves };
      });
      const results = await Promise.all(pending.moves);
      expect(results).toEqual(expect.arrayContaining(['conflict', 'ok']));
      const [source, ...destinations] = await rows();
      expect(source).toEqual({ version: 2, user_id: null, status: null, request_id: null });
      expect(destinations).toEqual(
        expect.arrayContaining([
          { version: 2, user_id: 'reader', status: 'assigned', request_id: null },
          { version: 1, user_id: null, status: null, request_id: null },
        ]),
      );
    });
  });

  test('rejects mismatched weeks, stale availability, hidden services and revoked leadership', async () => {
    await withPostgres(async (db) => {
      const { scope, move, review, rows, other, last, second, overview } = await matrixPlans(db);
      const input = move(other);
      const before = await rows();
      const { fingerprint } = await review(input);
      const apply = async () => await staffMatrix({ ...scope, input, approval: { fingerprint } });
      expect(await staffMatrix({ ...scope, input: { ...input, positionId: last } })).toBe(
        'conflict',
      );
      expect(await staffMatrix({ ...scope, userId: 'reader', input })).toBe('unavailable');
      await db.$client.query(
        `INSERT INTO planner_unavailable SELECT 'north','reader',date FROM planner_plan WHERE id='${second}'`,
      );
      expect(await apply()).toBe('conflict');
      expect(await review(input)).toMatchObject({ seats: [{ candidates: [], gap: 'auto_busy' }] });
      await db.$client.query(`
        DELETE FROM planner_unavailable;
        INSERT INTO planner_settings(church_id,version,restrictions) VALUES
          ('north',1,'[{"userId":"reader","serviceTypeIds":["86c15163-58a7-45b5-9545-ef6ef68b0657"],"assignedOnly":false}]')`);
      expect(await review(input)).toMatchObject({
        seats: [{ candidates: [], gap: 'auto_unqualified' }],
      });
      expect(await apply()).toBe('conflict');
      await db.$client.query(
        `UPDATE planner_settings SET restrictions='[{"userId":"musician","serviceTypeIds":["86c15163-58a7-45b5-9545-ef6ef68b0657"],"assignedOnly":false}]'`,
      );
      expect(await apply()).toBe('unavailable');
      await db.$client.query('DELETE FROM planner_settings');
      const pending = await db.transaction(async (tx) => {
        await tx.execute("UPDATE church_team SET version=version+1 WHERE church_id='north'");
        await tx.execute("UPDATE church_team_member SET leader=false WHERE user_id='musician'");
        const save = apply();
        await waitForBlockedQueries(db, 1);
        return { save };
      });
      expect(await pending.save).toBe('unavailable');
      expect(await overview()).toMatchObject({ team: { roles: [] } });
      expect(await rows()).toEqual(before);
    });
  });

  test('keeps complete personal lineups scoped to selected weeks and preserves every response', async () => {
    await withPostgres(async (db) => {
      const { scope, plans, teamId, role, overview, rows, review, move, other, positionId, third } =
        await matrixPlans(db);
      const secondRole = crypto.randomUUID();
      await db.$client.query(`
        INSERT INTO planner_team_position VALUES ('north','${teamId}','${secondRole}','Guitar',1);
        INSERT INTO planner_qualification VALUES ('north','${teamId}','musician','${secondRole}');
        INSERT INTO planner_position (church_id,plan_id,id,name,team_id,team_position_id,seat)
          SELECT 'north',id,gen_random_uuid(),'Guitar','${teamId}','${secondRole}',1 FROM planner_plan;
        UPDATE planner_position SET status='accepted',request_id='original',responded_at=now() WHERE id='${positionId}';
      `);
      const board = await overview();
      const serviceTypeId = board?.plans[0]?.serviceTypeId;
      const seats = [
        { positionId: role, seat: 1, userId: 'reader' },
        { positionId: secondRole, seat: 1, userId: 'musician' },
      ];
      const preset = { type: 'lineup', teamId, name: 'Band A', serviceTypeId, seats };
      expect(await changePreset({ ...scope, input: { ...preset, seats: seats.slice(0, 1) } })).toBe(
        'unavailable',
      );
      expect(await changePreset({ ...scope, input: preset })).toBe('ok');
      expect(await changePreset({ ...scope, input: preset })).toBe('duplicate_preset');
      const saved = await overview();
      const lineupId = saved?.team?.lineups?.[0]?.id;
      expect(await overview('editor')).toMatchObject({ team: { lineups: [] } });
      const input = { type: 'lineup', plans: plans.slice(0, 2), lineupId };
      expect(await staffMatrix({ ...scope, userId: 'editor', input })).toBe('unavailable');
      expect(await staffMatrix({ ...scope, input: move(other) })).toBe('schedule_locked');
      const { fingerprint, seats: proposed } = await review(input);
      expect(proposed).toHaveLength(4);
      expect(proposed.filter((row) => row.candidates.length)).toHaveLength(3);
      expect(
        await staffMatrix({ ...scope, input: { ...input, plans }, approval: { fingerprint } }),
      ).toBe('conflict');
      expect(await staffMatrix({ ...scope, input, approval: { fingerprint } })).toBe('ok');
      expect(await rows()).toEqual([
        { version: 2, user_id: 'reader', status: 'accepted', request_id: 'original' },
        { version: 2, user_id: 'reader', status: 'assigned', request_id: null },
        { version: 1, user_id: null, status: null, request_id: null },
      ]);
      const requests = await previewMailing({
        ...scope,
        input: {
          audience: 'request',
          plans: plans.slice(0, 2).map((target) => ({ ...target, version: 2 })),
        },
      });
      expect(requests?.recipients).toHaveLength(2);
      expect(requests?.recipients.find((row) => row.name === 'Alex')?.dates).toHaveLength(2);
      const outbox = await db.$client.query('SELECT * FROM planner_outbox');
      expect(outbox.rowCount).toBe(0);
      const finalWeek = { ...input, plans: plans.slice(2) };
      const approved = await review(finalWeek);
      await db.$client.query(`
        DELETE FROM planner_position WHERE plan_id='${third}' AND team_position_id='${secondRole}';
        INSERT INTO planner_position (church_id,plan_id,id,name,team_id,team_position_id,seat)
          VALUES ('north','${third}',gen_random_uuid(),'Piano','${teamId}','${role}',1);
      `);
      expect(await review(finalWeek)).toMatchObject({
        seats: [
          { gap: 'matrix_missing', candidates: [] },
          { gap: 'matrix_missing', candidates: [] },
        ],
      });
      expect(
        await staffMatrix({
          ...scope,
          input: finalWeek,
          approval: { fingerprint: approved.fingerprint },
        }),
      ).toBe('conflict');
      await db.$client.query("DELETE FROM planner_qualification WHERE user_id='reader'");
      expect(await staffMatrix({ ...scope, input: finalWeek })).toBe('conflict');
      const remove = { type: 'remove', id: lineupId };
      expect(await changePreset({ ...scope, userId: 'editor', input: remove })).toBe('conflict');
      expect(await changePreset({ ...scope, input: remove })).toBe('ok');
      expect(await overview()).toMatchObject({ team: { lineups: [] } });
    });
  });
});

test.describe('Compare weeks access and review', () => {
  test('blocks staffing and recipient reviews when a plan moves to a restricted service', async () => {
    await withPostgres(async (db) => {
      const { scope, move, review, other, rows, second } = await matrixPlans(db);
      const input = move(other);
      const before = await rows();
      const { fingerprint } = await review(input);
      const mailing = { audience: 'request', plans: input.plans };
      const automatic = { type: 'review', plans: input.plans, choices: [] };
      expect(await previewMailing({ ...scope, input: mailing })).toMatchObject({
        recipients: [{ name: 'Jo' }],
      });
      expect(await automaticSchedule({ ...scope, input: automatic })).toMatchObject({
        seats: [{ positionId: other }],
      });
      await db.$client.query(`
        INSERT INTO planner_settings(church_id,version,restrictions)
          SELECT 'north',1,jsonb_build_array(jsonb_build_object('userId','musician','serviceTypeIds',jsonb_build_array(service_type_id),'assignedOnly',false))
          FROM planner_plan WHERE id='${second}';
        UPDATE planner_plan SET service_type_id='86c15163-58a7-45b5-9545-ef6ef68b0657'
          WHERE id='${second}'`);
      expect(await staffMatrix({ ...scope, input, approval: { fingerprint } })).toBe('unavailable');
      expect(await previewMailing({ ...scope, input: mailing })).toBeNull();
      expect(await automaticSchedule({ ...scope, input: automatic })).toBe('unavailable');
      expect(await rows()).toEqual(before);
    });
  });

  test('limits direct assignments and custom request previews to eligible people and current plans', async () => {
    await withPostgres(async (db) => {
      const { scope, second, plans, other, last } = await matrixPlans(db);
      const adminScope = { ...scope, userId: 'editor' };
      const positionId = crypto.randomUUID();
      await db.$client.query(`
        INSERT INTO planner_position(church_id,plan_id,id,name) VALUES ('north','${second}','${positionId}','Reader');
        UPDATE planner_position SET status='pending',user_id='reader',membership='["two","north-reader"]',request_id='original'
          WHERE id='${other}';
        UPDATE planner_position SET status='declined',user_id='reader',membership='["two","north-reader"]',request_id='decline'
          WHERE id='${last}';
      `);
      const input = { type: 'cell', positionId, plans: plans.slice(1, 2) };
      expect(await staffMatrix({ ...scope, input })).toBe('unavailable');
      expect(await staffMatrix({ ...adminScope, input: { ...input, positionId: other } })).toBe(
        'schedule_locked',
      );
      const available = await staffMatrix({ ...adminScope, input });
      if (typeof available === 'string') {
        throw new TypeError(available);
      }
      expect(available.seats[0]?.candidates.map((candidate) => candidate.userId)).not.toContain(
        'reader',
      );
      const assign = async (userId: string) =>
        await staffMatrix({
          ...adminScope,
          input,
          approval: { userId, fingerprint: available.fingerprint },
        });
      expect(await assign('reader')).toBe('conflict');
      expect(await assign('editor')).toBe('ok');
      const selected = [{ id: second, version: 2 }];
      const request = { audience: 'request', plans: selected, teamId: '' };
      expect(await previewMailing({ ...scope, input: request })).toBeNull();
      expect(await previewMailing({ ...adminScope, input: request })).toMatchObject({
        recipients: [{ name: 'Sam' }],
      });
      const automatic = { type: 'review', plans: [...selected, ...plans.slice(2)], choices: [] };
      expect(
        await automaticSchedule({ ...scope, openingsOnly: true, input: automatic }),
      ).toMatchObject({ seats: [] });
      expect(await automaticSchedule({ ...scope, input: automatic })).toMatchObject({
        seats: [{ positionId: last }],
      });
      const statuses = await db.$client.query(
        'SELECT request_id, status FROM planner_position WHERE request_id IS NOT NULL ORDER BY status',
      );
      expect(statuses.rows).toEqual([
        { request_id: 'decline', status: 'declined' },
        { request_id: 'original', status: 'pending' },
      ]);
    });
  });

  test('keeps named views private across access changes and membership replacement', async () => {
    await withPostgres(async (db) => {
      const { scope, overview } = await matrixPlans(db);
      const initial = await overview();
      const serviceTypeId = initial?.plans[0]?.serviceTypeId;
      const view = {
        type: 'view',
        name: 'Spring',
        period: { from: '2031-04-01', to: '2031-04-30', serviceTypeId },
        compare: true,
        filters: { series: 'Freedom', season: 'Spring' },
        rows: ['teams_tab', 'positions'],
      };
      expect(await changePreset({ ...scope, input: { ...view, rows: ['private'] } })).toBe(
        'invalid',
      );
      expect(await changePreset({ ...scope, input: view })).toBe('ok');
      expect(await overview()).toMatchObject({ views: [view] });
      const adminView = await overview('editor');
      expect(adminView?.views).toBeUndefined();
      await db.$client.query(`INSERT INTO planner_settings(church_id,version,restrictions) VALUES
        ('north',1,'[{"userId":"musician","serviceTypeIds":["86c15163-58a7-45b5-9545-ef6ef68b0657"],"assignedOnly":false}]')`);
      const limited = await overview();
      expect(limited?.views).toBeUndefined();
      expect(await changePreset({ ...scope, input: view })).toBe('unavailable');
      await db.$client.query(`
        DELETE FROM planner_settings;
        DELETE FROM church_team_member WHERE user_id='musician';
        UPDATE church_member SET id='new-member' WHERE id='north-musician'`);
      const replacement = await overview();
      expect(replacement?.views).toBeUndefined();
    });
  });
});
