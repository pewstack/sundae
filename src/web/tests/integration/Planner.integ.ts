import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  createChurch,
  findChurchAccess,
  setChurchTimezone,
  upsertChurchRole,
} from '@sundae/app-churches/queries';
import type { PlanEdit } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  changePlan,
  readServices,
  readServiceTypes,
  saveServiceType,
} from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { withPostgres } from './PostgresFixture';

const service = {
  id: 'b6bf1dd0-9952-4338-aea5-33a0a9de9001',
  version: 0,
  name: 'Sunday worship',
  venue: 'Sanctuary',
  timezone: 'Europe/Stockholm',
  time: '10:00',
};

async function setup(db: Database) {
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, '../../../../migrations'),
  });
  await db.$client.query(`
    INSERT INTO "user" (id, name, email) VALUES
      ('owner', 'Owner', 'owner@example.org'), ('reader', 'Reader', 'reader@example.org');
    INSERT INTO organization (id, name, slug, metadata) VALUES
      ('org', 'Churches', 'churches', '{"timeZone":"Europe/Stockholm"}'),
      ('other', 'Other', 'other', NULL);
    INSERT INTO organization_member (id, organization_id, user_id, role) VALUES
      ('1', 'org', 'owner', 'owner'), ('2', 'org', 'reader', 'member');
    INSERT INTO church (id, name, slug, organization_id) VALUES
      ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org'),
      ('other', 'North', 'north', 'other');
    INSERT INTO church_member (id, church_id, user_id) VALUES
      ('1', 'north', 'reader'), ('2', 'other', 'reader');
    INSERT INTO church_app (id, church_id, app_id, enabled)
      SELECT id, id, 'planner', true FROM church;`);
  const north = { db, organizationId: 'org', churchId: 'north', userId: 'owner' };
  const reader = { ...north, userId: 'reader' };
  const role = { db, churchId: 'north', name: 'member' };
  await upsertChurchRole({ ...role, permissions: { 'planner.plans': ['read'] } });
  return { north, reader, role };
}

