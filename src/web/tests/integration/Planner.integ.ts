import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import type {
  OrderItem,
  PlanEdit,
  PlannerChange,
  PlannerView,
  ServiceType,
} from '@sundae/app-planner/contracts';
import {
  changePlanner,
  planStatus,
  readPlanner,
  readPlannerMusic,
  readSongDestinations,
} from '@sundae/app-planner/queries';
import type { CollectionEdit, SongEdit } from '@sundae/app-songs/contracts';
import { changeSongs, lookupSong, readCollectionChoices } from '@sundae/app-songs/queries';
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
    INSERT INTO "user" (id, name, email) VALUES
      ('editor', 'Sam', 'sam@example.com'), ('musician', 'Max', 'max@example.com');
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
    db,
    read: async (view: PlannerView | 'templates', scope = north) =>
      await readPlanner({ db, ...scope, view }),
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

function baptism(serviceId: string): OrderItem {
  return {
    id: crypto.randomUUID(),
    kind: 'general',
    section: 'during',
    title: 'Baptism',
    leader: 'Pastor',
    key: '',
    duration: 720,
    cue: 'Fade',
    notes: '',
    music: 'Piano',
    technical: 'Mic 2',
    serviceIds: [serviceId],
  };
}

const musician = { userId: 'musician', canEdit: false };
const planner = { ...north, songs: musician };
const library = { ...north, userId: 'editor' };
function newSong(): SongEdit {
  return {
    id: crypto.randomUUID(),
    songId: crypto.randomUUID(),
    version: 0,
    title: 'Light',
    arrangement: 'Acoustic',
    writer: 'Jo',
    artist: '',
    credits: '',
    source: '',
    language: 'en',
    chart: '[G]Morning light',
    key: 'G',
    tempo: 90,
    meter: '4/4',
  };
}

async function publish(
  db: ReturnType<typeof createDbConnection>,
  song: SongEdit,
  churchId = 'north',
) {
  const scope = { ...library, db, churchId };
  expect(await changeSongs({ ...scope, change: { type: 'publish', song } })).toBe('ok');
  const result = await lookupSong({
    ...scope,
    query: { type: 'versions', songId: song.songId, arrangementId: song.id },
  });
  const current = result.type === 'versions' && result.versions[0];
  if (!current) {
    throw new Error('Missing published song');
  }
  return current.revisionId;
}

