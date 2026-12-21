import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import type {
  PlanEdit,
  PlannerChange,
  PlannerView,
  ServiceType,
} from '@sundae/app-planner/contracts';
import { changePlanner, readPlanner } from '@sundae/app-planner/queries';
import { createDbConnection } from '@sundae/libs/db';

const north = { churchId: 'north', canEdit: true };
const south = { churchId: 'south', canEdit: true };
const reader = { churchId: 'north', canEdit: false };
const upcoming = { tab: 'upcoming', page: 0 } as const;
const past = { tab: 'past', page: 0 } as const;

async function openPlanner() {
  const data = await PGlite.create({ extensions: { pg_trgm } });
  const folder = new URL('../../../../migrations/', import.meta.url);
  const contents = await readdir(folder);
  const files = contents.filter((file) => file.endsWith('.sql')).toSorted();
  const sources = await Promise.all(
    files.map(async (file) => await readFile(new URL(file, folder), 'utf-8')),
  );
  await data.exec(sources.join('\n'));
  await data.exec(`
    INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
    INSERT INTO church (id, name, slug, organization_id, timezone) VALUES
      ('north','North','north','org','America/New_York'), ('south','South','south','org','UTC');
  `);
  const server = new PGLiteSocketServer({ db: data, port: 0 });
  await server.start();
  const db = createDbConnection({
    connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    maxConnections: 1,
  });
  return {
    read: async (view: PlannerView, scope = north) => await readPlanner({ db, ...scope, view }),
    save: async (change: PlannerChange, scope = north) =>
      await changePlanner({ db, ...scope, change }),
    close: async () => {
      await db.$client.end();
      await server.stop();
      await data.close();
    },
  };
}

const serviceType: ServiceType = {
  id: crypto.randomUUID(),
  name: 'Sunday',
  venue: 'Sanctuary',
  timezone: 'America/New_York',
  time: '09:00',
  version: 0,
};
const plan: PlanEdit = {
  id: crypto.randomUUID(),
  version: 0,
  serviceTypeId: serviceType.id,
  title: 'Palm Sunday',
  date: '2025-03-02',
  timezone: serviceType.timezone,
  theme: 'Peace',
  venue: serviceType.venue,
  scripture: 'John 12',
  notes: 'Private notes',
  times: [
    { id: crypto.randomUUID(), kind: 'service', dayOffset: 0, time: '11:00', label: '' },
    { id: crypto.randomUUID(), kind: 'service', dayOffset: 0, time: '09:00', label: '' },
    { id: crypto.randomUUID(), kind: 'arrival', dayOffset: 0, time: '08:15', label: 'Choir' },
    { id: crypto.randomUUID(), kind: 'rehearsal', dayOffset: -4, time: '19:30', label: '' },
  ],
};