test.describe('Planner service types', () => {
  test('isolates identical IDs, names and grants across churches and organizations', async () => {
    await withPostgres(async (db) => {
      const { north, reader } = await setup(db);
      const south = { ...north, churchId: 'south' };
      expect(await saveServiceType(north, service)).toBe('ok');
      expect(await saveServiceType(south, { ...service, venue: 'Chapel' })).toBe('ok');
      expect(await saveServiceType(north, { ...service, version: 1, venue: 'Hall' })).toBe('ok');
      expect(await readServiceTypes(south)).toMatchObject({
        types: [{ venue: 'Chapel', version: 1 }],
      });
      expect(await readServiceTypes(reader)).toMatchObject({ types: [] });
      await db.$client.query(
        `
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times)
        VALUES ('north','plan',$1,'2026-03-29','UTC','Saved','','','Reader venue','',
          '[{"kind":"service","id":"start","time":"09:00"}]')`,
        [service.id],
      );
      expect(await readServiceTypes(reader)).toEqual({
        canCreate: false,
        canEdit: false,
        timezone: 'UTC',
        types: [{ ...service, venue: 'Reader venue', time: '09:00', timezone: 'UTC', version: 2 }],
      });
      await db.$client.query(`INSERT INTO planner_settings (church_id, version, restrictions)
        VALUES ('north', 1, '[{"userId":"reader","serviceTypeIds":null,"assignedOnly":true}]')`);
      expect(await readServiceTypes(reader)).toMatchObject({ types: [] });
      const denied = [
        { ...reader, churchId: 'south' },
        { ...reader, organizationId: 'other', churchId: 'other' },
        { ...north, organizationId: 'other' },
        { ...north, organizationId: 'other', churchId: 'other' },
      ];
      await Promise.all(
        denied.map(async (scope) => {
          expect(await readServiceTypes(scope)).toBeNull();
          expect(await saveServiceType(scope, service)).toBe('unavailable');
        }),
      );
      expect(await saveServiceType(reader, { ...service, version: 2 })).toBe('unavailable');
      expect(await saveServiceType(north, { ...service, churchId: 'south' })).toBe('invalid');
    });
  });

  test('rechecks access when a role, membership or running app changes', async () => {
    await withPostgres(async (db) => {
      const { north, reader, role } = await setup(db);
      await upsertChurchRole({ ...role, permissions: { 'planner.serviceTypes': ['write'] } });
      expect(await readServiceTypes(reader)).toBeNull();
      expect(await saveServiceType(reader, service)).toBe('unavailable');
      await upsertChurchRole({
        ...role,
        permissions: { 'planner.serviceTypes': ['write'], 'planner.plans': ['read'] },
      });
      expect(await saveServiceType(reader, service)).toBe('ok');
      const hidden = { ...service, id: crypto.randomUUID(), name: 'Midweek' };
      expect(await saveServiceType(north, hidden)).toBe('ok');
      await db.$client.query(
        `INSERT INTO planner_settings (church_id, version, restrictions)
        VALUES ('north', 1, $1)`,
        [JSON.stringify([{ userId: 'reader', serviceTypeIds: [service.id], assignedOnly: false }])],
      );
      expect(await readServiceTypes(reader)).toMatchObject({
        canCreate: false,
        canEdit: true,
        types: [{ id: service.id }],
      });
      expect(await saveServiceType(reader, { ...hidden, version: 1 })).toBe('unavailable');
      expect(await saveServiceType(reader, hidden)).toBe('unavailable');
      expect(await saveServiceType(reader, { ...service, version: 1 })).toBe('ok');
      await db.$client.query("DELETE FROM church_member WHERE user_id = 'reader'");
      expect(await saveServiceType(reader, { ...service, version: 2 })).toBe('unavailable');
      await db.$client.query("UPDATE church_app SET enabled = false WHERE church_id = 'north'");
      expect(await readServiceTypes(north)).toBeNull();
      expect(await saveServiceType(north, { ...service, version: 2 })).toBe('unavailable');
    });
  });

  test('rejects duplicate names and competing saves without replacing stored attachments', async () => {
    await withPostgres(async (db) => {
      const { north } = await setup(db);
      expect(await saveServiceType(north, service)).toBe('ok');
      const other = { ...service, id: crypto.randomUUID(), name: '  SUNDAY worship ' };
      expect(await saveServiceType(north, other)).toBe('duplicate_type');
      expect(await saveServiceType(north, { ...other, name: 'Midweek' })).toBe('ok');
      expect(await saveServiceType(north, { ...other, version: 1 })).toBe('duplicate_type');
      await db.$client.query(
        `UPDATE planner_service_type SET media = '[{"fileId":"pin"}]' WHERE id = $1`,
        [service.id],
      );
      const results = await Promise.all(
        ['09:30', '11:00'].map(
          async (time) => await saveServiceType(north, { ...service, version: 1, time }),
        ),
      );
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      const saved = await db.$client.query(
        'SELECT version, media FROM planner_service_type WHERE id = $1',
        [service.id],
      );
      expect(saved.rows).toEqual([{ version: 2, media: [{ fileId: 'pin' }] }]);
    });
  });

  test('defaults new churches from the organization and preserves existing service times', async () => {
    await withPostgres(async (db) => {
      const { north } = await setup(db);
      const church = await createChurch({
        db,
        organizationId: 'org',
        creatorId: 'owner',
        name: 'West',
        apps: [plannerApp],
      });
      const west = { ...north, churchId: church.id };
      expect(await findChurchAccess(west)).toMatchObject({ timezone: 'Europe/Stockholm' });
      expect(await readServiceTypes(west)).toBeNull();
      await saveServiceType(north, service);
      await setChurchTimezone({ ...north, organizationId: 'other', timezone: 'Europe/Paris' });
      expect(await readServiceTypes(north)).toMatchObject({ timezone: 'UTC' });
      await setChurchTimezone({ ...north, timezone: 'America/New_York' });
      expect(await readServiceTypes(north)).toMatchObject({
        timezone: 'America/New_York',
        types: [{ time: '10:00', timezone: 'Europe/Stockholm' }],
      });
    });
  });
});