function appearance(revisionId: string): OrderItem {
  return { ...baptism(''), serviceIds: null, kind: 'song', title: 'Light', key: 'D', revisionId };
}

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
      times: plan.times.toReversed().map((slot) => ({ ...slot, id: expect.any(String) })),
      starts: expect.any(Object),
      order: { items: [], targetMinutes: null },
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

  test('guards order versions, service selections and archived plans', async () => {
    const id = crypto.randomUUID();
    const view = { ...past, plan: id };
    const [late, early, arrival] = plan.times;
    if (!late || !early || !arrival) {
      throw new Error('Missing fixture');
    }
    expect(await store.save({ type: 'plan', plan: { ...plan, id } })).toBe('ok');
    const order = { items: [baptism(late.id)], targetMinutes: 45 };
    const change = { type: 'order', id, version: 1, order } as const;
    expect(await store.save(change, reader)).toBe('unavailable');
    expect(await store.save(change, south)).toBe('conflict');
    const invalid = await Promise.all(
      [arrival.id, crypto.randomUUID()].map(
        async (serviceId) =>
          await store.save({ ...change, order: { ...order, items: [baptism(serviceId)] } }),
      ),
    );
    expect(invalid).toEqual(['invalid_order', 'invalid_order']);
    expect(await store.save(change)).toBe('ok');
    expect(await store.save(change)).toBe('conflict');
    const edit = { ...plan, id, times: [early] };
    expect(await store.save({ type: 'plan', plan: { ...edit, version: 1 } })).toBe('conflict');
    expect(await store.save({ type: 'plan', plan: { ...edit, version: 2 } })).toBe(
      'service_in_use',
    );
    expect(
      await store.save({
        type: 'plan',
        plan: { ...edit, version: 2, times: [early, { ...late, time: '08:00' }] },
      }),
    ).toBe('ok');
    const saved = await store.read(view);
    expect(saved?.active?.order).toEqual(order);
    expect(saved?.active?.starts[late.id]).toBe(Date.parse('2025-03-02T13:00:00Z'));
    expect(await store.save({ type: 'archive', id, version: 3, archived: true })).toBe('ok');
    expect(await store.save({ ...change, version: 4 })).toBe('conflict');
  });

  test('reuses independent orders only within the source church', async () => {
    const id = crypto.randomUUID();
    const [late] = plan.times;
    if (!late) {
      throw new Error('Missing fixture');
    }
    const order = { items: [baptism(late.id)], targetMinutes: 10 };
    expect(await store.save({ type: 'plan', plan: { ...plan, id } })).toBe('ok');
    expect(await store.save({ type: 'order', id, version: 1, order })).toBe('ok');
    const save = { type: 'saveTemplate', name: 'Worship', id, version: 2 } as const;
    expect(await store.save(save, reader)).toBe('unavailable');
    expect(await store.save(save, south)).toBe('conflict');
    expect(await store.save({ ...save, version: 1 })).toBe('conflict');
    expect(await store.save(save)).toBe('ok');
    expect(await store.save({ ...save, name: ' worship ' })).toBe('duplicate_template');
    expect(await store.read('templates', reader)).toBeNull();
    const otherChurch = await store.read('templates', south);
    expect(otherChurch?.templates).toEqual([]);
    const templates = await store.read('templates');
    const template = templates?.templates?.[0];
    if (!template) {
      throw new Error('Missing template');
    }
    expect(template).toMatchObject({ name: 'Worship', count: 1, services: ['09:00', '11:00'] });
    const create = {
      type: 'useTemplate',
      id: template.id,
      newId: crypto.randomUUID(),
      date: '2025-03-09',
    } as const;
    expect(await store.save(create, south)).toBe('unavailable');
    expect(await store.save(create, reader)).toBe('unavailable');
    const ids = new Set([order.items[0]?.id]);
    async function verifyCopy(request: Extract<PlannerChange, { type: 'copy' | 'useTemplate' }>) {
      expect(await store.save(request)).toBe('ok');
      const view = { ...past, plan: request.newId };
      const snapshot = await store.read(view);
      const draft = snapshot?.active;
      const item = draft?.order.items[0];
      const service = draft?.times.find((slot) => slot.time === '11:00');
      if (!draft || !item || !service) {
        throw new Error('Missing copied order');
      }
      expect(ids.has(item.id)).toBeFalsy();
      ids.add(item.id);
      expect(service.id).not.toBe(late?.id);
      expect(draft.starts[service.id]).toBe(Date.parse('2025-03-09T15:00:00Z'));
      expect(draft.order).toEqual({
        ...order,
        items: [{ ...order.items[0], id: item.id, serviceIds: [service.id] }],
      });
      expect(draft.notes).toBe(request.type === 'copy' ? plan.notes : '');
      expect(
        await store.save({
          type: 'order',
          id: draft.id,
          version: 1,
          order: { ...order, items: [] },
        }),
      ).toBe('ok');
    }
    await verifyCopy({ ...create, type: 'copy', id, version: 2 });
    await verifyCopy({ ...create, newId: crypto.randomUUID() });
    await verifyCopy({ ...create, newId: crypto.randomUUID() });
    const original = await store.read({ ...past, plan: id });
    expect(original?.active?.order).toEqual(order);
  });

  test('keeps repeated keys and exact rehearsal pins independent of library revisions', async () => {
    const { db } = store;
    const id = crypto.randomUUID();
    const song = newSong();
    const first = appearance(await publish(db, song));
    const repeat = { ...first, id: crypto.randomUUID(), key: 'F' };
    const order = { items: [first, repeat], targetMinutes: null };
    expect(await store.save({ type: 'plan', plan: { ...plan, id } })).toBe('ok');
    const change = { type: 'order', id, version: 1, order } as const;
    expect(await store.save(change)).toBe('invalid_chart');
    expect(await store.save(change, planner)).toBe('ok');
    const revisionId = await publish(db, {
      ...song,
      version: 1,
      title: 'Dawn',
      chart: '[G]New words',
    });
    const target = { id, version: 2 };
    const read = { db, ...planner, target: { ...target, source: 'draft' as const } };
    expect(await readPlannerMusic({ ...read, canEdit: false })).toBeNull();
    expect(await readPlannerMusic({ ...read, songs: undefined })).toBeNull();
    expect(await readPlannerMusic({ ...read, ...south })).toBeNull();
    const rehearsal = await readPlannerMusic(read);
    expect(rehearsal?.charts).toMatchObject([
      { title: song.title, revisionId: first.revisionId, chart: song.chart },
    ]);
    const view = { ...past, plan: id };
    const before = await store.read(view);
    expect(before?.active?.order).toEqual(order);
    const adopted = { ...repeat, revisionId, title: 'Dawn', key: 'A' };
    const updated = { ...order, items: [first, adopted] };
    expect(await store.save({ ...change, ...target, order: updated }, planner)).toBe('ok');
    expect(await readPlannerMusic(read)).toBeNull();
    const edit = {
      type: 'preferences',
      edit: { setting: 'capo', value: 2, id: first.id },
    } as const;
    expect(await changeSongs({ db, ...north, ...musician, change: edit })).toMatchObject({
      preferences: { capos: { [first.id]: 2 } },
    });
    const latest = { ...read, target: { id, version: 3, source: 'draft' as const } };
    const music = await readPlannerMusic(latest);
    expect(music?.preferences.capos).toEqual({ [first.id]: 2 });
    expect(music?.charts).toHaveLength(2);
    const editor = await readPlannerMusic({ ...latest, songs: library });
    expect(editor?.preferences.capos).toEqual({});
    const after = await store.read(view);
    expect(after?.active?.order).toEqual(updated);
  });

  test('rejects forged pins and keeps only rehearsed charts after archival', async () => {
    const { db } = store;
    const id = crypto.randomUUID();
    const song = newSong();
    const first = appearance(await publish(db, song));
    const foreign = appearance(await publish(db, song, 'south'));
    const other = appearance(
      await publish(db, { ...song, version: 1, chart: '[G]Never rehearsed' }),
    );
    expect(await store.save({ type: 'plan', plan: { ...plan, id } })).toBe('ok');
    const save = async (item: OrderItem, version = 1) =>
      await store.save(
        { type: 'order', id, version, order: { items: [item], targetMinutes: null } },
        planner,
      );
    expect(await save(foreign)).toBe('invalid_chart');
    expect(await save({ ...first, title: 'Forged title' })).toBe('invalid_chart');
    expect(await save({ ...first, key: 'Dm' })).toBe('invalid_chart');
    expect(await save(first)).toBe('ok');
    const target = { id, version: 2 };
    const name = 'Rehearsed';
    expect(await store.save({ type: 'saveTemplate', name, ...target }, planner)).toBe('ok');
    const templates = await store.read('templates');
    const template = templates?.templates?.find((row) => row.name === name);
    if (!template) {
      throw new Error('Missing template');
    }
    const archive = { type: 'archive', songId: song.songId, version: 2, archived: true } as const;
    expect(await changeSongs({ db, ...library, change: archive })).toBe('ok');
    expect(await save({ ...other, id: first.id }, 2)).toBe('invalid_chart');
    const preview = { db, ...planner, target: { ...target, source: 'draft' as const } };
    expect(await readPlannerMusic({ ...preview, previewId: other.revisionId })).toBeNull();
    expect(await readPlannerMusic({ ...preview, previewId: foreign.revisionId })).toBeNull();
    const archived = await readPlannerMusic({ ...preview, previewId: first.revisionId });
    expect(archived?.charts).toMatchObject([
      { revisionId: first.revisionId, chart: song.chart, archived: true },
    ]);
    const copy = {
      type: 'copy',
      ...target,
      date: '2030-03-03',
      newId: crypto.randomUUID(),
    } as const;
    const reuse = {
      type: 'useTemplate',
      id: template.id,
      date: copy.date,
      newId: crypto.randomUUID(),
    } as const;
    expect(await store.save(copy)).toBe('ok');
    expect(await store.save(reuse, planner)).toBe('ok');
    await Promise.all(
      [copy, reuse].map(async (request) => {
        const snapshot = await store.read({ ...upcoming, plan: request.newId });
        const draft = snapshot?.active;
        expect(draft?.order.items[0]).toMatchObject({ title: first.title, key: first.key });
        expect(draft?.order.items[0]?.revisionId).toBeUndefined();
      }),
    );
    expect(
      await store.save({
        type: 'order',
        ...target,
        order: { items: [{ ...first, key: 'G' }], targetMinutes: null },
      }),
    ).toBe('ok');
    const music = await readPlannerMusic({
      db,
      ...planner,
      target: { id, version: 3, source: 'draft' as const },
    });
    expect(music?.charts).toHaveLength(1);
  });

  test('imports only a visible collection version and detaches its ordered appearances', async () => {
    const { db } = store;
    const id = crypto.randomUUID();
    const song = newSong();
    const first = await publish(db, song);
    const second = await publish(db, {
      ...song,
      id: crypto.randomUUID(),
      arrangement: 'Band',
      version: 1,
    });
    const collection: CollectionEdit = {
      id: crypto.randomUUID(),
      title: 'Friday',
      isPublic: false,
      version: 0,
      entries: [
        { id: crypto.randomUUID(), revisionId: second, key: 'A' },
        { id: crypto.randomUUID(), revisionId: first, key: 'D' },
        { id: crypto.randomUUID(), revisionId: second, key: 'G' },
      ],
    };
    const update = async (value: CollectionEdit) =>
      await changeSongs({ db, ...library, change: { type: 'collection', collection: value } });
    expect(await update(collection)).toBe('ok');
    const scope = { db, ...north, ...musician };
    expect(await readCollectionChoices(scope)).toEqual([]);
    expect(await readCollectionChoices({ db, ...library })).toMatchObject([
      { id: collection.id, count: 3 },
    ]);
    expect(await store.save({ type: 'plan', plan: { ...plan, id } })).toBe('ok');
    const request = {
      type: 'importCollection',
      id,
      version: 1,
      collectionId: collection.id,
      collectionVersion: 1,
    } as const;
    expect(await store.save(request, planner)).toBe('collection_unavailable');
    const shared = { ...collection, isPublic: true, version: 1 };
    expect(await update(shared)).toBe('ok');
    expect(await store.save(request, planner)).toBe('collection_unavailable');
    const archive = { type: 'archive', songId: song.songId, version: 2, archived: true } as const;
    expect(await changeSongs({ db, ...library, change: archive })).toBe('ok');
    const current = { ...request, collectionVersion: 2 };
    expect(await store.save(current)).toBe('collection_unavailable');
    expect(await store.save(current, reader)).toBe('unavailable');
    expect(await store.save(current, planner)).toBe('ok');
    expect(await store.save(current, planner)).toBe('conflict');
    expect(await update({ ...shared, version: 2, entries: [], isPublic: false })).toBe('ok');
    const saved = await store.read({ ...past, plan: id });
    const rows = saved?.active?.order.items ?? [];
    expect(rows.map(({ revisionId, key }) => ({ revisionId, key }))).toEqual(
      collection.entries.map(({ revisionId, key }) => ({ revisionId, key })),
    );
    expect(new Set([...rows, ...collection.entries].map((row) => row.id)).size).toBe(6);
    const music = await readPlannerMusic({
      db,
      ...planner,
      target: { id, version: 2, source: 'draft' },
    });
    expect(music?.charts).toHaveLength(2);
  });

  test('limits the Songs shortcut to permitted church plans and the chosen version', async () => {
    const { db } = store;
    const id = crypto.randomUUID();
    const song = newSong();
    const revisionId = await publish(db, song);
    expect(await store.save({ type: 'plan', plan: { ...plan, id, date: '2098-01-05' } })).toBe(
      'ok',
    );
    const choices = await readSongDestinations({ db, ...planner });
    expect(choices).toContainEqual({
      id,
      title: plan.title,
      date: '2098-01-05',
      version: 1,
      time: '09:00',
      service: serviceType.name,
    });
    expect(await readSongDestinations({ db, ...reader })).toEqual([]);
    expect(await readSongDestinations({ db, ...south })).toEqual([]);
    const add = { type: 'appendSong', id, version: 1, revisionId, key: 'D' } as const;
    expect(await store.save(add)).toBe('invalid_chart');
    expect(await store.save(add, reader)).toBe('unavailable');
    expect(await store.save(add, { ...planner, ...south })).toBe('conflict');
    expect(await store.save({ ...add, key: 'Am' }, planner)).toBe('invalid_chart');
    expect(await store.save(add, planner)).toBe('ok');
    expect(await store.save(add, planner)).toBe('conflict');
    const saved = await store.read({ ...upcoming, plan: id });
    expect(saved?.active?.order.items).toMatchObject([{ title: song.title, key: 'D', revisionId }]);
  });
});