test.describe('Planner storage', () => {
  let store: Awaited<ReturnType<typeof openPlanner>>;
  test.beforeAll(async () => {
    store = await openPlanner();
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
  });
  test.afterAll(async () => {
    await store.close();
  });

  test('scopes draft reads, writes and type references to one church', async () => {
    const view = { ...past, plan: plan.id };
    const visible = await store.read(past, reader);
    expect(visible?.plans).toEqual([]);
    expect(await store.read(view, reader)).toBeNull();
    expect(await store.read(view, south)).toBeNull();
    expect(await store.save({ type: 'plan', plan }, reader)).toBe('unavailable');
    expect(await store.save({ type: 'plan', plan }, south)).toBe('invalid');
    expect(
      await store.save({ type: 'cancel', id: plan.id, version: 1, cancelled: true }, south),
    ).toBe('conflict');
    expect(
      await store.save(
        { type: 'copy', id: plan.id, version: 1, date: '2025-03-09', newId: crypto.randomUUID() },
        south,
      ),
    ).toBe('conflict');
    const unchanged = await store.read(view);
    expect(unchanged?.active).toMatchObject({
      title: plan.title,
      version: 1,
      cancelled: false,
    });
  });

  test('rejects duplicate type names and stale defaults without changing saved schedules', async () => {
    const type = { ...serviceType, id: crypto.randomUUID(), name: 'Midweek' };
    expect(await store.save({ type: 'serviceType', serviceType: type })).toBe('ok');
    const edit = { ...type, version: 1, time: '19:00' };
    expect(await store.save({ type: 'serviceType', serviceType: edit })).toBe('ok');
    expect(await store.save({ type: 'serviceType', serviceType: edit })).toBe('conflict');
    expect(
      await store.save({
        type: 'serviceType',
        serviceType: { ...type, id: crypto.randomUUID(), name: ' midWEEK ' },
      }),
    ).toBe('duplicate_type');
    expect(await store.save({ type: 'serviceType', serviceType: type }, south)).toBe('ok');
    const midweek = await store.read({ ...past, serviceTypeId: type.id });
    expect(midweek?.plans).toEqual([]);
    const sundays = await store.read({ ...past, serviceTypeId: serviceType.id });
    expect(sundays?.plans).toContainEqual(
      expect.objectContaining({ id: plan.id, services: ['09:00', '11:00'] }),
    );
  });

  test('copies local times across daylight saving and guards every versioned mutation', async () => {
    const id = crypto.randomUUID();
    const copy = { type: 'copy', id: plan.id, newId: id, version: 1, date: '2025-03-09' } as const;
    expect(await store.save(copy)).toBe('ok');
    expect(await store.save(copy)).toBe('conflict');
    const view = { ...past, plan: id };
    const saved = await store.read(view);
    expect(saved?.timezone).toBe('America/New_York');
    expect(saved?.active).toEqual({
      ...plan,
      id,
      version: 1,
      date: copy.date,
      times: plan.times.toReversed(),
      archived: false,
      cancelled: false,
    });
    const edit = {
      type: 'plan',
      plan: { ...plan, id, version: 1, title: 'New title', date: '2099-12-01' },
    } as const;
    expect(await store.save(edit)).toBe('ok');
    expect(await store.save(edit)).toBe('conflict');
    expect(await store.save({ ...copy, id, newId: crypto.randomUUID() })).toBe('conflict');
    expect(await store.save({ type: 'cancel', id, version: 1, cancelled: true })).toBe('conflict');
    expect(await store.save({ type: 'cancel', id, version: 2, cancelled: true })).toBe('ok');
    const cancelled = await store.read(upcoming);
    expect(cancelled?.active).toMatchObject({ id, cancelled: true });
    expect(await store.save({ type: 'archive', id, version: 2, archived: true })).toBe('conflict');
    expect(await store.save({ type: 'archive', id, version: 3, archived: true })).toBe('ok');
    const current = await store.read(upcoming);
    expect(current?.plans).toEqual([]);
    const archived = await store.read({ tab: 'archived', page: 0 });
    expect(archived?.active).toMatchObject({
      id,
      version: 4,
    });
    expect(await store.save({ type: 'archive', id, version: 4, archived: false })).toBe('ok');
    expect(await store.save({ type: 'cancel', id, version: 5, cancelled: false })).toBe('ok');
    const restored = await store.read(upcoming);
    expect(restored?.active).toMatchObject({
      id,
      cancelled: false,
      archived: false,
      version: 6,
    });
    const original = await store.read(past);
    expect(original?.active).toMatchObject({ id: plan.id, version: 1 });
  });

  test('rejects a copy into the spring clock gap without writing a partial draft', async () => {
    const id = crypto.randomUUID();
    const newId = crypto.randomUUID();
    const times = [
      { id: crypto.randomUUID(), kind: 'service', dayOffset: 0, time: '02:30', label: '' },
    ] satisfies PlanEdit['times'];
    expect(await store.save({ type: 'plan', plan: { ...plan, id, times } })).toBe('ok');
    expect(await store.save({ type: 'copy', id, newId, version: 1, date: '2025-03-09' })).toBe(
      'invalid_time',
    );
    expect(await store.read({ ...past, plan: newId })).toBeNull();
  });
});