const sunday: PlanEdit = {
  id: 'cd3d050e-ab73-480b-8111-46cf494cdaa6',
  version: 0,
  serviceTypeId: service.id,
  date: '2096-03-01',
  timezone: 'Europe/Stockholm',
  title: 'Spring',
  theme: 'Hope',
  venue: 'Hall',
  scripture: '',
  notes: 'Shared',
  times: [
    { kind: 'service', id: crypto.randomUUID(), dayOffset: 0, time: '11:00', label: '' },
    { kind: 'rehearsal', id: crypto.randomUUID(), dayOffset: -1, time: '19:30', label: 'Choir' },
  ],
};

async function planFixture(db: Database) {
  const scope = await setup(db);
  expect(await saveServiceType(scope.north, service)).toBe('ok');
  expect(await changePlan(scope.north, { type: 'plan', plan: sunday })).toBe('ok');
  return scope;
}

test.describe('Dated services', () => {
  test('shows the latest save at the same link and rejects competing saves and stale archive requests', async () => {
    await withPostgres(async (db) => {
      const { north, reader } = await planFixture(db);
      const link = { plan: sunday.id };
      expect(await readServices(reader, link)).toMatchObject({
        selected: { details: { title: 'Spring', version: 1 } },
      });
      const changes = ['First', 'Second'].map((title) => ({
        type: 'plan',
        plan: { ...sunday, title, version: 1 },
      }));
      const results = await Promise.all(
        changes.map(async (change) => await changePlan(north, change)),
      );
      expect(results.toSorted()).toEqual(['conflict', 'ok']);
      expect(
        await changePlan(north, { type: 'archive', id: sunday.id, version: 1, archived: true }),
      ).toBe('conflict');
      expect(await readServices(reader, link)).toMatchObject({
        selected: { details: { title: changes[results.indexOf('ok')]?.plan.title, version: 2 } },
      });
      expect(await changePlan(north, { type: 'plan', plan: sunday })).toBe('conflict');
      expect(await readServices(reader, { plan: crypto.randomUUID() })).toBeNull();
      expect(await readServices(reader, { plan: ['bad', 'link'] })).toBeNull();
    });
  });

  test('shows the same plans in the agenda and calendar across month boundaries and archives', async () => {
    await withPostgres(async (db) => {
      const { north, reader, role } = await planFixture(db);
      const archive = { type: 'archive', id: sunday.id, version: 1, archived: true };
      const calendar = { layout: 'calendar', day: '2096-02-29' };
      expect(await readServices(reader, {})).toMatchObject({
        plans: [{ id: sunday.id, starts: ['11:00'] }],
      });
      expect(await readServices(reader, calendar)).toMatchObject({
        calendar: {
          markers: ['2096-02-29'],
          agenda: [{ planId: sunday.id, kind: 'rehearsal', time: '19:30' }],
        },
      });
      expect(await readServices(reader, { ...calendar, day: sunday.date })).toMatchObject({
        calendar: {
          markers: [sunday.date],
          agenda: [{ planId: sunday.id, kind: 'service', time: '11:00' }],
        },
      });
      expect(await changePlan(reader, archive)).toBe('unavailable');
      expect(await changePlan(north, archive)).toBe('ok');
      expect(await readServices(reader, { plan: sunday.id })).toBeNull();
      expect(await readServices(reader, { tab: 'archived' })).toBeNull();
      expect(await readServices(north, calendar)).toMatchObject({
        calendar: { markers: [], agenda: [] },
      });
      expect(await readServices(north, { ...calendar, tab: 'archived' })).toMatchObject({
        calendar: { markers: ['2096-02-29'] },
      });
      expect(await changePlan(north, { type: 'plan', plan: { ...sunday, version: 2 } })).toBe(
        'conflict',
      );
      await upsertChurchRole({
        ...role,
        permissions: { 'planner.plans': ['read'], 'planner.archives': ['read'] },
      });
      expect(await readServices(reader, { plan: sunday.id })).toMatchObject({
        selected: { archived: true },
      });
      const restore = { ...archive, archived: false, version: 2 };
      expect(await changePlan(reader, restore)).toBe('unavailable');
      expect(await changePlan(north, restore)).toBe('ok');
      expect(await readServices(reader, { plan: sunday.id })).toMatchObject({
        selected: { archived: false, details: { version: 3 } },
      });
    });
  });

  test('isolates identical plan IDs and enforces grants and type restrictions on every operation', async () => {
    await withPostgres(async (db) => {
      const { north, reader, role } = await planFixture(db);
      const south = { ...north, churchId: 'south' };
      expect(await changePlan(south, { type: 'plan', plan: sunday })).toBe('unavailable');
      await saveServiceType(south, service);
      expect(await changePlan(south, { type: 'plan', plan: { ...sunday, title: 'South' } })).toBe(
        'ok',
      );
      const edit = { type: 'plan', plan: { ...sunday, version: 1, title: 'New' } };
      const link = { plan: sunday.id };
      expect(await changePlan(reader, edit)).toBe('unavailable');
      await upsertChurchRole({ ...role, permissions: { 'planner.plans': ['read', 'write'] } });
      expect(
        await changePlan(reader, { type: 'plan', plan: { ...sunday, id: crypto.randomUUID() } }),
      ).toBe('unavailable');
      expect(await changePlan(reader, edit)).toBe('ok');
      expect(await readServices(south, link)).toMatchObject({
        selected: { details: { title: 'South', version: 1 } },
      });
      expect(await readServices({ ...reader, churchId: 'south' }, link)).toBeNull();
      expect(await readServices({ ...north, organizationId: 'other' }, link)).toBeNull();
      await upsertChurchRole({
        ...role,
        permissions: { 'planner.plans': ['read'], 'planner.creation': ['write'] },
      });
      expect(await changePlan(reader, { ...edit, plan: { ...edit.plan, version: 2 } })).toBe(
        'unavailable',
      );
      expect(
        await changePlan(reader, {
          type: 'plan',
          plan: { ...sunday, id: crypto.randomUUID(), date: '2003-01-05' },
        }),
      ).toBe('ok');
      expect(await readServices(reader, { tab: 'past' })).toMatchObject({
        plans: [{ date: '2003-01-05' }],
      });
      await db.$client.query(`INSERT INTO planner_settings (church_id, version, restrictions)
        VALUES ('north',1,'[{"userId":"reader","serviceTypeIds":[],"assignedOnly":false}]')`);
      expect(await readServices(reader, link)).toBeNull();
      expect(await readServices(reader, { layout: 'calendar', day: sunday.date })).toMatchObject({
        calendar: { markers: [], agenda: [] },
      });
      expect(await changePlan(reader, { type: 'plan', plan: sunday })).toBe('unavailable');
      await db.$client.query("UPDATE church_app SET enabled = false WHERE church_id='north'");
      expect(await readServices(north, link)).toBeNull();
      expect(await changePlan(north, edit)).toBe('unavailable');
    });
  });

  test('rejects skipped local times, duplicate starts and attempts to change protected fields', async () => {
    await withPostgres(async (db) => {
      const { north } = await planFixture(db);
      const start = { ...sunday.times[0], time: '02:30' };
      const plan = { ...sunday, version: 1, date: '2026-03-29', times: [start] };
      expect(await changePlan(north, { type: 'plan', plan })).toBe('invalid_time');
      expect(
        await changePlan(north, {
          type: 'plan',
          plan: { ...plan, times: [start, { ...start, id: crypto.randomUUID() }] },
        }),
      ).toBe('invalid_plan');
      expect(await changePlan(north, { type: 'plan', plan: { ...plan, archived: true } })).toBe(
        'invalid_plan',
      );
      expect(await changePlan(north, { type: 'plan', plan: { ...plan, churchId: 'south' } })).toBe(
        'invalid_plan',
      );
      await db.$client.query(
        `INSERT INTO planner_completion (church_id,plan_id,service_id,token,songs,author_id,updated_at)
        VALUES ('north',$1,$2,'token','[]','owner',now())`,
        [sunday.id, start.id],
      );
      expect(await changePlan(north, { type: 'plan', plan: { ...plan, date: '2026-03-30' } })).toBe(
        'linked_schedule',
      );
      expect(
        await changePlan(north, {
          type: 'plan',
          plan: { ...sunday, version: 1, title: 'Updated' },
        }),
      ).toBe('ok');
    });
  });
});