test.describe('Planner publication', () => {
  let store: Awaited<ReturnType<typeof openPlanner>>;
  const publisher = { id: 'editor', name: 'Sam' };
  const view = { ...past, plan: plan.id };
  const approve = { type: 'publish', id: plan.id, version: 1, serviceTypeVersion: 1 } as const;

  test.beforeEach(async () => {
    store = await openPlanner();
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
  });
  test.afterEach(async () => {
    await store.close();
  });

  test('binds approval to the church, publisher, reviewed draft and service name', async () => {
    const { db } = store;
    const publishPlan = async (change: unknown) =>
      await changePlanner({ db, ...north, publisher, change });
    expect(await store.save(approve)).toBe('unavailable');
    expect(await changePlanner({ db, ...reader, publisher, change: approve })).toBe('unavailable');
    expect(await changePlanner({ db, ...south, publisher, change: approve })).toBe('conflict');
    expect(await publishPlan({ ...approve, author: 'Other' })).toBe('invalid');
    expect(await store.read({ ...view, published: true })).toBeNull();
    expect(await publishPlan(approve)).toBe('ok');
    expect(await publishPlan(approve)).toBe('conflict');
    expect(await store.save({ type: 'plan', plan: { ...plan, version: 1 } })).toBe('conflict');
    const original = await store.read(view, reader);
    expect(original?.publication).toEqual({
      author: 'Sam',
      publishedAt: expect.any(String),
      serviceName: 'Sunday',
      changes: [{ kind: 'first' }],
    });
    expect(original?.active).toMatchObject({ title: plan.title, notes: plan.notes, version: 2 });
    expect(await store.read({ ...view, published: true })).toEqual(original);
    expect(await store.read(view, { ...south, canEdit: false })).toBeNull();
    expect(
      await store.save({
        type: 'serviceType',
        serviceType: { ...serviceType, name: 'Unapproved', version: 1 },
      }),
    ).toBe('ok');
    expect(await publishPlan({ ...approve, version: 2 })).toBe('conflict');
    const edited = {
      ...plan,
      date: '2099-12-01',
      version: 2,
      title: 'Unapproved',
      notes: 'Draft only',
      times: plan.times.slice(0, 1),
    };
    expect(await store.save({ type: 'plan', plan: edited })).toBe('ok');
    expect(await store.read(view, reader)).toEqual(original);
    const beforePublication = await store.read(upcoming, reader);
    expect(beforePublication?.plans).toEqual([]);
    const review = await store.read(view);
    expect(review?.pendingChanges).toEqual([
      { kind: 'details', fields: ['service_type', 'date', 'title', 'notes', 'schedule'] },
    ]);
    expect(await publishPlan({ ...approve, version: 2, serviceTypeVersion: 2 })).toBe('conflict');
    expect(await publishPlan({ ...approve, version: 3, serviceTypeVersion: 2 })).toBe('ok');
    const latest = await store.read(view, reader);
    expect(latest?.publication?.changes).toEqual(review?.pendingChanges);
    expect(latest?.active).toMatchObject({ ...edited, version: 4 });
    const upcomingList = await store.read(upcoming, reader);
    expect(upcomingList?.plans).toMatchObject([{ title: edited.title, services: ['11:00'] }]);
    const pastList = await store.read(past, reader);
    expect(pastList?.plans).toEqual([]);
  });

  test('separates the same musician’s published charts and settings across churches', async () => {
    const { db } = store;
    const song = newSong();
    const first = appearance(await publish(db, song));
    const otherChart = '[G]A different service';
    const second = {
      ...first,
      revisionId: await publish(db, { ...song, chart: otherChart }, south.churchId),
      key: 'A',
    };
    // Deliberately reuse plan and appearance IDs. Only the church distinguishes them.
    expect(await store.save({ type: 'serviceType', serviceType }, south)).toBe('ok');
    expect(await store.save({ type: 'plan', plan }, south)).toBe('ok');
    async function prepare(church: typeof north, item: OrderItem) {
      const order = { items: [item], targetMinutes: null };
      const scope = { db, ...church, songs: musician, publisher };
      const change = { type: 'order', id: plan.id, version: 1, order } as const;
      expect(await changePlanner({ ...scope, change })).toBe('ok');
      expect(await changePlanner({ ...scope, change: { ...approve, version: 2 } })).toBe('ok');
    }
    await prepare(north, first);
    await prepare(south, second);
    const target = { source: 'published', id: plan.id, version: 3 } as const;
    const access = { db, ...reader, songs: musician, target };
    const away = { ...access, churchId: south.churchId };
    const change = {
      type: 'preferences',
      edit: { setting: 'capo', value: 2, id: first.id },
    } as const;
    await changeSongs({ db, churchId: north.churchId, ...musician, change });
    const before = await readPlannerMusic(away);
    expect(before?.charts).toMatchObject([{ chart: otherChart }]);
    expect(before?.preferences.capos).toEqual({});
    expect(await readPlannerMusic({ ...away, previewId: first.revisionId })).toBeNull();
    await changeSongs({
      db,
      ...musician,
      churchId: south.churchId,
      change: { type: 'preferences', edit: { setting: 'large', value: true } },
    });
    expect(await readPlannerMusic(access)).toMatchObject({
      charts: [{ chart: song.chart }],
      preferences: { large: false, capos: { [first.id]: 2 } },
    });
    const music = await readPlannerMusic(away);
    expect(music?.preferences).toEqual({ chords: true, large: true, capos: {} });
    const home = await store.read(view, reader);
    expect(home?.active?.order.items).toEqual([first]);
    const other = await store.read(view, { ...reader, churchId: south.churchId });
    expect(other?.active?.order.items).toEqual([second]);
  });

  test('grants archived charts only for the open source and the exact approved appearances', async () => {
    const { db } = store;
    const song = newSong();
    const first = appearance(await publish(db, song));
    const repeat = { ...first, id: crypto.randomUUID(), key: 'G' };
    const order = { items: [first, repeat], targetMinutes: 45 };
    const save = { type: 'order', id: plan.id, version: 1, order } as const;
    expect(await store.save(save, planner)).toBe('ok');
    const publishPlan = async (version: number) =>
      await changePlanner({ db, ...north, publisher, change: { ...approve, version } });
    expect(await publishPlan(2)).toBe('ok');
    const revisionId = await publish(db, { ...song, version: 1, chart: '[G]Unapproved' });
    const next = {
      ...order,
      items: [first, { ...repeat, revisionId, key: 'A', technical: 'Mic 3' }],
    };
    expect(await store.save({ ...save, order: next, version: 3 }, planner)).toBe('ok');
    expect(
      await changeSongs({
        db,
        ...library,
        change: { type: 'archive', songId: song.songId, version: 2, archived: true },
      }),
    ).toBe('ok');
    const target = { id: plan.id, version: 3, source: 'published' } as const;
    const access = { db, ...reader, songs: musician, target };
    const approved = await store.read(view, reader);
    expect(approved?.active?.order).toEqual(order);
    expect(await planStatus(access)).toEqual({ music: true, changed: false });
    const pinned = await readPlannerMusic(access);
    expect(pinned?.charts).toMatchObject([{ chart: song.chart, archived: true }]);
    expect(await readPlannerMusic({ ...access, songs: undefined })).toBeNull();
    expect(await readPlannerMusic({ ...access, ...south })).toBeNull();
    expect(await readPlannerMusic({ ...access, previewId: revisionId })).toBeNull();
    expect(await readPlannerMusic({ ...access, target: { ...target, version: 4 } })).toBeNull();
    expect(
      await readPlannerMusic({ ...access, target: { ...target, version: 4, source: 'draft' } }),
    ).toBeNull();
    expect(await publishPlan(4)).toBe('ok');
    expect(await planStatus(access)).toEqual({ music: true, changed: true });
    expect(await readPlannerMusic(access)).toBeNull();
    const latest = await store.read(view, reader);
    expect(latest?.active?.order).toEqual(next);
    expect(latest?.publication?.changes).toEqual([
      { kind: 'key_changed', position: 2, title: 'Light', from: 'G', to: 'A' },
      { kind: 'revised', position: 2, title: 'Light' },
      { kind: 'updated', position: 2, title: 'Light' },
    ]);
    const revised = await readPlannerMusic({ ...access, target: { ...target, version: 5 } });
    expect(revised?.charts).toHaveLength(2);
  });

  test('cancels and withdraws approved plans without releasing pending changes', async () => {
    const { db } = store;
    const save = async (change: PlannerChange) =>
      await changePlanner({ db, ...north, publisher, change });
    expect(await save(approve)).toBe('ok');
    expect(
      await store.save({ type: 'plan', plan: { ...plan, title: 'Pending', version: 2 } }),
    ).toBe('ok');
    const cancel = { type: 'cancel', id: plan.id, version: 3, cancelled: true } as const;
    expect(await store.save(cancel)).toBe('unavailable');
    expect(await save(cancel)).toBe('ok');
    const cancelled = await store.read(view, reader);
    expect(cancelled?.active).toMatchObject({
      title: plan.title,
      cancelled: true,
    });
    const access = {
      db,
      ...reader,
      songs: musician,
      target: { source: 'published' as const, id: plan.id, version: 4 },
    };
    expect(await readPlannerMusic(access)).toBeNull();
    expect(await save({ ...approve, version: 4 })).toBe('conflict');
    const archive = { type: 'archive', id: plan.id, version: 4, archived: true } as const;
    expect(await store.save(archive)).toBe('unavailable');
    expect(await save(archive)).toBe('ok');
    expect(await planStatus(access)).toBeNull();
    expect(await store.read(view, reader)).toBeNull();
    const archived = await store.read({ tab: 'archived', page: 0 }, reader);
    expect(archived?.plans).toEqual([]);
    expect(await save({ ...approve, version: 5 })).toBe('conflict');
    expect(await save({ ...archive, version: 5, archived: false })).toBe('ok');
    expect(await save({ ...cancel, version: 6, cancelled: false })).toBe('ok');
    const restored = await store.read(view, reader);
    expect(restored?.active).toMatchObject({
      title: plan.title,
      cancelled: false,
    });
    const pending = await store.read(view);
    expect(pending?.active?.title).toBe('Pending');
  });
});
