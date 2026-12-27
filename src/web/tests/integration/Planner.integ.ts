import { Socket } from 'node:net';
import { Readable } from 'node:stream';
import { mock } from 'node:test';
import { expect, test } from '@playwright/test';
import { createChurch, setChurchTimezone } from '@sundae/app-churches/queries';
import type {
  MediaChange,
  OrderItem,
  Dispatch,
  ScheduleChange,
  PositionWarnings,
  DraftRequest,
  PlanEdit,
  PlannerChange,
  PlannerView,
  ServiceType,
} from '@sundae/app-planner/contracts';
import { planTarget, selectablePlans } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import { plannerRights } from '@sundae/app-planner/permissions';
import {
  changeSettings,
  changeMedia,
  searchMedia,
  readMediaObject,
  uploadMedia,
  calendarGeneration,
  previewMailing,
  previewReschedule,
  sendMailing,
  readCommunications,
  changeCommunications,
  deliverNotifications,
  scheduleNotifications,
  calendarText,
  changeCalendar,
  readCalendar,
  readMusicHistory,
  readLive,
  changeLive,
  recallKey,
  readCompletion,
  saveCompletion,
  readOverview,
  readCopyChoices,
  readCopySources,
  automaticSchedule,
  changePreset,
  staffMatrix,
  planBatch,
  copyItems,
  changePlanner,
  changeMinistry,
  readMinistries,
  changeSchedule,
  readCandidates,
  readSubstitutes,
  readPersonalSchedule,
  readOpenings,
  planStatus,
  readPlanner,
  readDraft,
  readPlannerMusic,
  readSongDestinations,
} from '@sundae/app-planner/queries';
import type { CollectionEdit, SongEdit } from '@sundae/app-songs/contracts';
import { changeSongs, lookupSong, readCollectionChoices } from '@sundae/app-songs/queries';
import type { Database } from '@sundae/libs/db';
import { fullPermissionSet } from '@sundae/libs/registry';
import { createFileStorage } from '@sundae/libs/storage';
import { deliverEmail } from '@/libs/EmailTransport';
import { openStore } from './StoreFixture';

const admin = plannerRights(fullPermissionSet([plannerApp]));
const publishedOnly = plannerRights({ 'planner.plans': ['read'] });

const north = { churchId: 'north', userId: 'editor', rights: admin };
const reviewer = {
  ...north,
  rights: plannerRights({
    'planner.plans': ['read'],
    'planner.drafts': ['read'],
  }),
};
const south = { ...north, churchId: 'south' };
const reader = { churchId: 'north', userId: 'musician', rights: publishedOnly };
const upcoming = { tab: 'upcoming', page: 0 } as const;
const past = { tab: 'past', page: 0 } as const;

async function openPlanner() {
  const seed = `
    INSERT INTO "user" (id, name, email) VALUES
      ('editor', 'Sam', 'sam@example.com'), ('musician', 'Max', 'max@example.com');
    INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
    INSERT INTO church (id, name, slug, organization_id, timezone) VALUES
      ('north','North','north','org','America/New_York'), ('south','South','south','org','UTC');
    INSERT INTO organization_member (id,user_id,organization_id,role) VALUES ('a','editor','org','owner');
    INSERT INTO church_app (id,church_id,app_id,enabled) VALUES
      ('enabled','north','planner',true),('songs','north','songs',true);
  `;
  const store = await openStore(seed);
  const { db } = store;
  return {
    ...store,
    read: async (view: PlannerView | 'templates', scope = north) =>
      await readPlanner({ db, ...scope, view }),
    save: async (change: PlannerChange, scope = north) =>
      await changePlanner({ db, ...scope, change }),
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
  series: '',
  season: '',
  speaker: '',
  worshipLeader: '',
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

function largeItems(serviceId: string, count: number) {
  return Array.from({ length: count }, () => ({
    ...baptism(serviceId),
    notes: '雪'.repeat(2000),
  }));
}

const musician = { userId: 'musician', canEdit: false };
const planner = { ...north, songs: musician };
const library = { ...north, canEdit: true };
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

async function publish(db: Database, song: SongEdit, churchId = 'north') {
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

type PlannerStore = Awaited<ReturnType<typeof openPlanner>>;
let workerStore: PlannerStore;

test.beforeAll(async () => {
  workerStore = await openPlanner();
});
test.afterAll(async () => {
  await workerStore.close();
});

async function resetPlanner() {
  await workerStore.reset();
  return workerStore;
}

async function reviewMove(store: PlannerStore, next: PlanEdit) {
  const move = await previewReschedule({ db: store.db, ...north, plan: next });
  if (typeof move === 'string') {
    throw new TypeError(move);
  }
  return move;
}

test('separates creating a plan from editing its details, order, templates and status', async () => {
  const store = await resetPlanner();
  const { db } = store;
  expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
  const grant = {
    'planner.plans': ['read'],
    'planner.drafts': ['read'],
  } as const;
  const creator = {
    ...north,
    rights: plannerRights({ ...grant, 'planner.creation': ['write'] }),
  };
  const details = {
    ...north,
    rights: plannerRights({ ...grant, 'planner.drafts': ['read', 'write'] }),
  };
  const draft = { ...plan, id: crypto.randomUUID(), date: '2034-01-08' };
  const target = { id: draft.id, version: 1 };
  const create = { type: 'plan', plan: draft } as const;
  const edit = {
    type: 'plan',
    plan: { ...draft, ...target, title: 'Revised' },
  } as const;
  expect(await store.save(create, details)).toBe('unavailable');
  expect(await store.save(create, creator)).toBe('ok');
  expect(await store.save(edit, creator)).toBe('unavailable');
  expect(await store.save({ type: 'serviceType', serviceType }, creator)).toBe('unavailable');
  expect(await store.save({ type: 'saveTemplate', ...target, name: 'Private' }, creator)).toBe(
    'unavailable',
  );
  expect(await store.save({ type: 'archive', ...target, archived: true }, details)).toBe(
    'unavailable',
  );
  expect(await store.save({ type: 'cancel', ...target, cancelled: true }, details)).toBe(
    'unavailable',
  );
  const order = { items: [], targetMinutes: 45 };
  expect(await store.save({ type: 'order', ...target, order }, details)).toBe('unavailable');
  expect(await store.read('templates', details)).toBeNull();
  expect(await store.read('templates', creator)).toMatchObject({
    templates: [],
  });
  expect(await store.save(edit, details)).toBe('ok');
  const input = {
    type: 'repeat',
    first: draft.date,
    weeks: 1,
    end: { count: 2 },
    serviceTypeId: draft.serviceTypeId,
    series: '',
    season: '',
  };
  expect(await planBatch({ ...details, db, input })).toBe('unavailable');
  expect(await planBatch({ ...creator, db, input })).toHaveProperty('fingerprint');
});

test.describe('Planner storage', () => {
  let store: PlannerStore;
  test.beforeAll(async () => {
    store = await resetPlanner();
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
  });

  test('defaults new churches to the organization time zone and isolates later edits', async () => {
    const { db } = store;
    await db.$client.query('UPDATE organization SET metadata=$1 WHERE id=$2', [
      JSON.stringify({ timeZone: 'Europe/Stockholm' }),
      'org',
    ]);
    const church = await createChurch({
      db,
      organizationId: 'org',
      creatorId: 'editor',
      name: 'West',
    });
    const target = { db, organizationId: church.organizationId, churchId: church.id };
    const snapshot = async () => await readPlanner({ ...target, rights: admin });
    expect(await snapshot()).toMatchObject({ timezone: 'Europe/Stockholm' });
    await expect(setChurchTimezone({ ...target, timezone: 'Atlantis' })).rejects.toThrow();
    await setChurchTimezone({ ...target, organizationId: 'other', timezone: 'UTC' });
    expect(await snapshot()).toMatchObject({ timezone: 'Europe/Stockholm' });
    await setChurchTimezone({ ...target, timezone: 'Asia/Tokyo' });
    expect(await snapshot()).toMatchObject({ timezone: 'Asia/Tokyo' });
    expect(await store.read(past)).toMatchObject({ timezone: 'America/New_York' });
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
    const cancelled = await store.read({ ...upcoming, plan: id });
    expect(cancelled?.active).toMatchObject({ id, cancelled: true });
    expect(await store.save({ type: 'archive', id, version: 2, archived: true })).toBe('conflict');
    expect(await store.save({ type: 'archive', id, version: 3, archived: true })).toBe('ok');
    const current = await store.read(upcoming);
    expect(current?.plans).toEqual([]);
    const archived = await store.read({ tab: 'archived', page: 0, plan: id });
    expect(archived?.active).toMatchObject({
      id,
      version: 4,
    });
    expect(await store.save({ type: 'archive', id, version: 4, archived: false })).toBe('ok');
    expect(await store.save({ type: 'cancel', id, version: 5, cancelled: false })).toBe('ok');
    const restored = await store.read({ ...upcoming, plan: id });
    expect(restored?.active).toMatchObject({
      id,
      cancelled: false,
      archived: false,
      version: 6,
    });
    const original = await store.read({ ...past, plan: plan.id });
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

  test('keeps all 48 schedule entries when a 49th is rejected', async () => {
    const id = crypto.randomUUID();
    const times = Array.from({ length: 48 }, (_, index) => ({
      id: crypto.randomUUID(),
      kind: index === 47 ? 'service' : 'rehearsal',
      dayOffset: index - 47,
      time: '09:00',
      label: '',
    })) satisfies PlanEdit['times'];
    expect(await store.save({ type: 'plan', plan: { ...plan, id, times } })).toBe('ok');
    const arrival = {
      id: crypto.randomUUID(),
      kind: 'arrival',
      dayOffset: 0,
      time: '08:00',
      label: '',
    } as const;
    const edit = { ...plan, id, version: 1, times: [...times, arrival] };
    expect(await store.save({ type: 'plan', plan: edit })).toBe('invalid');
    const saved = await store.read({ ...past, plan: id });
    expect(saved?.active).toMatchObject({ version: 1, times });
    expect(Object.keys(saved?.active?.starts ?? {})).toHaveLength(48);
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
    expect(await readPlannerMusic({ ...read, rights: publishedOnly })).toBeNull();
    expect(await readPlannerMusic({ ...read, songs: undefined })).toBeNull();
    expect(await readPlannerMusic({ ...read, ...south })).toBeNull();
    const rehearsal = await readPlannerMusic(read);
    expect(rehearsal?.charts).toMatchObject([
      { title: song.title, revisionId: first.revisionId, chart: song.chart },
    ]);
    const view = { ...past, plan: id };
    const before = await store.read(view);
    expect(before?.active?.order).toEqual({ ...order, chartDetailsHidden: true });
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
    expect(after?.active?.order).toEqual({ ...updated, chartDetailsHidden: true });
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
    const invalid = { ...baptism(''), serviceIds: null, placement: 'response' };
    await db.$client.query('UPDATE planner_plan SET service_order=$1 WHERE id=$2', [
      JSON.stringify({ items: [invalid], targetMinutes: null }),
      id,
    ]);
    expect(await store.save(current, planner)).toBe('invalid_order');
    await db.$client.query('UPDATE planner_plan SET service_order=DEFAULT WHERE id=$1', [id]);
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
    const earlier = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: -1,
      time: '18:00',
      label: '',
    };
    const times = [...plan.times, earlier];
    expect(
      await store.save({ type: 'plan', plan: { ...plan, id, date: '2098-01-05', times } }),
    ).toBe('ok');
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

test.describe('Plans index', () => {
  let store: PlannerStore;
  const series = 'Living water %_\\';
  const view = { ...upcoming, serviceTypeId: serviceType.id, search: ' WATER %_\\ ' };
  const firstPage = Array.from({ length: 20 }, (_, index) => ({
    ...plan,
    id: crypto.randomUUID(),
    title: series,
    date: `2030-12-${String(index + 1).padStart(2, '0')}`,
    times: plan.times.slice(0, 1),
  }));
  const newYear: PlanEdit = {
    ...plan,
    title: 'Midnight worship',
    date: '2031-01-01',
    timezone: 'Pacific/Kiritimati',
    series,
    times: [
      { id: crypto.randomUUID(), kind: 'service', time: '00:15', dayOffset: 0, label: '' },
      { id: crypto.randomUUID(), kind: 'arrival', time: '23:45', dayOffset: -1, label: 'Band' },
      { id: crypto.randomUUID(), kind: 'rehearsal', time: '19:30', dayOffset: -1, label: '' },
      { id: crypto.randomUUID(), kind: 'rehearsal', time: '12:00', dayOffset: 2, label: '' },
    ],
  };
  const otherType = { ...serviceType, name: 'Midweek', id: crypto.randomUUID() };
  const later = [crypto.randomUUID(), crypto.randomUUID()].toSorted();
  const archived = { ...newYear, id: crypto.randomUUID(), date: '2030-12-29' };

  test.beforeAll(async () => {
    store = await resetPlanner();
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'serviceType', serviceType: otherType })).toBe('ok');
    const records = [
      ...firstPage,
      newYear,
      archived,
      { ...newYear, id: crypto.randomUUID(), serviceTypeId: otherType.id },
      ...later.map((id) => ({
        ...plan,
        id,
        date: newYear.date,
        title: 'Living water xx\\',
        times: plan.times.slice(0, 1),
      })),
    ];
    await Promise.all(
      records.map(async (record) => {
        expect(await store.save({ type: 'plan', plan: record })).toBe('ok');
      }),
    );
    const archive = { type: 'archive', id: archived.id, version: 1, archived: true } as const;
    expect(await store.save(archive)).toBe('ok');
    expect(await store.save({ type: 'serviceType', serviceType }, south)).toBe('ok');
    expect(await store.save({ type: 'plan', plan: { ...newYear, venue: 'South' } }, south)).toBe(
      'ok',
    );
  });

  test('ranks literal title and series matches before expanding local schedule dates', async () => {
    const day = '2030-12-31';
    const index = await store.read({ ...view, day, focusPlanId: newYear.id });
    expect(index?.active).toBeUndefined();
    expect(index?.adjacent).toBeUndefined();
    expect(index?.plans.map((row) => row.id)).toEqual(firstPage.map((row) => row.id));
    expect(index?.hasNext).toBeTruthy();
    const entry = {
      date: day,
      planId: newYear.id,
      page: 1,
      serviceName: serviceType.name,
      venue: newYear.venue,
      timezone: newYear.timezone,
    };
    expect(index?.calendar).toMatchObject({
      month: '2030-12',
      day,
      markers: [...firstPage.map((row) => row.date), day],
      agenda: [
        { ...entry, kind: 'rehearsal', time: '19:30' },
        { ...entry, kind: 'arrival', time: '23:45', label: 'Band' },
      ],
    });
    const second = await store.read({ ...view, day: newYear.date, page: 1 });
    expect(second?.hasNext).toBeFalsy();
    expect(second?.plans).toMatchObject([{ id: newYear.id, series, publication: 'draft' }]);
    expect(second?.calendar).toMatchObject({
      markers: [newYear.date, '2031-01-03'],
      agenda: [{ id: newYear.times[0]?.id, kind: 'service', time: '00:15', page: 1 }],
    });
    const empty = await store.read({ ...view, day: '2031-01-02', page: 1 });
    expect(empty?.calendar?.agenda).toEqual([]);
    expect(empty?.plans).toEqual(second?.plans);
    const narrowed = await store.read({ ...view, month: '2031-01', day, search: 'midNIGHT' });
    expect(narrowed?.calendar?.markers).toEqual([newYear.date, '2031-01-03']);
    expect(narrowed?.calendar?.agenda.map((row) => row.page)).toEqual([0, 0]);
    expect(narrowed?.plans).toEqual(second?.plans);
  });

  test('promotes the next active match across pages without losing a cancelled plan', async () => {
    const ids = firstPage.map((row) => row.id);
    const update = "UPDATE planner_plan SET cancelled=$1 WHERE church_id='north' AND id=ANY($2)";
    await store.db.$client.query(update, [true, ids]);
    try {
      const first = await store.read(view);
      const second = await store.read({ ...view, page: 1 });
      expect(first?.plans[0]).toMatchObject({
        id: newYear.id,
        nextService: { venue: newYear.venue },
      });
      expect(first?.plans.slice(1).map((row) => row.id)).toEqual(ids.slice(0, -1));
      expect(second?.plans).toMatchObject([{ id: ids.at(-1), cancelled: true }]);
      expect(second?.plans[0]).not.toHaveProperty('nextService');
      expect(second?.hasNext).toBeFalsy();
    } finally {
      await store.db.$client.query(update, [false, ids]);
    }
  });

  test('reads a plan and its chronological neighbors without querying the filtered index', async () => {
    const client = await store.db.$client.connect();
    const reads = mock.method(client, 'query');
    client.release();
    const selected = await store.read({ ...view, day: newYear.date, plan: newYear.id });
    reads.mock.restore();
    // The transaction reads the church, types, publication, draft, positions and neighbors.
    expect(reads.mock.callCount()).toBe(8);
    expect(selected).toMatchObject({ active: { id: newYear.id }, plans: [], hasNext: false });
    expect(selected).not.toHaveProperty('calendar');
    expect(selected?.adjacent).toMatchObject({
      previous: { id: firstPage.at(-1)?.id },
      next: { id: later[0] },
    });
    const linked = await store.read({ ...view, plan: later[0], page: 5 });
    expect(linked?.plans).toEqual([]);
    expect(linked?.adjacent).toMatchObject({
      previous: { id: newYear.id },
      next: { id: later[1] },
    });
    const archivedView = { ...view, tab: 'archived' } as const;
    expect(await store.read(archivedView)).toMatchObject({ plans: [{ id: archived.id }] });
    const archive = await store.read({ ...archivedView, plan: archived.id });
    expect(archive?.active).toMatchObject({ id: archived.id, archived: true });
    expect(archive?.plans).toEqual([]);
    expect(archive?.adjacent?.previous).toBeUndefined();
    expect(archive?.adjacent?.next).toBeUndefined();
    expect(await store.read({ ...view, plan: crypto.randomUUID() })).toBeNull();
    expect(await store.read({ ...view, plan: newYear.id, published: true })).toBeNull();
  });

  test('defaults to the church date and keeps an unpublished calendar empty for readers', async () => {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: serviceType.timezone }).format();
    const index = await store.read(upcoming, reader);
    expect(index).toMatchObject({
      types: [],
      plans: [],
      calendar: { day: today, month: today.slice(0, 7), markers: [], agenda: [] },
    });
    const setup = await readPlanner({ db: store.db, ...reader });
    expect(setup?.types).toEqual([]);
    const result = await store.read({ ...view, search: 'missing', day: newYear.date });
    expect(result).toMatchObject({ plans: [], calendar: { markers: [], agenda: [] } });
  });

  test('keeps large notes out of a full page of publication comparisons', async () => {
    const { db } = store;
    const ids = firstPage.map((row) => row.id);
    // Twenty plans, each with 200 items and 18,000 characters of private notes.
    await db.$client.query(
      `
      UPDATE planner_plan SET service_order = (
        SELECT jsonb_build_object('targetMinutes', null, 'items', jsonb_agg(jsonb_build_object(
          'id', n, 'section', 'during', 'kind', 'general', 'leader', 'Jo',
          'notes', repeat('a', 6000), 'technical', repeat('b', 6000), 'music', repeat('c', 6000),
          'serviceIds', jsonb_build_array('early', 'late')
        ))) FROM generate_series(1, 200) n
      ) WHERE church_id='north' AND id = ANY($1)
    `,
      [ids],
    );
    await db.$client.query(
      `
      INSERT INTO planner_publication
        (church_id, id, service_type_id, date, timezone, title, theme, series, scripture, venue, notes,
          times, service_order, service_name, author_id, author, published_at, changes)
      SELECT church_id, id, service_type_id, date, timezone, title, theme, series, scripture, venue, notes,
        times, service_order, 'Sunday', 'editor', 'Sam', now(), '[]'
      FROM planner_plan WHERE church_id='north' AND id = ANY($1)
    `,
      [ids],
    );
    await db.$client.query(
      `
      UPDATE planner_plan SET service_order = CASE id
        WHEN $1 THEN jsonb_set(service_order, '{items,199,notes}', '"Updated"')
        WHEN $2 THEN jsonb_set(service_order, '{items,0,serviceIds}', '["late","early"]')
        WHEN $3 THEN jsonb_set(service_order, '{items,0,serviceIds}', 'null')
      END WHERE church_id='north' AND id IN ($1, $2, $3)
    `,
      ids.slice(0, 3),
    );
    const client = await db.$client.connect();
    const reads = mock.method(client, 'query');
    client.release();
    try {
      const index = await store.read(view);
      const statuses = index?.plans.map((row) => row.publication);
      expect(statuses).toHaveLength(20);
      expect(statuses?.slice(0, 3)).toEqual([
        'unpublished_changes',
        'published',
        'unpublished_changes',
      ]);
      expect(statuses?.filter((status) => status === 'published')).toHaveLength(18);
      const queries: unknown[] = reads.mock.calls.map((call) => call.result);
      const responses = await Promise.all(queries.filter((result) => result instanceof Promise));
      expect(Buffer.byteLength(JSON.stringify(responses))).toBeLessThan(64 * 1024);
    } finally {
      reads.mock.restore();
      await db.$client.query(
        "DELETE FROM planner_publication WHERE church_id='north' AND id=ANY($1)",
        [ids],
      );
      await db.$client.query(
        "UPDATE planner_plan SET service_order=DEFAULT WHERE church_id='north' AND id=ANY($1)",
        [ids],
      );
    }
  });
});

test.describe('Planner publication', () => {
  let store: PlannerStore;
  test.describe.configure({ mode: 'parallel' });
  const publisher = { id: 'editor', name: 'Sam' };
  const withLibrary = { ...north, publisher, songs: library };
  const view = { ...past, plan: plan.id };
  const approve = { type: 'publish', id: plan.id, version: 1, serviceTypeVersion: 1 } as const;

  test.beforeEach(async () => {
    store = await resetPlanner();
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
  });

  test('cleans up failed uploads and hides retired versions while object removal is retried', async () => {
    const { db } = store;
    const storage = createFileStorage({ directory: test.info().outputPath('private') });
    const actor = { ...north, db, storage };
    const upload = async (input: { filename: string; size: number; assetId?: string }) =>
      await uploadMedia({
        ...actor,
        input,
        body: Readable.from([Buffer.from('%PD'), Buffer.from('F-1.6')]),
      });
    const pdf = { filename: 'Report.pdf', size: 8 };
    expect(await upload({ ...pdf, filename: 'Report.png' })).toBe('media_format');
    expect(await upload({ ...pdf, size: 9 })).toBe('media_size');
    expect(await upload({ ...pdf, assetId: crypto.randomUUID() })).toBe('conflict');
    const input = { query: '', page: 0 };
    expect(await searchMedia({ ...actor, input })).toMatchObject({ results: [] });
    expect(await upload(pdf)).toBe('ok');
    const result = await searchMedia({ ...actor, input });
    const version = result?.results[0];
    if (!version) {
      throw new Error('Missing PDF');
    }
    const { assetId, id } = version;
    await db.$client.query(
      "INSERT INTO church_app (id,church_id,app_id,enabled) VALUES ('other','south','planner',true)",
    );
    const other = { ...actor, churchId: south.churchId };
    expect(await searchMedia({ ...other, input })).toMatchObject({ results: [] });
    expect(await readMediaObject({ ...other, organizationId: 'org', id })).toBeNull();
    expect(await changeMedia({ ...other, change: { type: 'delete', fileId: id } })).toBe(
      'conflict',
    );
    const rename = { type: 'rename', assetId, title: 'Rehearsal' };
    expect(await changeMedia({ ...actor, change: rename })).toBe('ok');
    expect(await searchMedia({ ...actor, input: { ...input, query: 'REHEARSAL' } })).toMatchObject({
      results: [{ filename: pdf.filename, contentType: 'application/pdf' }],
    });
    const change = { type: 'delete', fileId: id };
    const unavailable = {
      ...storage,
      remove: () => {
        throw new Error('Disconnected');
      },
    };
    await expect(changeMedia({ ...actor, change, storage: unavailable })).rejects.toThrow(
      'Disconnected',
    );
    expect(await readMediaObject({ ...actor, organizationId: 'org', id })).toBeNull();
    expect(await searchMedia({ ...actor, input })).toMatchObject({ results: [{ deleting: true }] });
    expect(await changeMedia({ ...actor, change })).toBe('ok');
    expect(await changeMedia({ ...actor, change: rename })).toBe('conflict');
    expect(await searchMedia({ ...actor, input })).toMatchObject({ results: [] });
  });

  test('retains the file on a repeated item when the original is removed and releases it on detach', async () => {
    const { db } = store;
    const storage = createFileStorage({ directory: test.info().outputPath('private') });
    const actor = { ...north, db, storage };
    const input = { filename: 'Cue.txt', size: 3 };
    expect(await uploadMedia({ ...actor, input, body: Readable.from([Buffer.from('Cue')]) })).toBe(
      'ok',
    );
    const found = await searchMedia({ ...actor, input: { query: 'Cue', page: 0 } });
    const fileId = found?.results[0]?.id;
    if (!fileId) {
      throw new Error('Missing cue');
    }
    const edit = async (change: MediaChange) => await changeMedia({ ...actor, change });
    const original = baptism(plan.times[0]?.id ?? '');
    const copy = { ...original, id: crypto.randomUUID() };
    const save = async (
      version: number,
      items: OrderItem[],
      repeat?: { source: string; copy: string },
    ) =>
      await store.save({
        type: 'order',
        id: plan.id,
        version,
        order: { items, targetMinutes: null },
        repeat,
      });
    expect(await save(1, [original])).toBe('ok');
    const target = { type: 'plan' as const, id: plan.id, itemId: original.id, version: 2 };
    expect(await edit({ type: 'attach', target, fileId })).toBe('ok');
    expect(await edit({ type: 'attach', target: { ...target, version: 3 }, fileId })).toBe(
      'media_duplicate',
    );
    expect(await save(3, [original, copy], { source: original.id, copy: copy.id })).toBe('ok');
    expect(await save(4, [copy])).toBe('ok');
    const remaining = await store.read(view);
    expect(remaining?.attachments).toMatchObject([{ id: fileId, itemId: copy.id }]);
    expect(await edit({ type: 'delete', fileId })).toBe('media_used');
    expect(
      await edit({ type: 'detach', fileId, target: { ...target, version: 5, itemId: copy.id } }),
    ).toBe('ok');
    expect(await edit({ type: 'delete', fileId })).toBe('ok');
  });

  test('pins recurring, plan and position files through publication, replacement and withdrawal', async () => {
    const { db } = store;
    const storage = createFileStorage({ directory: test.info().outputPath('objects') });
    const actor = { ...north, db, storage };
    const search = async (query: string) =>
      await searchMedia({ ...actor, input: { query, page: 0 } });
    const upload = async (filename: string, assetId?: string) => {
      const bytes = Buffer.from('Sunday production notes');
      expect(
        await uploadMedia({
          ...actor,
          input: { filename, size: bytes.length, assetId },
          body: Readable.from([bytes]),
        }),
      ).toBe('ok');
      const found = await search(filename);
      const [version] = found?.results ?? [];
      if (!version) {
        throw new Error('Missing media version');
      }
      return version;
    };
    const first = await upload('Stage cues.txt');
    const second = await upload('Revised.txt', first.assetId);
    const slides = await upload('Slides.pptx');
    const restricted = await upload('Projection.txt');
    expect(second.revision).toBe(2);
    expect(await search('STAGE')).toMatchObject({ results: [{ id: second.id }, { id: first.id }] });
    const edit = async (change: MediaChange) => await changeMedia({ ...actor, change });
    const read = async (id: string, organizationId = 'org') =>
      await readMediaObject({ ...reader, db, organizationId, id });
    await db.$client.query(`
      INSERT INTO organization_member (id,user_id,organization_id,role) VALUES ('b','musician','org','member');
      INSERT INTO church_member (id,church_id,user_id) VALUES ('direct','north','musician');
      INSERT INTO church_role (id,church_id,name,permission) VALUES ('read','north','member','{"planner.plans":["read"]}');
    `);
    expect(
      await searchMedia({ ...actor, userId: 'musician', input: { query: '', page: 0 } }),
    ).toBeNull();
    expect(
      await changeMedia({
        ...actor,
        userId: 'musician',
        change: { type: 'delete', fileId: first.id },
      }),
    ).toBe('unavailable');
    const positionId = crypto.randomUUID();
    await db.$client.query(
      `INSERT INTO planner_position (church_id,plan_id,id,name,user_id,membership,status)
      VALUES ('north',$1,$2,'Projection','musician','["b","direct"]','assigned')`,
      [plan.id, positionId],
    );
    const item = baptism(plan.times[0]?.id ?? '');
    const order = { items: [item], targetMinutes: null };
    expect(await store.save({ type: 'order', id: plan.id, version: 1, order })).toBe('ok');
    const recurring = { type: 'service', id: serviceType.id, version: 1 } as const;
    const target = { type: 'plan', id: plan.id, version: 2 } as const;
    expect(await edit({ type: 'attach', target: recurring, fileId: first.id })).toBe('ok');
    expect(await edit({ type: 'attach', target, fileId: slides.id })).toBe('ok');
    expect(await edit({ type: 'attach', target, fileId: second.id })).toBe('conflict');
    const itemTarget = { ...target, version: 3, itemId: item.id };
    expect(
      await edit({
        type: 'attach',
        target: itemTarget,
        fileId: restricted.id,
        positionId: crypto.randomUUID(),
      }),
    ).toBe('invalid');
    expect(
      await edit({ type: 'attach', target: itemTarget, fileId: restricted.id, positionId }),
    ).toBe('ok');
    expect(await read(first.id)).toBeNull();
    expect(JSON.stringify(await store.read(view, reviewer))).not.toContain(first.filename);
    const approveFiles = async (version: number, serviceTypeVersion: number) =>
      await changePlanner({
        db,
        ...north,
        publisher,
        change: { ...approve, version, serviceTypeVersion },
      });
    const review = { ...actor, target: { source: 'draft' as const, id: plan.id, version: 4 } };
    expect(await planStatus({ ...review, serviceTypeVersion: 1 })).toMatchObject({ changed: true });
    expect(await planStatus({ ...review, serviceTypeVersion: 2 })).toMatchObject({
      changed: false,
    });
    expect(await approveFiles(4, 1)).toBe('conflict');
    expect(await approveFiles(4, 2)).toBe('ok');
    expect(await read(first.id)).toMatchObject({ id: first.id });
    expect(await read(first.id, 'other')).toBeNull();
    expect(await read(restricted.id)).toBeNull();
    const published = async () => await store.read({ ...view, published: true }, reader);
    expect(JSON.stringify(await published())).not.toContain(restricted.id);
    await db.$client.query("UPDATE planner_position SET status='pending'");
    expect(await read(restricted.id)).toMatchObject({ id: restricted.id });
    const invitation = await published();
    expect(invitation?.attachments?.map((row) => row.id)).toEqual([
      first.id,
      slides.id,
      restricted.id,
    ]);
    expect(JSON.stringify(await published())).not.toContain(positionId);
    await db.$client.query("UPDATE planner_position SET status='declined'");
    expect(await read(restricted.id)).toBeNull();
    await db.$client.query("UPDATE planner_position SET status='accepted', membership='former'");
    expect(await read(restricted.id)).toBeNull();
    expect(
      await edit({
        type: 'attach',
        target: { ...recurring, version: 2 },
        fileId: second.id,
        replace: first.id,
      }),
    ).toBe('ok');
    expect(await store.read(view)).toMatchObject({ pendingChanges: [{ kind: 'media_changed' }] });
    expect(await store.read(past)).toMatchObject({
      plans: [{ publication: 'unpublished_changes' }],
    });
    expect(await read(second.id)).toBeNull();
    expect(await edit({ type: 'delete', fileId: first.id })).toBe('media_used');
    expect(await approveFiles(5, 3)).toBe('ok');
    expect(await read(first.id)).toBeNull();
    expect(await read(second.id)).toMatchObject({ filename: second.filename });
    expect(await edit({ type: 'delete', fileId: first.id })).toBe('ok');
    expect(await storage.get(first.url.slice('/api/storage/'.length))).toBeUndefined();
    async function verifyCopies() {
      expect(
        await store.save({ type: 'saveTemplate', name: 'Production', version: 6, id: plan.id }),
      ).toBe('ok');
      const setup = await store.read('templates');
      const template = setup?.templates?.[0];
      const newId = crypto.randomUUID();
      expect(
        await store.save({
          type: 'useTemplate',
          id: template?.id ?? '',
          newId,
          date: '2034-01-08',
        }),
      ).toBe('ok');
      const copy = await store.read({ ...upcoming, plan: newId });
      const linked = copy?.attachments?.find((pin) => pin.id === restricted.id);
      if (!linked || !copy?.active) {
        throw new Error('Missing copied item file');
      }
      expect(linked.itemId).toBe(copy.active.order.items[0]?.id);
      expect(linked.itemId).not.toBe(item.id);
      expect(linked.positionId).toBe(copy?.mediaChoices?.[0]?.id);
      expect(linked.positionId).not.toBe(positionId);
      expect(
        await copyItems({
          ...actor,
          input: {
            source: { id: plan.id, version: 6 },
            destination: { id: newId, version: 1 },
            items: [item.id],
          },
        }),
      ).toBe('ok');
      const compared = await store.read({ ...upcoming, plan: newId });
      expect(compared?.attachments?.filter((pin) => pin.itemId).map((pin) => pin.itemId)).toEqual(
        compared?.active?.order.items.map((row) => row.id),
      );
    }
    await verifyCopies();
    expect(
      await changePlanner({
        ...actor,
        publisher,
        change: { type: 'cancel', id: plan.id, version: 6, cancelled: true },
      }),
    ).toBe('ok');
    expect(await read(second.id)).toBeNull();
    expect(await published()).toMatchObject({ attachments: [] });
    await db.$client.query('DELETE FROM planner_plan');
    expect(await edit({ type: 'delete', fileId: restricted.id })).toBe('media_used');
    await db.$client.query("UPDATE church_app SET enabled=false WHERE app_id='planner'");
    expect(await readMediaObject({ ...actor, organizationId: 'org', id: second.id })).toBeNull();
    expect(await search('')).toBeNull();
  });

  test('keeps Live on the approved start through draft edits, republication and a time change', async () => {
    const { db } = store;
    const { id } = plan;
    const scope = { ...north, db, publisher, planId: id, audience: 'backstage' as const };
    const [later, earlier, arrival] = plan.times;
    if (!later || !earlier || !arrival) {
      throw new Error('Missing fixture times');
    }
    const first = { ...baptism(earlier.id), title: 'Welcome' };
    const second = { ...baptism(later.id), title: 'Later only' };
    const edit = async (version: number, title: string) =>
      await store.save({
        type: 'order',
        id,
        version,
        order: { targetMinutes: null, items: [{ ...first, title }, second] },
      });
    const publishVersion = async (version: number) =>
      await changePlanner({ ...scope, change: { ...approve, version } });
    const request = {
      device: crypto.randomUUID(),
      serviceId: earlier.id,
      start: Date.parse('2025-03-02T14:00:00Z'),
    };
    const read = async () => await readLive({ ...scope, input: request });
    const start = { ...request, token: '3', command: { type: 'start' } };
    expect(await edit(1, 'Welcome')).toBe('ok');
    expect(await read()).toBeNull();
    expect(await changeLive({ ...scope, input: start })).toBe('unavailable');
    expect(await publishVersion(2)).toBe('ok');
    expect(await edit(3, 'Revised')).toBe('ok');
    expect(await read()).toMatchObject({
      board: { status: 'waiting', current: 'Welcome', next: undefined },
    });
    expect(await readLive({ ...scope, ...south, input: request })).toBeNull();
    expect(await readLive({ ...scope, input: { ...request, serviceId: arrival.id } })).toBeNull();
    expect(await changeLive({ ...scope, input: { ...start, start: start.start + 1 } })).toBe(
      'unavailable',
    );
    expect(await changeLive({ ...scope, input: { ...start, elapsed: 0 } })).toBe('unavailable');
    expect(await changeLive({ ...scope, input: start })).toBe('ok');
    const running = await read();
    const stale = { ...request, known: running?.stamp };
    const sync = await readLive({ ...scope, input: stale });
    expect(sync?.now).toBeGreaterThanOrEqual(running?.now ?? 0);
    expect(sync).not.toHaveProperty('board');
    expect(await publishVersion(4)).toBe('ok');
    expect(await read()).toMatchObject({
      board: { status: 'running', current: 'Welcome', backstage: { republished: true } },
    });
    const late = { ...request, serviceId: later.id, start: Date.parse('2025-03-02T16:00:00Z') };
    expect(await readLive({ ...scope, input: late })).toMatchObject({
      board: { status: 'waiting', current: 'Later only' },
    });
    const times = plan.times.map((slot) =>
      slot.id === earlier.id ? { ...slot, time: '08:00' } : slot,
    );
    expect(await store.save({ type: 'plan', plan: { ...plan, version: 5, times } })).toBe('ok');
    expect(await read()).toMatchObject({ board: { status: 'running' } });
    expect(await publishVersion(6)).toBe('ok');
    expect(await read()).toMatchObject({
      board: { status: 'ended', backstage: { items: [{ title: 'Welcome' }] } },
    });
    expect(await readLive({ ...scope, audience: 'confidence', input: request })).toBeNull();
    const moved = { ...request, start: request.start - 3_600_000 };
    expect(await readLive({ ...scope, input: moved })).toMatchObject({
      board: { status: 'waiting', current: 'Revised' },
    });
    const current = await store.read(view);
    expect(current?.liveTimes).toHaveLength(3);
    const approved = await store.read(view, reader);
    expect(approved?.liveTimes).toHaveLength(2);
    expect(await changeLive({ ...scope, input: { ...start, ...moved, token: '7' } })).toBe('ok');
    expect(await store.save({ type: 'cancel', id, version: 7, cancelled: true }, scope)).toBe('ok');
    expect(await readLive({ ...scope, input: moved })).toBeNull();
    expect(await store.save({ type: 'cancel', id, version: 8, cancelled: false }, scope)).toBe(
      'ok',
    );
    expect(await readLive({ ...scope, input: moved })).toMatchObject({
      board: { status: 'ended' },
    });
  });

  const expectChurchDate = async (edge: {
    timezone: string;
    now: string;
    time: string;
    upcoming: number;
  }) => {
    const { db } = store;
    const { timezone } = edge;
    const scope = { ...withLibrary, db, now: new Date(edge.now) };
    const church = { db, organizationId: 'org', churchId: north.churchId };
    await setChurchTimezone({ ...church, timezone });
    const times = ['00:15', '23:30'].map((time) => ({
      id: crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: 0,
      label: '',
      time,
    }));
    const edit = { ...plan, version: 1, timezone, times };
    expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
    const song = newSong();
    const item = appearance(await publish(db, song));
    const order = { targetMinutes: null, items: [item] };
    const change = { type: 'order', id: plan.id, version: 2, order } as const;
    expect(await store.save(change, planner)).toBe('ok');
    expect(await changePlanner({ ...scope, change: { ...approve, version: 3 } })).toBe('ok');
    const serviceId = times.find((slot) => slot.time === edge.time)?.id;
    const target = { id: plan.id, version: 4, source: 'published' } as const;
    const input = await readCompletion({ ...scope, target, serviceId });
    expect(await saveCompletion({ ...scope, target, input })).toBe('ok');

    const overview = await readOverview({ ...scope, ...reader, view: {} });
    expect(overview?.period).toMatchObject({ from: plan.date, to: '2025-03-29' });
    expect(overview?.columns).toMatchObject([
      {
        date: plan.date,
        timezone,
        services: times.map(({ id, time }) => ({ serviceId: id, time })),
      },
    ]);
    const history = await readMusicHistory({
      ...scope,
      query: { songId: song.songId, pastPage: 0, upcomingPage: 0 },
    });
    expect(history?.through).toBe(plan.date);
    const report = history?.songs[0];
    if (!report?.past || !report.coming) {
      throw new Error('Missing appearances');
    }
    const appearances = [...report.past.rows.toReversed(), ...report.coming.rows];
    expect(appearances.find((row) => row.evidence === 'performed')?.serviceId).toBe(serviceId);
    const planned = appearances.filter((row) => row.evidence !== 'performed');
    expect(planned.map((row) => row.serviceId)).toStrictEqual(times.map((slot) => slot.id));
    expect(report).toMatchObject({
      lastPerformed: plan.date,
      performed: 1,
      scheduled: 2 - edge.upcoming,
      upcoming: edge.upcoming,
      rotation: 'introduced',
    });

    await setChurchTimezone({ ...church, timezone: 'UTC' });
    const range = { from: plan.date, to: plan.date };
    const filtered = await readOverview({ ...scope, view: range });
    expect(filtered?.columns).toMatchObject([
      { date: plan.date, timezone, services: [{ time: '00:15' }, { time: '23:30' }] },
    ]);
    const updated = await readMusicHistory(scope);
    expect(updated?.through).toBe(edge.now.slice(0, 10));
    expect(updated?.songs[0]?.lastPerformed).toBe(plan.date);
    expect(updated?.songs[0]?.rotation).not.toBe('inactive');
  };

  for (const edge of [
    { timezone: 'America/New_York', now: '2025-03-03T04:45:00Z', time: '23:30', upcoming: 0 },
    { timezone: 'Asia/Tokyo', now: '2025-03-01T15:45:00Z', time: '00:15', upcoming: 1 },
  ]) {
    test(`anchors overview and music history to the church date in ${edge.timezone}`, async () => {
      await expectChurchDate(edge);
    });
  }

  test('filters music history before paging songs and summarizes each arrangement across all dates', async () => {
    const { db } = store;
    const scope = { ...planner, db, now: new Date('2026-03-30T03:59:00Z') };
    const song = { ...newSong(), title: 'Zion 100%' };
    const original = appearance(await publish(db, song));
    const sibling = { ...song, version: 1, id: crypto.randomUUID(), arrangement: 'Other' };
    const other = appearance(await publish(db, sibling));
    const recent = appearance(await publish(db, { ...newSong(), title: 'Zion new' }));
    const retired = appearance(await publish(db, { ...newSong(), title: 'Zion old' }));
    const titles = Array.from({ length: 20 }, (_, i) => `Hymn ${String(i).padStart(2, '0')}`);
    const hymns = await Promise.all(
      titles
        .toReversed()
        .map(async (title) => appearance(await publish(db, { ...newSong(), title }))),
    );
    const add = async (date: string, items: OrderItem[]) => {
      const id = crypto.randomUUID();
      await db.$client.query(
        `INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          SELECT church_id, $1, service_type_id, $2, timezone, title, theme, scripture, venue, notes, times
          FROM planner_plan WHERE id = $3`,
        [id, date, plan.id],
      );
      await db.$client.query(
        `INSERT INTO planner_publication (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order, service_name, author_id, author, published_at, changes)
          SELECT church_id, id, service_type_id, date, 'Asia/Tokyo', title, theme, scripture, venue, notes,
            '[{"kind":"service","id":"early","time":"09:00"}]', $2, 'Sunday', 'editor', 'Editor', now(), '[]'
          FROM planner_plan WHERE id = $1`,
        [id, { items }],
      );
      if (date <= '2026-03-30') {
        const performances = items.map((item) => ({ ...item, skipped: false }));
        await db.$client.query(
          `INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
            VALUES ('north', $1, 'early', 'token', $2, 'editor', now())`,
          [id, JSON.stringify(performances)],
        );
      }
      return id;
    };
    const old = await add('2025-12-29', [original, retired]);
    await db.$client.query('UPDATE planner_publication SET archived=true WHERE id=$1', [old]);
    await add('2025-12-30', [other, recent, ...hymns]);
    await add('2026-03-30', [original]);
    await add('2026-04-05', [other, appearance(other.revisionId ?? '')]);
    const defaults = { page: 0, filter: 'all', search: '' };
    const browse = async (fields: Partial<typeof defaults>) =>
      await readMusicHistory({ ...scope, query: { ...defaults, ...fields } });
    async function expectExpandedHistory(page: Awaited<ReturnType<typeof browse>>) {
      const details = page?.songs.map(({ songId }) => ({ songId, pastPage: 0, upcomingPage: 0 }));
      const reads = mock.method(db.$client, 'query');
      const expanded = await readMusicHistory({ ...scope, query: { details } });
      reads.mock.restore();
      expect(reads.mock.calls).toHaveLength(2);
      expect(expanded?.songs).toHaveLength(20);
      for (const entry of expanded?.songs ?? []) {
        expect(entry.past?.rows).toHaveLength(2);
        expect(entry.coming?.rows).toHaveLength(0);
      }
    }
    const first = await browse({});
    expect(first?.songs.map((row) => row.title)).toEqual(titles);
    expect(first?.hasNext).toBe(true);
    await expectExpandedHistory(first);
    const second = await browse({ page: 1 });
    expect(second?.hasNext).toBe(false);
    expect(second?.songs.map((row) => row.title)).toEqual(['Zion 100%', 'Zion new', 'Zion old']);
    expect(second?.songs[0]).toMatchObject({
      lastPerformed: '2026-03-30',
      scheduled: 1,
      performed: 1,
      upcoming: 2,
      rotation: undefined,
      arrangements: [{ id: song.id }, { id: sibling.id }],
    });
    const introduced = await browse({ search: ' ZION ', filter: 'introduced' });
    expect(introduced?.songs).toMatchObject([
      { title: 'Zion new', scheduled: 1, performed: 1, rotation: 'introduced' },
    ]);
    const inactive = await browse({ filter: 'inactive' });
    expect(inactive?.songs).toMatchObject([
      {
        title: 'Zion old',
        lastPerformed: '2025-12-29',
        lastScheduled: '2025-12-29',
        performed: 0,
        rotation: 'inactive',
      },
    ]);
    const upcomingSongs = await browse({ filter: 'upcoming', search: '%' });
    expect(upcomingSongs?.songs).toMatchObject([{ title: song.title, upcoming: 2 }]);
    const query = { songId: song.songId, arrangementId: sibling.id, pastPage: 0, upcomingPage: 0 };
    const detail = await readMusicHistory({ ...scope, query });
    expect(detail?.songs[0]).toMatchObject({
      lastPerformed: '2025-12-30',
      rotation: 'introduced',
      upcoming: 2,
      past: { rows: [{ evidence: 'performed' }, { evidence: 'scheduled' }] },
      coming: { rows: [{ arrangementId: sibling.id }, { arrangementId: sibling.id }] },
    });
    const early = await readMusicHistory({ ...scope, query: { ...query, arrangementId: song.id } });
    expect(early?.songs[0]).toMatchObject({
      lastPerformed: '2026-03-30',
      performed: 0,
      rotation: undefined,
    });
    expect(await readMusicHistory({ ...scope, query, rights: publishedOnly })).toBeNull();
    const otherChurch = await readMusicHistory({ ...scope, query, ...south });
    expect(otherChurch?.songs).toEqual([]);

    await db.$client.query('DELETE FROM planner_completion WHERE plan_id=$1', [old]);
    const afterUndo = await browse({ filter: 'inactive' });
    expect(afterUndo?.songs).toEqual([]);
    await db.$client.query('UPDATE planner_publication SET cancelled=true');
    const cancelled = await browse({});
    expect(cancelled?.songs).toEqual([]);
  });

  test('matches repeated performances to published sections across history pages', async () => {
    const scope = { ...withLibrary, db: store.db };
    const song = newSong();
    const revision = await publish(store.db, song);
    const serviceId = plan.times[0]?.id ?? '';
    const first = { ...appearance(revision), section: 'before' as const };
    const last = { ...appearance(revision), section: 'after' as const, serviceIds: [serviceId] };
    const middle = Array.from({ length: 5 }, () => ({
      ...appearance(revision),
      serviceIds: [serviceId],
    }));
    const order = { targetMinutes: null, items: [last, ...middle, first] };
    expect(await store.save({ type: 'order', id: plan.id, version: 1, order }, scope)).toBe('ok');
    expect(await store.save({ ...approve, version: 2 }, scope)).toBe('ok');
    const target = { id: plan.id, version: 3, source: 'published' } as const;
    const report = await readCompletion({ ...scope, target, serviceId });
    if (!report) {
      throw new Error('Missing repeated songs');
    }
    expect(report.songs.map((item) => item.id)).toStrictEqual(
      [first, ...middle, last].map((item) => item.id),
    );
    const songs = report.songs.toReversed().map((item, index) => ({
      ...item,
      key: index === 0 ? 'G' : 'C',
    }));
    expect(await saveCompletion({ ...scope, target, input: { ...report, songs } })).toBe('ok');
    const page = async (pastPage: number) => {
      const query = { songId: song.songId, pastPage };
      const history = await readMusicHistory({ ...scope, query });
      return history?.songs[0]?.past?.rows ?? [];
    };
    const rows = [...(await page(0)), ...(await page(1))];
    const repeated = rows.filter((event) => event.serviceId === serviceId);
    expect(repeated).toHaveLength(14);
    for (const [index, item] of report.songs.entries()) {
      const occurrence = { itemId: item.id, current: index + 1, total: 7 };
      const pair = repeated.filter((event) => event.occurrence?.itemId === item.id);
      expect(pair).toContainEqual(expect.objectContaining({ evidence: 'scheduled', occurrence }));
      expect(pair).toContainEqual(
        expect.objectContaining({
          evidence: 'performed',
          occurrence,
          key: index === 6 ? 'G' : 'C',
        }),
      );
    }
    expect(rows.find((event) => event.serviceId !== serviceId)?.occurrence).toBeUndefined();
  });

  test('withdraws a manual confirmation before rescheduling and rejects future or draft reports', async () => {
    const scope = { ...north, db: store.db, publisher };
    const { id } = plan;
    const target = { id, version: 3, source: 'published' } as const;
    const item = { ...baptism(''), key: 'G', kind: 'song', serviceIds: null } as const;
    const order = { targetMinutes: null, items: [item] };
    expect(await store.save({ type: 'order', id, version: 1, order })).toBe('ok');
    const publishVersion = async (version: number) =>
      await changePlanner({ ...scope, change: { ...approve, version } });
    expect(await publishVersion(2)).toBe('ok');
    const serviceId = plan.times[0]?.id;
    const report = async () => {
      const entry = await readCompletion({ ...scope, target, serviceId });
      if (!entry) {
        throw new Error('Missing manual report');
      }
      return entry;
    };
    const input = await report();
    const request = { ...scope, target, serviceId };
    expect(await readCompletion({ ...request, target: { ...target, source: 'draft' } })).toBeNull();
    expect(await readCompletion({ ...request, serviceId: plan.times[2]?.id })).toBeNull();
    expect(await readCompletion({ ...request, serviceId: 'invalid' })).toBeNull();
    expect(await readCompletion({ ...request, ...south })).toBeNull();
    expect(
      await readCompletion({
        ...request,
        rights: { ...admin, canReport: false },
      }),
    ).toBeNull();
    expect(await readCompletion({ ...request, rights: publishedOnly })).toBeNull();
    expect(await readCompletion({ ...request, userId: 'musician' })).toBeNull();
    expect(await saveCompletion({ ...scope, input, target: { ...target, source: 'draft' } })).toBe(
      'unavailable',
    );
    expect(await saveCompletion({ ...scope, input, target, rights: publishedOnly })).toBe(
      'unavailable',
    );
    expect(await saveCompletion({ ...scope, input, target })).toBe('ok');
    const moved = { type: 'plan', plan: { ...plan, version: 3, date: '2099-12-01' } } as const;
    expect(await store.save(moved)).toBe('completed_time');
    const longer = plan.times.map((slot) =>
      slot.id === serviceId ? { ...slot, minutes: 100 } : slot,
    );
    expect(await store.save({ type: 'plan', plan: { ...plan, version: 3, times: longer } })).toBe(
      'completed_time',
    );
    const completed = await report();
    expect(completed.token).toBeTruthy();
    expect(await saveCompletion({ ...scope, target, input: { ...completed, undo: true } })).toBe(
      'ok',
    );
    expect(await store.save(moved)).toBe('ok');
    expect(await publishVersion(4)).toBe('ok');
    expect(await readCompletion(request)).toBeNull();
    expect(await readCompletion({ ...request, target: { ...target, version: 5 } })).toBeNull();
    expect(await saveCompletion({ ...scope, target: { ...target, version: 5 }, input })).toBe(
      'unavailable',
    );
  });

  const expectRestrictedConfirmation = async (source: 'published order' | 'saved report') => {
    const { id } = plan;
    const serviceId = plan.times[0]?.id ?? '';
    const restricted = { ...north, db: store.db, publisher };
    const authorized = { ...withLibrary, db: store.db };
    const published = { ...view, published: true };
    const manual = { ...baptism(''), key: 'G', kind: 'song', serviceIds: null } as const;
    const song = { ...appearance(await publish(store.db, newSong())), serviceIds: [serviceId] };
    const edit = { type: 'order', id } as const;
    const manualOrder = { targetMinutes: null, items: [manual] };
    const libraryOrder = { targetMinutes: null, items: [manual, song] };
    const initial = source === 'saved report' ? libraryOrder : manualOrder;
    expect(await store.save({ ...edit, version: 1, order: initial }, authorized)).toBe('ok');
    expect(await store.save({ ...approve, version: 2 }, authorized)).toBe('ok');
    const target = { id, version: 3, source: 'published' } as const;
    const input = await readCompletion({ ...authorized, target, serviceId });
    expect(await saveCompletion({ ...authorized, target, input })).toBe('ok');
    const confirmed = await store.read(published, authorized);
    expect(confirmed?.completions).toHaveLength(2);
    expect(confirmed?.completions).toContainEqual({ serviceId, completed: true });
    expect(confirmed?.completions).toContainEqual({
      serviceId: plan.times[1]?.id,
      completed: false,
    });
    const saved = await readCompletion({ ...authorized, target, serviceId });
    if (!saved?.token) {
      throw new Error('Missing confirmation');
    }

    const order = source === 'published order' ? libraryOrder : manualOrder;
    expect(await store.save({ ...edit, version: 3, order }, authorized)).toBe('ok');
    expect(await store.save({ ...approve, version: 4 }, authorized)).toBe('ok');
    const visible = await store.read(published, restricted);
    expect(visible?.completions?.map((row) => row.serviceId)).toStrictEqual([plan.times[1]?.id]);
    const request = { ...restricted, target: { ...target, version: 5 } };
    expect(await readCompletion({ ...request, serviceId })).toBeNull();
    expect(await readCompletion({ ...request, serviceId: plan.times[1]?.id })).toMatchObject({
      token: null,
      songs: [{ id: manual.id }],
    });
    const songs = saved.songs.map((item) => ({ ...item, skipped: true }));
    const correction = { ...saved, songs };
    expect(await saveCompletion({ ...request, input: correction })).toBe('unavailable');
    expect(await saveCompletion({ ...request, input: { ...saved, undo: true } })).toBe(
      'unavailable',
    );
    const unchanged = await readCompletion({ ...authorized, target: request.target, serviceId });
    expect(unchanged).toEqual(saved);
  };

  for (const source of ['published order', 'saved report'] as const) {
    test(`requires Songs access to a confirmation with a library song in the ${source}`, async () => {
      await expectRestrictedConfirmation(source);
    });
  }

  test('requires Songs access to publish changes to hidden rehearsal details', async () => {
    const restricted = { ...north, publisher };
    const authorized = withLibrary;
    const song = appearance(await publish(store.db, newSong()));
    const item = {
      ...song,
      sequence: [0, 0],
      recording: 'https://example.org/ref',
      resource: 'https://example.org/part',
    };
    const edit = { type: 'order', id: plan.id } as const;
    const order = { targetMinutes: null, items: [item] };
    expect(await store.save({ ...edit, version: 1, order }, planner)).toBe('ok');
    const first = await store.read(view, restricted);
    expect(first?.requiresSongsToPublish).toBe(true);
    expect(first?.active?.order.items).toEqual([song]);
    expect(await store.save({ ...approve, version: 2 }, restricted)).toBe('songs_review_required');
    expect(await store.read(view, reader)).toBeNull();
    expect(await store.save({ ...approve, version: 2 }, authorized)).toBe('ok');

    const changed = { ...plan, version: 3, notes: 'Updated notes' };
    expect(await store.save({ type: 'plan', plan: changed })).toBe('ok');
    const preview = await store.read(view, restricted);
    expect(preview?.requiresSongsToPublish).toBe(false);
    expect(await store.save({ ...approve, version: 4 }, restricted)).toBe('ok');

    const updated = { ...order, items: [{ ...item, recording: 'https://example.org/new' }] };
    expect(await store.save({ ...edit, version: 5, order: updated }, planner)).toBe('ok');
    const pending = await store.read(view, restricted);
    expect(pending?.requiresSongsToPublish).toBe(true);
    expect(JSON.stringify(pending)).not.toContain('example.org');
    expect(await store.save({ ...approve, version: 6 }, restricted)).toBe('songs_review_required');
    const published = await store.read({ ...view, published: true }, authorized);
    expect(published?.active).toMatchObject({ version: 5, notes: changed.notes, order });
    expect(await store.save({ ...approve, version: 6 }, authorized)).toBe('ok');
  });

  test('publishes a placement-only edit without exposing hidden chart details', async () => {
    const { db } = store;
    const scope = { ...north, publisher };
    const song = newSong();
    const item = {
      ...appearance(await publish(db, song)),
      sequence: [0],
      resource: 'https://example.org/part',
    };
    const edit = { type: 'order', id: plan.id } as const;
    const original = { targetMinutes: null, items: [item] };
    expect(await store.save({ ...edit, version: 1, order: original }, planner)).toBe('ok');
    const authorized = withLibrary;
    expect(await store.save({ ...approve, version: 2 }, authorized)).toBe('ok');
    const restricted = await store.read(view);
    const hidden = restricted?.active?.order;
    if (!hidden?.chartDetailsHidden) {
      throw new Error('Missing redacted order');
    }
    const items = hidden.items.map((row) => ({ ...row, placement: 'closing' as const }));
    expect(await store.save({ ...edit, version: 3, order: { ...hidden, items } })).toBe('ok');
    const changed = await store.read(view, scope);
    const changes = [{ kind: 'updated', title: item.title, position: 1 }];
    expect(await store.read(past, scope)).toMatchObject({
      plans: [{ publication: 'unpublished_changes' }],
    });
    expect(changed).toMatchObject({
      pendingChanges: changes,
      requiresSongsToPublish: false,
    });
    const period = { from: plan.date, to: plan.date };
    const matrix = async (access = reader) => await readOverview({ db, ...access, view: period });
    const approved = await matrix();
    expect(JSON.stringify(approved)).not.toMatch(/placement|sequence|resource|revisionId|pinned/u);
    const authorizedMatrix = await matrix(planner);
    expect(authorizedMatrix?.columns).toMatchObject([{ services: [{ pinned: 1 }, { pinned: 1 }] }]);
    const draft = await matrix(north);
    expect(draft?.columns[0]?.music[0]?.placement).toBe('closing');
    const source = { id: plan.id, version: 4 };
    const choices = await readCopyChoices({ db, ...north, period, source });
    expect(choices?.[0]?.placement).toBe('closing');
    expect(JSON.stringify(choices)).not.toMatch(/sequence|resource|revisionId|pinned|example.org/u);
    expect(await store.save({ ...approve, version: 4 }, scope)).toBe('ok');
    const current = await store.read(view, reader);
    expect(current?.publication?.changes).toEqual(changes);
    const latest = await store.read(view, planner);
    expect(await store.read(past, planner)).toMatchObject({
      plans: [{ publication: 'published' }],
    });
    expect(latest).toMatchObject({
      active: { order: { items: [{ ...item, placement: 'closing' }] } },
    });
    const visible = await matrix();
    expect(visible?.columns[0]?.music).toMatchObject([
      { id: item.id, placement: 'closing', key: item.key, serviceIds: null },
    ]);
    expect(visible?.columns[0]?.services).toMatchObject(
      ['09:00', '11:00'].map((time) => ({
        time,
        openingId: item.id,
      })),
    );
    expect(JSON.stringify(visible)).not.toMatch(/sequence|resource|revisionId|pinned|example.org/u);
    const history = await readMusicHistory({
      ...planner,
      db,
      query: { songId: song.songId, pastPage: 0 },
    });
    expect(history?.songs[0]?.past?.rows).toMatchObject([
      { placement: 'closing', time: '11:00' },
      { placement: 'closing', time: '09:00' },
    ]);
  });

  test('preserves hidden chart details when an editor gains Songs access', async () => {
    const song = appearance(await publish(store.db, newSong()));
    const item = {
      ...song,
      sequence: [0, 0],
      recording: 'https://example.org/ref',
      resource: 'https://example.org/part',
    };
    const edit = { type: 'order', id: plan.id } as const;
    const order = { targetMinutes: null, items: [item] };
    expect(await store.save({ ...edit, version: 1, order }, planner)).toBe('ok');
    const restricted = await store.read(view);
    const hidden = restricted?.active;
    if (!hidden) {
      throw new Error('Missing draft');
    }
    expect(hidden.order.items).toEqual([song]);
    const updated = { ...hidden.order, targetMinutes: 45 };
    expect(await store.save({ ...edit, version: hidden.version, order: updated }, planner)).toBe(
      'ok',
    );
    const restored = await store.read(view, planner);
    const visible = restored?.active;
    if (!visible) {
      throw new Error('Missing draft');
    }
    expect(visible.order).toEqual({ ...order, targetMinutes: 45 });
    const cleared = { ...visible.order, items: [song] };
    expect(await store.save({ ...edit, version: visible.version, order: cleared }, planner)).toBe(
      'ok',
    );
    const saved = await store.read(view, planner);
    expect(saved?.active?.order).toEqual(cleared);
  });

  test('retains protected links through restricted edits and scopes copies and upcoming appearances', async () => {
    const { db } = store;
    const song = newSong();
    const pin = await publish(db, song);
    const item = { ...appearance(pin), recording: 'https://example.org/ref', sequence: [0, 0] };
    const { id } = plan;
    const edit = {
      type: 'order',
      id,
      version: 1,
      order: { targetMinutes: null, items: [item] },
    } satisfies PlannerChange;
    expect(await store.save(edit, planner)).toBe('ok');
    const restricted = await store.read(view);
    const hidden = restricted?.active?.order;
    if (!hidden) {
      throw new Error('Missing draft');
    }
    expect(hidden.items[0]?.recording).toBeUndefined();
    expect(await store.save({ ...edit, version: 2 })).toBe('invalid_chart');
    expect(await store.save({ ...edit, version: 2, order: { ...hidden, targetMinutes: 45 } })).toBe(
      'ok',
    );
    const future = crypto.randomUUID();
    const copy = { type: 'copy', id, version: 3, newId: future, date: '2099-01-01' } as const;
    expect(await store.save(copy, planner)).toBe('ok');
    const copied = await store.read({ ...upcoming, plan: future }, planner);
    expect(copied?.active?.order.items[0]).toMatchObject({
      sequence: [0, 0],
      recording: item.recording,
    });
    const manual = crypto.randomUUID();
    expect(await store.save({ ...copy, newId: manual })).toBe('ok');
    const fallback = await store.read({ ...upcoming, plan: manual }, planner);
    expect(JSON.stringify(fallback?.active?.order)).not.toMatch(/example.org|sequence|revisionId/u);
    const scope = { db, ...withLibrary };
    expect(await changePlanner({ ...scope, change: { ...approve, id: future } })).toBe('ok');
    const result = await readMusicHistory(scope);
    expect(result?.songs[0]).toMatchObject({
      songId: song.songId,
      upcoming: 2,
      scheduled: 0,
      performed: 0,
    });
    const details = await readMusicHistory({
      ...scope,
      query: { songId: song.songId, upcomingPage: 0 },
    });
    expect(details?.songs[0]?.coming?.rows[0]).toMatchObject({
      arrangementId: song.id,
      revision: 1,
    });
    expect(
      await changeSongs({
        db,
        ...library,
        change: { type: 'archive', songId: song.songId, version: 1, archived: true },
      }),
    ).toBe('ok');
    const archived = await readMusicHistory(scope);
    expect(archived?.songs).toEqual([]);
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
    expect(await store.read({ ...view, published: true }, reviewer)).toEqual(original);
    expect(await store.read(view, { ...south, rights: publishedOnly })).toBeNull();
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
    const matrix = await readOverview({
      db,
      ...reader,
      view: { from: plan.date, to: plan.date },
    });
    expect(matrix?.columns).toMatchObject([
      {
        title: plan.title,
        service: serviceType.name,
        scripture: plan.scripture,
        services: [{ time: '09:00' }, { time: '11:00' }],
      },
    ]);
    expect(JSON.stringify(matrix)).not.toMatch(/Unapproved|Draft only|Private/u);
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

  test('keeps an overnight service in Upcoming until its draft and published end times', async () => {
    // Choose a zone where the current hour began at midnight.
    const start = new Date();
    start.setUTCMinutes(-5, 0, 0);
    const timezone = Intl.supportedValuesOf('timeZone').find((timeZone) => {
      const clock = new Intl.DateTimeFormat('sv-SE', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
      });
      return (
        clock.format(start) === '23:55' && clock.format(start.getTime() + 3_600_000) === '00:55'
      );
    });
    if (!timezone) {
      throw new Error('Missing local midnight');
    }
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(start);
    const service = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: 0,
      time: '23:55',
      minutes: 100,
      label: '',
    };
    const call = { ...service, id: crypto.randomUUID(), kind: 'teardown' as const, dayOffset: 1 };
    const draft = { ...plan, version: 1, date, timezone, times: [service, call] };
    const scope = { ...north, db: store.db, publisher };
    expect(await store.save({ type: 'plan', plan: draft })).toBe('ok');
    expect(await changePlanner({ ...scope, change: { ...approve, version: 2 } })).toBe('ok');
    const featured = {
      plans: [{ id: plan.id, nextService: { serviceId: service.id, start: start.getTime() } }],
    };
    expect(await store.read(upcoming)).toMatchObject(featured);
    expect(await store.read(past)).toMatchObject({ plans: [] });
    expect(await store.read(upcoming, reader)).toMatchObject(featured);
    expect(await store.read(past, reader)).toMatchObject({ plans: [] });

    const ended = { ...draft, version: 3, times: [{ ...service, minutes: 5 }, call] };
    expect(await store.save({ type: 'plan', plan: ended })).toBe('ok');
    expect(await store.read(upcoming)).toMatchObject({ plans: [] });
    expect(await store.read(past)).toMatchObject({ plans: [{ id: plan.id }] });
    expect(await store.read(upcoming, reader)).toMatchObject(featured);
    expect(await changePlanner({ ...scope, change: { ...approve, version: 4 } })).toBe('ok');
    expect(await store.read(upcoming, reader)).toMatchObject({ plans: [] });
    expect(await store.read(past, reader)).toMatchObject({ plans: [{ id: plan.id }] });
  });

  test('features only the approved service details for a reader', async () => {
    const timezone = 'Pacific/Kiritimati';
    const now = Date.now();
    const day = (offset: number) =>
      new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now + offset * 86_400_000);
    const early = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: 0,
      time: '09:00',
      label: '',
    };
    const late = { ...early, id: crypto.randomUUID(), dayOffset: 2, time: '11:00' };
    const approved = { ...plan, version: 1, date: day(-1), timezone, times: [early, late] };
    expect(await store.save({ type: 'plan', plan: approved })).toBe('ok');
    const nextService = {
      serviceId: late.id,
      start: Date.parse(`${day(1)}T11:00:00+14:00`),
      timezone,
      venue: approved.venue,
      otherServices: [{ date: approved.date, time: early.time }],
    };
    const draft = await store.read(upcoming);
    expect(draft?.plans[0]?.nextService).toEqual(nextService);
    expect(
      await changePlanner({
        ...north,
        db: store.db,
        publisher,
        change: { ...approve, version: 2 },
      }),
    ).toBe('ok');
    const edit = {
      ...approved,
      version: 3,
      venue: 'Private venue',
      title: 'Private title',
      times: [early],
    };
    expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
    const index = await store.read(upcoming, reader);
    expect(index?.plans).toMatchObject([
      { title: approved.title, date: approved.date, publication: 'published', nextService },
    ]);
    expect(JSON.stringify(index)).not.toMatch(/Private|staffing|coverage|pendingChanges/u);
    expect(await store.read({ ...upcoming, published: true })).toEqual(index);
  });

  test('uses approved names, series, schedules and neighbors across published reads', async () => {
    const scope = { ...north, db: store.db, publisher };
    const original = { ...plan, version: 1, series: 'Lent' };
    expect(await store.save({ type: 'plan', plan: original })).toBe('ok');
    expect(await changePlanner({ ...scope, change: { ...approve, version: 2 } })).toBe('ok');
    const next = { ...plan, id: crypto.randomUUID(), date: '2025-03-16', title: 'The journey' };
    expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
    expect(await changePlanner({ ...scope, change: { ...approve, id: next.id } })).toBe('ok');
    const hidden = { ...plan, id: crypto.randomUUID(), date: '2025-03-09', title: 'Unapproved' };
    expect(await store.save({ type: 'plan', plan: hidden })).toBe('ok');
    const changed = { ...plan, version: 3, series: 'Unapproved', times: plan.times.slice(0, 1) };
    expect(await store.save({ type: 'plan', plan: changed })).toBe('ok');
    const renamed = {
      ...serviceType,
      version: 1,
      name: 'Unapproved',
      time: '15:00',
      venue: 'Private venue',
      timezone: 'UTC',
    };
    expect(await store.save({ type: 'serviceType', serviceType: renamed })).toBe('ok');
    const serviceTypes = await readPlanner({ db: store.db, ...reader });
    expect(serviceTypes?.types).toEqual([{ ...serviceType, version: 2 }]);
    const setup = await readPlanner({ db: store.db, ...north });
    expect(setup?.types).toEqual([{ ...renamed, version: 2 }]);

    const filters = { ...past, day: '2025-02-26', search: 'leNT' };
    const index = await store.read(filters, reader);
    expect(index?.plans).toMatchObject([
      { id: plan.id, series: 'Lent', serviceName: 'Sunday', publication: 'published' },
    ]);
    expect(index?.calendar).toMatchObject({
      markers: [filters.day],
      agenda: [{ planId: plan.id, serviceName: 'Sunday', kind: 'rehearsal', page: 0 }],
    });
    expect(await store.read({ ...filters, published: true })).toEqual(index);
    const detail = { ...filters, plan: plan.id };
    const member = await store.read(detail, reader);
    expect(member).toMatchObject({ active: { id: plan.id }, plans: [], hasNext: false });
    expect(member).not.toHaveProperty('calendar');
    expect(member?.adjacent?.next).toEqual({ id: next.id, title: next.title, date: next.date });
    expect(JSON.stringify([index, member])).not.toMatch(/Unapproved|coverage|pendingChanges/u);
    expect(await store.read({ ...detail, published: true }, reviewer)).toEqual(member);
    expect(await store.read({ ...filters, plan: hidden.id }, reader)).toBeNull();
    const empty = await store.read({ ...past, day: hidden.date, search: 'Unapproved' }, reader);
    expect(empty).toMatchObject({ plans: [], calendar: { markers: [], agenda: [] } });
    const drafts = await store.read({ ...past, day: hidden.date });
    expect(drafts?.plans.map((row) => row.publication)).toEqual([
      'unpublished_changes',
      'draft',
      'unpublished_changes',
    ]);
    expect(await store.read(view)).toMatchObject({ adjacent: { next: { id: hidden.id } } });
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
    await db.$client.query(`
      INSERT INTO church_app (id,church_id,app_id,enabled) VALUES
        ('south-planner','south','planner',true),('south-songs','south','songs',true);
    `);
    expect(await store.save({ type: 'serviceType', serviceType }, south)).toBe('ok');
    expect(await store.save({ type: 'plan', plan }, south)).toBe('ok');
    async function prepare(church: typeof north, item: OrderItem) {
      const order = { items: [item], targetMinutes: null };
      const scope = { db, ...withLibrary, ...church };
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
    const setup = await readPlanner({ db, ...reader });
    expect(setup?.types).toEqual([]);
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

function ambiguousProvider() {
  const attempts: string[] = [];
  const accepted = new Map<string, string>();
  const send: Dispatch = async ({ email, to, idempotencyKey }, canRetry) => {
    if (!email) {
      throw new Error('Missing email');
    }
    return await deliverEmail({
      apiKey: 'test-key',
      from: email.from,
      message: { to, idempotencyKey, ...email },
      canRetry,
      pause: async () => {
        await Promise.resolve();
      },
      request: async (_, options) => {
        const key = new Headers(options?.headers).get('Idempotency-Key') ?? '';
        const body = typeof options?.body === 'string' ? options.body : '';
        attempts.push(key);
        if (accepted.has(key) && accepted.get(key) !== body) {
          return Response.json({ name: 'invalid_idempotent_request' }, { status: 409 });
        }
        accepted.set(key, body);
        if (accepted.size === 1) {
          throw new Error('Response lost after acceptance');
        }
        return await Promise.resolve(Response.json({ id: 'reminder' }));
      },
    });
  };
  return { attempts, accepted, send };
}

test.describe('Volunteer scheduling', () => {
  let store: PlannerStore;
  test.describe.configure({ mode: 'parallel' });
  const deliveries: Parameters<Dispatch>[0][] = [];
  const dispatch: Dispatch = async (message) => {
    deliveries.push(message);
    return await Promise.resolve(deliveries.length === 1 ? 'failed' : 'sent');
  };
  const submitSchedule = async (
    change: ScheduleChange,
    options: { userId: string; reviewedWarnings?: PositionWarnings[] },
  ) =>
    await changeSchedule({
      db: store.db,
      churchId: 'north',
      ...options,
      change,
      locale: 'fr',
      dispatch,
    });
  const readAsCoordinator = async (view: PlannerView) =>
    await readPlanner({ db: store.db, ...north, coordinatorId: 'editor', view });
  const detail = async (id: string) => await readAsCoordinator({ ...upcoming, plan: id });
  const schedule = async (change: ScheduleChange, userId = 'editor') => {
    if (change.type === 'assign') {
      const draft = await detail(change.id);
      return await submitSchedule(change, { userId, reviewedWarnings: draft?.team?.positions });
    }
    return await submitSchedule(change, {
      userId,
      reviewedWarnings:
        'positionId' in change
          ? [{ id: change.positionId, overlap: false, unavailable: false }]
          : undefined,
    });
  };
  const personal = async (userId = 'musician') =>
    await readPersonalSchedule({ db: store.db, churchId: 'north', userId });
  const reviewWarnings = async (id: string) => {
    const draft = await detail(id);
    const reviewedWarnings = draft?.team?.positions;
    const target = { id, version: draft?.active?.version ?? 0, source: 'draft' } as const;
    return {
      status: async () =>
        await planStatus({
          ...north,
          db: store.db,
          coordinatorId: 'editor',
          target,
          reviewedWarnings,
        }),
      send: async (change: ScheduleChange) =>
        await submitSchedule(change, { userId: 'editor', reviewedWarnings }),
    };
  };
  const openings = async (userId = 'editor') => {
    const result = await readOpenings({ db: store.db, churchId: 'north', userId });
    return result?.rows ?? null;
  };
  const candidates = async (request: unknown, userId = 'editor') =>
    await readCandidates({ db: store.db, churchId: 'north', userId, request });
  const serviceId = plan.times[0]?.id ?? '';
  const create = async (date: string, times = plan.times) => {
    const id = crypto.randomUUID();
    expect(await store.save({ type: 'plan', plan: { ...plan, date, id, times } })).toBe('ok');
    const change = { type: 'position', id, version: 1, name: 'Piano', serviceId } as const;
    expect(await schedule(change, 'musician')).toBe('unavailable');
    expect(await schedule({ ...change, serviceId: crypto.randomUUID() })).toBe('invalid');
    expect(await schedule(change)).toBe('ok');
    const snapshot = await detail(id);
    expect(JSON.stringify(snapshot?.team)).not.toContain('@example.com');
    const positionId = snapshot?.team?.positions[0]?.id ?? '';
    const target = { id, positionId };
    expect(await schedule({ ...target, type: 'assign', version: 2, userId: 'outsider' })).toBe(
      'invalid',
    );
    expect(await schedule({ ...target, type: 'assign', version: 2, userId: 'musician' })).toBe(
      'ok',
    );
    return target;
  };

  test.beforeAll(async () => {
    store = await resetPlanner();
    await store.db.$client.query(`
      INSERT INTO "user" (id,name,email) VALUES ('outsider','Other','other@example.com');
      INSERT INTO organization_member (id,user_id,organization_id,role) VALUES
        ('b','musician','org','member'),('c','outsider','org','member');
      INSERT INTO church_member (id,church_id,user_id) VALUES ('direct','north','musician'),('other','south','outsider');
      INSERT INTO church_role (id,church_id,name,permission) VALUES ('read','north','member','{"planner.plans":["read"]}');
    `);
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
  });
  test.beforeEach(async () => {
    deliveries.length = 0;
    await store.db.$client.query(`
      DELETE FROM planner_plan; DELETE FROM planner_unavailable; DELETE FROM planner_calendar;
      DELETE FROM planner_availability; DELETE FROM planner_household;
      UPDATE "user" SET email = 'max@example.com', email_verified = true WHERE id = 'musician';
    `);
  });

  async function draftFrom(request: Omit<DraftRequest, 'serviceTypeId'>) {
    const result = await readDraft({
      ...north,
      db: store.db,
      request: { serviceTypeId: serviceType.id, ...request },
    });
    if (!result || typeof result.preview === 'string') {
      throw new Error('Missing draft preview');
    }
    const { source, preview } = result;
    return {
      options: result,
      change: {
        type: 'plan' as const,
        plan: preview.plan,
        basis: { source, fingerprint: preview.fingerprint },
      },
    };
  }

  async function verifyDraft(draft: PlanEdit) {
    const saved = await detail(draft.id);
    expect(saved?.publication).toBeUndefined();
    expect(saved?.active).toMatchObject({
      title: 'New title',
      date: draft.date,
      venue: 'Chapel',
    });
    const late = saved?.active?.times.find((slot) => slot.time === '11:45');
    expect(late?.id).toBeTruthy();
    expect(late?.id).not.toBe(serviceId);
    expect(saved?.team?.positions).toMatchObject([{ status: 'open', serviceId: late?.id }]);
    expect(saved?.active?.order.items).toMatchObject([
      {
        title: 'Baptism',
        serviceIds: [late?.id],
        positionId: saved?.team?.positions[0]?.id,
      },
    ]);
  }

  test('previews and creates unassigned drafts from a plan, template and service defaults', async () => {
    const { db } = store;
    const day = '2031-03-09';
    const blank = await draftFrom({ day });
    expect(blank.options).toMatchObject({
      plans: [],
      source: { kind: 'blank' },
      preview: {
        items: 0,
        positions: 0,
        plan: { title: '', times: [{ time: serviceType.time }] },
      },
    });
    expect(await store.save(blank.change)).toBe('ok');
    const { id, positionId } = await create('2031-03-02');
    const order = {
      items: [{ ...baptism(serviceId), positionId }],
      targetMinutes: null,
    };
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    const name = 'Weekend';
    expect(await store.save({ type: 'saveTemplate', name, id, version: 4 })).toBe('ok');
    const previous = await draftFrom({ day });
    expect(previous.options).toMatchObject({
      source: { kind: 'previous', id, version: 4 },
      preview: {
        items: 1,
        positions: 1,
        plan: { date: day, notes: plan.notes, title: plan.title },
      },
    });
    expect(JSON.stringify(previous.options)).not.toMatch(/musician|Piano|Baptism|Mic 2/u);
    const template = previous.options.templates.find((row) => row.name === name);
    const fromTemplate = await draftFrom({
      day,
      source: { kind: 'template', id: template?.id ?? '' },
    });
    expect(fromTemplate.change.plan).toMatchObject({
      title: '',
      notes: '',
      scripture: '',
    });
    for (const { change } of [previous, fromTemplate]) {
      change.plan.title = 'New title';
      change.plan.venue = 'Chapel';
      change.plan.times = change.plan.times.map((slot) =>
        slot.id === serviceId || slot.time === '11:00' ? { ...slot, time: '11:45' } : slot,
      );
      // oxlint-disable-next-line no-await-in-loop -- Inspect each newly copied schedule independently.
      expect(await store.save(change)).toBe('ok');
      // oxlint-disable-next-line no-await-in-loop -- Read back the committed draft.
      await verifyDraft(change.plan);
    }
    expect(deliveries).toEqual([]);
    const input = {
      type: 'repeat',
      serviceTypeId: serviceType.id,
      first: day,
      weeks: 1,
      end: { count: 2 },
      series: '',
      season: '',
      draft: {
        plan: fromTemplate.change.plan,
        basis: fromTemplate.change.basis,
      },
    };
    const review = await planBatch({ db, ...north, input });
    if (typeof review === 'string') {
      throw new TypeError(review);
    }
    expect(review.dates).toMatchObject([
      { date: day, skip: 'duplicate_date' },
      { date: '2031-03-16' },
    ]);
    expect(review.schedule?.times.at(-1)?.time).toBe('11:45');
    expect(await planBatch({ db, ...north, input, fingerprint: review.fingerprint })).toBe('ok');
    const saved = await store.read(upcoming);
    const repeated = saved?.plans.find((row) => row.date === '2031-03-16');
    expect(repeated).toMatchObject({
      title: 'New title',
      services: ['09:00', '11:45'],
    });
    const repeatedDraft = await detail(repeated?.id ?? '');
    expect(repeatedDraft?.team?.positions).toMatchObject([{ status: 'open' }]);
  });

  test('scopes draft sources and rejects stale versions before creating a plan', async () => {
    const { db } = store;
    const { id } = await create('2031-03-02');
    const request = { serviceTypeId: serviceType.id, day: '2031-03-09' };
    const previous = await draftFrom(request);
    expect(await readDraft({ ...reviewer, db, request })).toBeNull();
    expect(await readDraft({ ...south, db, request })).toBeNull();
    expect(await store.save(previous.change, reviewer)).toBe('unavailable');
    const creator = plannerRights({
      'planner.plans': ['read'],
      'planner.drafts': ['read'],
      'planner.creation': ['write'],
    });
    const preview = await readDraft({ ...north, db, request, rights: creator });
    expect(preview?.preview).toMatchObject({ positions: undefined });
    expect(
      await store.save({
        type: 'plan',
        plan: { ...plan, id, date: '2031-03-02', version: 3, title: 'Changed' },
      }),
    ).toBe('ok');
    expect(await store.save(previous.change)).toBe('conflict');
    expect(
      await readDraft({
        ...north,
        db,
        request: { ...request, source: previous.options.source },
      }),
    ).toMatchObject({ preview: 'conflict' });
    expect(await detail(previous.change.plan.id)).toBeNull();
    const refreshed = await draftFrom({
      ...request,
      source: previous.options.source,
      refresh: true,
    });
    expect(refreshed.change.plan.title).toBe('Changed');
  });

  test('counts 100 positions and rejects a 101st without advancing the draft', async () => {
    const { id } = plan;
    expect(await store.save({ type: 'plan', plan: { ...plan, date: '2099-03-01' } })).toBe('ok');
    await store.db.$client.query(
      `INSERT INTO planner_position (church_id, plan_id, id, name)
       SELECT 'north', $1, gen_random_uuid(), 'Role ' || n FROM generate_series(1, 99) n`,
      [id],
    );
    const position = {
      type: 'position',
      id,
      name: 'Slides',
      group: 'Production',
      serviceId,
    } as const;
    expect(await schedule({ ...position, version: 1 })).toBe('ok');
    expect(await schedule({ ...position, name: 'Sound', version: 2 })).toBe('invalid');
    const saved = await detail(id);
    expect(saved?.active?.version).toBe(2);
    expect(saved?.team?.positions).toHaveLength(100);
    expect(saved?.team?.positions).toContainEqual(
      expect.objectContaining({ name: 'Slides', group: 'Production', serviceId }),
    );
    const index = await readAsCoordinator(upcoming);
    expect(index?.plans[0]?.coverage).toEqual({ accepted: 0, required: 100 });
  });

  test('keeps confirmations per service, corrects recall across revisions and retains archived evidence', async () => {
    const { db } = store;
    const scope = {
      ...north,
      songs: library,
      db,
      coordinatorId: 'editor',
      publisher: { id: 'editor', name: 'Sam' },
    };
    const song = { ...newSong(), chart: '# Intro\n[G]Light\n# Verse\n[G]Day' };
    const revisionId = await publish(db, song);
    const row = {
      ...appearance(revisionId),
      memberId: 'musician',
      sequence: [1, 0, 1],
      recording: 'https://example.org/song',
      resource: 'https://example.org/part',
      transition: 'Hold D',
    };
    const early = plan.times[1]?.id ?? '';
    const once = { ...appearance(revisionId), serviceIds: [early] };
    const { id } = plan;
    const change = async (input: PlannerChange) => await changePlanner({ ...scope, change: input });
    expect(await change({ type: 'plan', plan })).toBe('ok');
    const edit = {
      type: 'order',
      id,
      version: 1,
      order: { targetMinutes: null, items: [row, once] },
    } as const;
    expect(
      await change({
        ...edit,
        order: { ...edit.order, items: [{ ...row, sequence: [2] }] },
      }),
    ).toBe('invalid_chart');
    expect(
      await change({
        ...edit,
        order: { ...edit.order, items: [{ ...row, memberId: 'outsider' }] },
      }),
    ).toBe('invalid_order');
    expect(await change({ ...edit, order: { ...edit.order, items: [row, once] } })).toBe('ok');
    const history = async () => {
      const result = await readMusicHistory({
        ...scope,
        query: { songId: song.songId, pastPage: 0 },
      });
      return result?.songs ?? [];
    };
    const songHistory = async () => {
      const [summary] = await history();
      if (!summary?.past) {
        throw new Error('Missing song');
      }
      return { ...summary, appearances: summary.past.rows };
    };
    expect(await history()).toEqual([]);
    const approve = {
      type: 'publish',
      id,
      version: 2,
      serviceTypeVersion: 1,
      reviewedLeaders: ['Max'],
    } as const;
    expect(await change({ ...approve, reviewedLeaders: ['Max'] })).toBe('ok');
    const view = { ...past, plan: id, published: true };
    const target = { id, version: 3, source: 'published' } as const;
    const reports = async (slot: string) =>
      await readCompletion({ ...scope, target, serviceId: slot });
    const publicPlan = await store.read(view, reader);
    expect(JSON.stringify(publicPlan)).not.toMatch(/example.org|sequence|musician|completions/u);
    expect(publicPlan?.active?.order.items[0]?.transition).toBe('Hold D');
    const musicianPlan = await readPlanner({
      db,
      ...reader,
      songs: musician,
      view,
    });
    expect(musicianPlan?.active?.order.items[0]).toMatchObject({
      sequence: [1, 0, 1],
      recording: row.recording,
    });
    expect(musicianPlan?.completions).toBeUndefined();
    const editor = await readPlanner({
      ...scope,
      rights: { ...admin, canReport: false },
      view,
    });
    expect(editor?.completions).toBeUndefined();
    const planned = await songHistory();
    expect(planned.appearances).toHaveLength(3);
    expect(planned.lastPerformed).toBeUndefined();
    expect(await readMusicHistory({ ...scope, rights: publishedOnly })).toBeNull();
    expect(await readMusicHistory({ ...scope, songs: undefined })).toBeNull();
    const otherChurch = await readMusicHistory({ ...scope, ...south });
    expect(otherChurch?.songs).toEqual([]);
    const first = await reports(early);
    const late = await reports(serviceId);
    if (!first || !late || !first.songs[0] || !first.songs[1] || !late.songs[0]) {
      throw new Error('Missing published service');
    }
    const extra = {
      ...first.songs[0],
      id: crypto.randomUUID(),
      added: true,
      key: 'A',
    };
    const input = {
      ...first,
      songs: [{ ...first.songs[0], key: 'C' }, { ...first.songs[1], skipped: true }, extra],
    };
    const save = async (data: unknown) => await saveCompletion({ ...scope, target, input: data });
    expect(
      await saveCompletion({
        ...scope,
        target,
        input,
        rights: { ...admin, canReport: false },
      }),
    ).toBe('unavailable');
    expect(await saveCompletion({ ...scope, target, input, songs: undefined })).toBe('unavailable');
    expect(await saveCompletion({ ...scope, target, input, ...south })).toBe('conflict');
    expect(await save({ ...input, serviceId: plan.times[2]?.id })).toBe('unavailable');
    expect(await save({ ...input, songs: [...input.songs, extra] })).toBe('invalid_order');
    expect(
      await save({
        ...input,
        songs: [{ ...first.songs[0], memberId: 'outsider' }, first.songs[1]],
      }),
    ).toBe('invalid_order');
    expect(
      await save({
        ...input,
        songs: [...first.songs, { ...extra, revisionId: crypto.randomUUID() }],
      }),
    ).toBe('invalid_order');
    expect(await save(input)).toBe('ok');
    expect(await save(input)).toBe('conflict');
    expect(await save({ ...late, songs: [{ ...late.songs[0], key: 'B' }] })).toBe('ok');
    const played = await songHistory();
    expect(played.appearances.filter((event) => event.evidence === 'performed')).toHaveLength(3);
    expect(played.appearances.filter((event) => event.added)).toHaveLength(1);
    expect(played.appearances.filter((event) => event.evidence === 'skipped')).toHaveLength(1);
    expect(played.rotation).toBe('inactive');
    const weekOfService = await readMusicHistory({
      ...scope,
      query: { songId: song.songId },
      now: new Date('2025-03-03T12:00:00Z'),
    });
    expect(weekOfService).toMatchObject({
      songs: [{ scheduled: 3, performed: 3, rotation: 'introduced' }],
    });
    expect(await store.read(view, reader)).toEqual(publicPlan);
    const latest = await publish(db, {
      ...song,
      version: 1,
      chart: '[A]New words',
    });
    const future = await create('2032-01-04');
    const draft = { id: future.id, version: 3, source: 'draft' } as const;
    const recall = async (fields: object) =>
      await recallKey({
        ...scope,
        target: draft,
        input: {
          revisionId: latest,
          key: 'G',
          memberId: 'musician',
          ...fields,
        },
      });
    expect(await recall({})).toEqual({ date: plan.date, key: 'B' });
    expect(await recall({ key: 'B' })).toBeNull();
    expect(await recall({ memberId: undefined })).toBeNull();
    expect(await recall({ memberId: 'editor' })).toBeNull();
    expect(await recall({ revisionId: await publish(db, newSong()) })).toBeNull();
    const sibling = await publish(db, {
      ...song,
      id: crypto.randomUUID(),
      arrangement: 'Other',
      version: 2,
    });
    expect(await recall({ revisionId: sibling })).toBeNull();
    await db.$client.query(`UPDATE "user" SET name = 'Max Rivers' WHERE id = 'musician'`);
    const credit = async (leader: string, memberId = 'musician') => {
      const current = await reports(serviceId);
      return await save({ ...current, songs: [{ ...late.songs[0], memberId, leader, key: 'B' }] });
    };
    expect(await credit('Max')).toBe('ok');
    expect(await credit('Someone else')).toBe('invalid_order');
    expect(await credit('Max Rivers')).toBe('ok');
    expect(await reports(serviceId)).toMatchObject({ songs: [{ leader: 'Max Rivers' }] });
    expect(await reports(early)).toHaveProperty('songs.0.leader', 'Max');
    expect(await credit('Sam', 'editor')).toBe('ok');
    expect(await recall({ memberId: 'editor' })).toEqual({ date: plan.date, key: 'B' });
    expect(await recall({})).toEqual({ date: plan.date, key: 'A' });
    expect(await credit('Max Rivers')).toBe('ok');
    await db.$client.query(`UPDATE "user" SET name = 'Max' WHERE id = 'musician'`);
    const correction = await reports(serviceId);
    expect(
      await save({
        ...correction,
        songs: [{ ...late.songs[0], leader: 'Max Rivers', skipped: true }],
      }),
    ).toBe('ok');
    expect(await recall({})).toEqual({ date: plan.date, key: 'A' });
    const corrected = await songHistory();
    expect(corrected.appearances.filter((event) => event.evidence === 'performed')).toHaveLength(2);
    expect(await change({ type: 'archive', id, version: 3, archived: true })).toBe('ok');
    const archivedDraft = { id, version: 3, source: 'draft' } as const;
    expect(await planStatus({ ...scope, target: archivedDraft })).toMatchObject({
      music: false,
      changed: true,
      musicSuspended: true,
    });
    const hidden = await planStatus({ ...scope, target: archivedDraft, songs: undefined });
    expect(hidden).not.toHaveProperty('musicSuspended');
    expect(await store.read(view, reader)).toBeNull();
    const archived = await songHistory();
    expect(archived).toMatchObject({
      lastPerformed: plan.date,
      rotation: 'inactive',
    });
    expect(archived.appearances.every((event) => event.archived)).toBeTruthy();
    expect(await recall({})).toEqual({ date: plan.date, key: 'A' });
    expect(await schedule({ ...future, type: 'request', version: 3 })).toBe('ok');
    const inbox = await personal();
    const requestId = inbox?.duties[0]?.requestId ?? '';
    expect(
      await schedule(
        { type: 'respond', id: future.id, requestId, response: 'accepted' },
        'musician',
      ),
    ).toBe('ok');
    const positionRecall = async (version: number, coordinatorId?: string) =>
      await recallKey({
        ...scope,
        coordinatorId,
        target: { ...draft, version },
        input: { revisionId: latest, key: 'D', positionId: future.positionId },
      });
    expect(await positionRecall(5, 'editor')).toEqual({ date: plan.date, key: 'A' });
    expect(await positionRecall(5)).toBeNull();
    const linked = {
      ...appearance(latest),
      positionId: future.positionId,
      serviceIds: [serviceId],
    };
    expect(
      await change({
        type: 'order',
        id: future.id,
        version: 5,
        order: { items: [linked], targetMinutes: null },
      }),
    ).toBe('ok');
    expect(await positionRecall(5)).toBeNull();
    expect(await positionRecall(6)).toEqual({ date: plan.date, key: 'A' });
    expect(await change({ type: 'archive', id, version: 4, archived: false })).toBe('ok');
    expect(await change({ type: 'cancel', id, version: 5, cancelled: true })).toBe('ok');
    expect(await history()).toEqual([]);
    expect(await save(input)).toBe('conflict');
  });

  test.describe('Candidate review', () => {
    const clear = { overlap: false, unavailable: false };

    test('keeps the roster out of teams and supplies named musicians only with Songs access', async () => {
      expect(await store.save({ type: 'plan', plan: { ...plan, date: '2031-03-02' } })).toBe('ok');
      const view = { ...upcoming, plan: plan.id };
      const scope = { ...north, coordinatorId: 'editor', songs: library };
      const draft = await detail(plan.id);
      expect(draft?.team).toStrictEqual({ endedServiceIds: [], positions: [] });
      expect(draft?.musicians).toBeUndefined();
      expect(draft).not.toHaveProperty('accounts');

      const music = await store.read(view, scope);
      expect(music?.team).toStrictEqual(draft?.team);
      expect(music?.musicians).toStrictEqual([
        { userId: 'musician', name: 'Max' },
        { userId: 'editor', name: 'Sam' },
      ]);

      expect(await store.save({ type: 'plan', plan: { ...plan, version: 1 } })).toBe('ok');
      const ended = await store.read({ ...past, plan: plan.id }, scope);
      expect(ended?.team).toStrictEqual({ withdrawOnly: true, positions: [] });
      expect(ended?.musicians).toStrictEqual(music?.musicians);
    });

    test('requires both grants and an exact active position in the enabled church', async () => {
      const { db } = store;
      const target = await create('2031-03-02');
      const other = await create('2031-03-09');
      const request = { ...target, version: 3 };
      expect(await candidates(request)).toHaveLength(2);
      expect(await candidates(request, 'outsider')).toBeNull();
      expect(await candidates(request, 'musician')).toBeNull();
      expect(await candidates({ ...request, version: 2 })).toBeNull();
      expect(await candidates({ ...request, positionId: other.positionId })).toBeNull();
      expect(await candidates({ ...request, churchId: 'south' })).toBeNull();
      expect(await readCandidates({ db, churchId: 'south', userId: 'editor', request })).toBeNull();

      const permissions = async (permission: object) =>
        await db.$client.query("UPDATE church_role SET permission=$1 WHERE id='read'", [
          JSON.stringify(permission),
        ]);
      const edit = { 'planner.plans': ['read'], 'planner.drafts': ['read'] };
      const read = { 'planner.plans': ['read'] };
      const coordinate = { 'planner.scheduling': ['read', 'write'] };
      await permissions(edit);
      expect(await candidates(request, 'musician')).toBeNull();
      await permissions({ ...read, ...coordinate });
      expect(await candidates(request, 'musician')).toBeNull();
      await permissions({ ...edit, ...coordinate });
      expect(await candidates(request, 'musician')).toHaveLength(2);
      await permissions(read);
      expect(await candidates(request, 'musician')).toBeNull();
      await db.$client.query("UPDATE church_app SET enabled=false WHERE id='enabled'");
      expect(await candidates(request)).toBeNull();
      await db.$client.query("UPDATE church_app SET enabled=true WHERE id='enabled'");

      const cancel = { type: 'cancel', id: target.id, version: 3, cancelled: true } as const;
      expect(await store.save(cancel)).toBe('ok');
      expect(await candidates({ ...target, version: 4 })).toBeNull();
      expect(await store.save({ ...cancel, version: 4, cancelled: false })).toBe('ok');
      expect(await candidates({ ...target, version: 5 })).toHaveLength(2);
      const archive = { type: 'archive', id: target.id, version: 5, archived: true } as const;
      expect(await store.save(archive)).toBe('ok');
      expect(await candidates({ ...target, version: 6 })).toBeNull();
      await db.$client.query("UPDATE planner_plan SET date='2021-01-01' WHERE id=$1", [other.id]);
      expect(await candidates({ ...other, version: 3 })).toBeNull();
    });

    test('returns only current identities and the latest eligible past acceptance', async () => {
      const { db } = store;
      const target = await create('2031-03-02');
      const request = { ...target, version: 3 };
      await db.$client.query(`
        UPDATE "user" SET name='Max' WHERE id='editor';
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          VALUES ('south', 'other', 'Sunday', '', 'UTC', '09:00');
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times, cancelled, archived)
          SELECT CASE WHEN n = 8 THEN 'south' ELSE 'north' END, 'past-' || n,
            CASE WHEN n = 8 THEN 'other' ELSE service_type_id END,
            CASE WHEN n = 9 THEN date + 30 ELSE '2021-01-01'::date + n END,
            timezone, title, theme, scripture, venue, notes, times, n = 3, n = 4
          FROM planner_plan CROSS JOIN generate_series(1, 9) n;
        INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status)
          SELECT church_id, id, id, 'Private role', 'musician',
            CASE WHEN id = 'past-5' THEN 'former' ELSE '["b","direct"]' END,
            CASE id WHEN 'past-6' THEN 'pending' WHEN 'past-7' THEN 'declined' ELSE 'accepted' END
          FROM planner_plan WHERE id LIKE 'past-%';
        INSERT INTO planner_unavailable (church_id, user_id, date)
          VALUES ('south', 'musician', '2031-03-02'), ('north', 'editor', '2031-02-26');
      `);
      expect(await candidates(request)).toStrictEqual([
        { userId: 'musician', name: 'Max', ...clear, lastScheduled: '2021-01-03' },
        { userId: 'editor', name: 'Max', overlap: false, unavailable: true },
      ]);
      await db.$client.query(`
        UPDATE "user" SET name='Sam' WHERE id='editor';
        UPDATE church_member SET id='rejoined' WHERE id='direct';
      `);
      expect(await candidates(request)).toStrictEqual([
        { userId: 'musician', name: 'Max', ...clear },
        { userId: 'editor', name: 'Sam', overlap: false, unavailable: true },
      ]);
      await db.$client.query(`
        UPDATE church_member SET id='direct' WHERE id='rejoined';
        DELETE FROM planner_service_type WHERE church_id='south' AND id='other';
      `);
    });

    test('excludes the position itself and shared slots from overlap warnings', async () => {
      const target = await create('2031-03-02');
      const { id } = target;
      const person = { userId: 'musician', name: 'Max', ...clear };
      expect(await candidates({ ...target, version: 3 })).toContainEqual(person);
      const early = plan.times.find((time) => time.time === '09:00');
      const add = { id, type: 'position', name: 'Sound', serviceId: early?.id ?? '' } as const;
      expect(await schedule({ ...add, version: 3 })).toBe('ok');
      const first = await detail(id);
      const earlyId = first?.team?.positions.find((row) => row.name === 'Sound')?.id;
      const request = { id, positionId: earlyId, version: 4 };
      expect(await candidates(request)).toContainEqual(person);
      expect(await schedule({ ...add, version: 4, serviceId: null })).toBe('ok');
      const second = await detail(id);
      const all = second?.team?.positions.find((row) => row.serviceId === null);
      const everyone = await candidates({ id, positionId: all?.id, version: 5 });
      expect(everyone?.[1]).toStrictEqual({ ...person, overlap: true });

      const times = plan.times.map((slot) =>
        slot.kind === 'rehearsal' ? { ...slot, dayOffset: -11, time: '20:15' } : slot,
      );
      const other = await create('2031-03-09', times);
      const reviewed = { ...request, version: 5 };
      expect(await candidates(reviewed)).toContainEqual({ ...person, overlap: true });
      const cancel = { type: 'cancel', id: other.id, version: 3, cancelled: true } as const;
      expect(await store.save(cancel)).toBe('ok');
      expect(await candidates(reviewed)).toContainEqual(person);
    });

    test('loads one overlapping schedule for many positions across two years', async () => {
      const target = await create('2031-03-02');
      const client = await store.db.$client.connect();
      await client.query(
        `
        INSERT INTO planner_plan
          (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          SELECT church_id, 'week-' || n, service_type_id, date + n * 7, timezone, '', '', '', '', '', times
          FROM planner_plan CROSS JOIN generate_series(0, 103) n WHERE id = $1;
      `,
        [target.id],
      );
      await client.query(`
        INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status)
          SELECT 'north', id, id || '-' || n, 'Role', 'musician', '["b","direct"]', 'accepted'
          FROM planner_plan CROSS JOIN generate_series(1, 10) n WHERE id LIKE 'week-%'
      `);
      const reads = mock.method(client, 'query');
      client.release();
      const people = await candidates({ ...target, version: 3 });
      reads.mock.restore();
      expect(people).toContainEqual(expect.objectContaining({ userId: 'musician', overlap: true }));
      const queries: unknown[] = reads.mock.calls.map((call) => call.result);
      const responses = await Promise.all(queries.filter((result) => result instanceof Promise));
      expect(responses).toContainEqual(
        expect.objectContaining({
          rowCount: 1,
          rows: [expect.objectContaining({ planId: 'week-0', assignments: expect.any(Array) })],
        }),
      );
    });

    test('rechecks overnight availability and arrival overlaps on assign and send', async () => {
      const times = plan.times.map((slot) =>
        slot.kind === 'rehearsal' ? { ...slot, time: '23:30', minutes: 60 } : slot,
      );
      const target = await create('2031-03-02', times);
      const assign = { ...target, type: 'assign', userId: 'musician' } as const;
      expect(await schedule({ ...assign, version: 3, userId: null })).toBe('ok');
      const request = { ...target, version: 4 };
      const person = { userId: 'musician', name: 'Max' };
      expect(await candidates(request)).toContainEqual({ ...person, ...clear });
      const day = { type: 'availability', date: '2031-02-27' } as const;
      expect(await schedule({ ...day, unavailable: true }, 'musician')).toBe('ok');
      const save = async (reviewedWarnings: typeof clear) =>
        await schedule({ ...assign, version: 4, reviewedWarnings });
      expect(await save(clear)).toBe('conflict');
      const unavailable = { unavailable: true, overlap: false };
      expect(await candidates(request)).toContainEqual({ ...person, ...unavailable });
      const arrival = plan.times.map((slot) =>
        slot.kind === 'arrival' ? { ...slot, dayOffset: -7, time: '08:29' } : slot,
      );
      await create('2031-03-09', arrival);
      expect(await save(unavailable)).toBe('conflict');
      const both = { unavailable: true, overlap: true };
      expect(await candidates(request)).toContainEqual({ ...person, ...both });
      expect(await save(both)).toBe('ok');
      expect(await candidates(request)).toBeNull();
      const replace = { ...assign, userId: 'editor', reviewedWarnings: clear };
      expect(await schedule({ ...replace, version: 4 })).toBe('conflict');
      expect(await personal()).toMatchObject({ duties: [] });
      const assigned = await detail(target.id);
      expect(assigned?.team?.positions).toMatchObject([
        { status: 'assigned', volunteer: person, ...both },
      ]);
      const initial = await reviewWarnings(target.id);
      expect(await schedule({ ...day, unavailable: false }, 'musician')).toBe('ok');
      const send = { ...target, type: 'request', version: 5 } as const;
      expect(await initial.send(send)).toBe('conflict');
      expect(deliveries).toHaveLength(0);
      const refreshed = await reviewWarnings(target.id);
      expect(await refreshed.send(send)).toBe('ok');
      expect(deliveries).toHaveLength(1);
      const inbox = await personal();
      const pending = inbox?.duties[0];
      expect(pending?.status).toBe('pending');
      expect(await schedule({ ...replace, version: 6 })).toBe('ok');
      const reply = {
        type: 'respond',
        id: target.id,
        requestId: pending?.requestId ?? '',
        response: 'accepted',
      } as const;
      expect(await schedule(reply, 'musician')).toBe('conflict');
      const replaced = await detail(target.id);
      expect(replaced?.team?.positions).toMatchObject([
        { status: 'assigned', volunteer: { userId: 'editor' } },
      ]);
      expect(deliveries).toHaveLength(1);
    });
  });

  test('refreshes changed warnings before requests, retries and reminders', async () => {
    const target = await create('2031-03-02');
    const initial = await reviewWarnings(target.id);
    const day = { type: 'availability', date: '2031-02-26' } as const;
    const setUnavailable = async (unavailable: boolean) =>
      await schedule({ ...day, unavailable }, 'musician');
    expect(await initial.status()).toMatchObject({ changed: false });
    expect(await setUnavailable(true)).toBe('ok');
    expect(await initial.status()).toMatchObject({ changed: true });
    const request = { ...target, type: 'request', version: 3 } as const;
    expect(await initial.send(request)).toBe('conflict');
    expect(await personal()).toMatchObject({ duties: [] });
    expect(deliveries).toHaveLength(0);

    const refreshed = await reviewWarnings(target.id);
    expect(await refreshed.status()).toMatchObject({ changed: false });
    expect(await refreshed.send(request)).toBe('ok');
    const failed = await reviewWarnings(target.id);
    expect(await setUnavailable(false)).toBe('ok');
    const retry = { ...target, type: 'retry', version: 4 } as const;
    expect(await failed.send(retry)).toBe('conflict');
    expect(deliveries).toHaveLength(1);
    const available = await reviewWarnings(target.id);
    const retries = await Promise.all([available.send(retry), available.send(retry)]);
    expect(retries.toSorted()).toStrictEqual(['conflict', 'ok']);
    expect(deliveries[1]).toStrictEqual(deliveries[0]);

    const pending = await reviewWarnings(target.id);
    expect(await setUnavailable(true)).toBe('ok');
    const reminder = { ...target, type: 'remind', version: 5 } as const;
    expect(await pending.send(reminder)).toBe('conflict');
    expect(deliveries).toHaveLength(2);
    const warned = await reviewWarnings(target.id);
    expect(await warned.send(reminder)).toBe('ok');
    expect(deliveries[2]?.reminder).toBeTruthy();
  });

  test('pauses dispatch when availability changes between booking and delivery', async () => {
    const target = await create('2031-03-02');
    const draft = await reviewWarnings(target.id);
    // The single connection queues the availability write ahead of the delivery transaction.
    const changes = await Promise.all([
      draft.send({ ...target, type: 'request', version: 3 }),
      schedule({ type: 'availability', date: '2031-03-02', unavailable: true }, 'musician'),
    ]);
    expect(changes).toStrictEqual(['conflict', 'ok']);
    expect(deliveries).toHaveLength(0);
    const pending = await detail(target.id);
    expect(pending?.team?.positions[0]).toMatchObject({
      status: 'pending',
      delivery: 'failed',
      unavailable: true,
      canRetry: true,
    });
    const booked = await store.db.$client.query('SELECT id FROM planner_delivery');
    const refreshed = await reviewWarnings(target.id);
    expect(await refreshed.send({ ...target, type: 'retry', version: 4 })).toBe('ok');
    expect(booked.rows).toStrictEqual([{ id: deliveries[0]?.idempotencyKey }]);
  });

  test('supersedes a retry when the volunteer accepts before dispatch', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const inbox = await personal();
    const requestId = inbox?.duties[0]?.requestId ?? '';
    const reply = { type: 'respond', id: target.id, requestId, response: 'accepted' } as const;

    // The single connection queues the reply between the retry claim and dispatch.
    const changes = await Promise.all([
      schedule({ ...target, type: 'retry', version: 4 }),
      schedule(reply, 'musician'),
    ]);
    expect(changes).toStrictEqual(['conflict', 'ok']);
    expect(deliveries).toHaveLength(1);
    const accepted = await detail(target.id);
    expect(accepted?.team?.positions[0]).toMatchObject({
      status: 'accepted',
      delivery: 'superseded',
      canRetry: false,
      canRemind: false,
    });
    const history = await store.db.$client.query('SELECT id, outcome FROM planner_delivery');
    expect(history.rows).toStrictEqual([
      { id: deliveries[0]?.idempotencyKey, outcome: 'superseded' },
    ]);
  });

  test('reuses the booked key after cancellation interrupts dispatch and the plan reopens', async () => {
    const target = await create('2031-03-02');
    const cancel = { type: 'cancel', id: target.id, version: 4, cancelled: true } as const;
    const changes = await Promise.all([
      schedule({ ...target, type: 'request', version: 3 }),
      store.save(cancel),
    ]);
    expect(changes).toStrictEqual(['conflict', 'ok']);
    expect(deliveries).toHaveLength(0);
    const booked = await store.db.$client.query('SELECT id FROM planner_delivery');
    expect(await store.save({ ...cancel, version: 5, cancelled: false })).toBe('ok');
    const restored = await detail(target.id);
    expect(restored?.team?.positions[0]).toMatchObject({
      status: 'pending',
      delivery: 'superseded',
      canRetry: true,
      canRemind: false,
    });
    expect(await schedule({ ...target, type: 'retry', version: 6 })).toBe('ok');
    expect(booked.rows).toStrictEqual([{ id: deliveries[0]?.idempotencyKey }]);
  });

  test('keeps unsent assignments private and retries only a failed delivery with the original key', async () => {
    const target = await create('2031-03-02');
    expect(await personal()).toStrictEqual({
      availability: {
        version: expect.any(String),
        timezone: 'America/New_York',
        sharing: false,
        teams: [],
        links: [],
        blocks: [],
        preferences: { monthly: null, times: [], weeks: [], limits: [] },
      },
      page: 0,
      hasNext: false,
      calendarGeneration: null,
      duties: [],
      dates: [],
    });
    expect(await personal('outsider')).toBeNull();
    expect(await openings('musician')).toBeNull();
    const request = { ...target, type: 'request', version: 3 } as const;
    const sends = await Promise.all([schedule(request), schedule(request)]);
    expect(sends.toSorted()).toEqual(['conflict', 'ok']);
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ to: 'max@example.com', reminder: false, locale: 'fr' });
    const failed = await detail(target.id);
    expect(failed?.team?.positions[0]).toMatchObject({
      status: 'pending',
      delivery: 'failed',
      canRetry: true,
    });
    const inbox = await personal();
    expect(inbox?.duties[0]?.serviceId).toBe(serviceId);
    expect(inbox?.duties[0]?.times.map((slot) => slot.time)).toEqual(['19:30', '08:15', '11:00']);
    expect(JSON.stringify(inbox)).not.toMatch(
      /Palm Sunday|Private notes|Choir|Peace|John 12|Max|@example|Baptism/u,
    );
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('ok');
    expect(deliveries[1]).toEqual(deliveries[0]);
    expect(await schedule({ ...target, type: 'retry', version: 5 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'remind', version: 5 })).toBe('ok');
    expect(deliveries[2]?.idempotencyKey).not.toBe(deliveries[0]?.idempotencyKey);
    expect(await schedule({ ...target, type: 'remind', version: 6 })).toBe('conflict');
    const updated = await personal();
    expect(updated?.duties[0]?.remindedAt).toBeTruthy();
    const reply = {
      type: 'respond',
      id: target.id,
      requestId: inbox?.duties[0]?.requestId ?? '',
      response: 'declined',
    } as const;
    expect(await schedule(reply)).toBe('conflict');
    expect(await schedule(reply, 'musician')).toBe('ok');
    expect(await schedule({ ...target, type: 'remind', version: 7 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'assign', version: 7, userId: 'editor' })).toBe('ok');
    expect(await schedule({ ...reply, response: 'accepted' }, 'musician')).toBe('conflict');
    expect(await personal()).toStrictEqual({
      availability: {
        version: expect.any(String),
        timezone: 'America/New_York',
        sharing: false,
        teams: [],
        links: [],
        blocks: [],
        preferences: { monthly: null, times: [], weeks: [], limits: [] },
      },
      page: 0,
      hasNext: false,
      calendarGeneration: null,
      duties: [],
      dates: [],
    });
    expect(deliveries).toHaveLength(3);
  });

  const decline = async (date: string, times = plan.times) => {
    const target = await create(date, times);
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const inbox = await personal();
    const requestId = inbox?.duties.find((row) => row.id === target.id)?.requestId ?? '';
    const reply = { type: 'respond', id: target.id, requestId, response: 'declined' } as const;
    expect(await schedule(reply, 'musician')).toBe('ok');
    return { ...target, requestId };
  };

  test('prioritizes the next active service and limits staffing actions to current grants', async () => {
    const cancelled = { ...plan, id: crypto.randomUUID(), date: '2031-02-23' };
    expect(await store.save({ type: 'plan', plan: cancelled })).toBe('ok');
    expect(
      await store.save({ type: 'cancel', id: cancelled.id, version: 1, cancelled: true }),
    ).toBe('ok');
    const target = await create('2031-03-02');
    const { id, positionId } = target;
    const assigned = await readAsCoordinator(upcoming);
    expect(assigned?.plans).toMatchObject([
      {
        id,
        nextService: {
          venue: plan.venue,
          staffing: { vacancies: [], requests: { count: 1, positionId } },
        },
      },
      { id: cancelled.id, cancelled: true },
    ]);
    expect(assigned?.plans[1]).not.toHaveProperty('nextService');
    expect(JSON.stringify(assigned)).not.toMatch(/musician|Max|membership|requestId/u);
    const limited = await readPlanner({
      ...north,
      coordinatorId: 'editor',
      db: store.db,
      view: upcoming,
      rights: plannerRights({
        'planner.plans': ['read'],
        'planner.drafts': ['read'],
        'planner.scheduling': ['read'],
      }),
    });
    expect(limited?.plans[0]?.coverage).toEqual({ accepted: 0, required: 1 });
    expect(limited?.plans[0]?.nextService?.staffing).toBeUndefined();
    const calendarIndex = await readAsCoordinator({ ...upcoming, layout: 'calendar' });
    expect(calendarIndex?.plans[0]?.id).toBe(cancelled.id);
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const pending = await readAsCoordinator(upcoming);
    expect(pending?.plans[0]?.nextService?.staffing).toBeUndefined();
    const schedulePage = await personal();
    const requestId = schedulePage?.duties[0]?.requestId ?? '';
    expect(
      await schedule(
        { type: 'respond', id, requestId, response: 'declined', reason: 'Private' },
        'musician',
      ),
    ).toBe('ok');
    const declined = await readAsCoordinator(upcoming);
    expect(declined?.plans[0]?.nextService?.staffing).toMatchObject({
      vacancies: [{ id: positionId, name: 'Piano', serviceId }],
    });
    expect(JSON.stringify(declined)).not.toMatch(/Private|musician|Max|requestId/u);
    const published = await store.read(upcoming, reader);
    expect(published?.plans).toEqual([]);
  });

  const expectReopened = async (edit: Partial<PlanEdit>) => {
    const date = '2031-03-02';
    const { id, positionId } = await decline(date);
    const changed = { ...plan, id, date, version: 5, ...edit };
    expect(await store.save({ type: 'plan', plan: changed })).toBe('ok');
    expect(await personal()).toMatchObject({ duties: [] });
    const draft = await detail(id);
    expect(draft?.team?.positions).toMatchObject([
      { id: positionId, serviceId, status: 'open', volunteer: undefined, delivery: undefined },
    ]);
  };

  for (const [field, edit] of Object.entries({
    date: { date: '2031-03-09' },
    venue: { venue: 'Chapel' },
    timezone: { timezone: 'UTC' },
    duration: {
      times: plan.times.map((slot) => (slot.id === serviceId ? { ...slot, minutes: 90 } : slot)),
    },
    rehearsal: {
      times: plan.times.map((slot) =>
        slot.kind === 'rehearsal' ? { ...slot, time: '20:00' } : slot,
      ),
    },
  })) {
    test(`reopens a declined position when the ${field} changes`, async () => {
      await expectReopened(edit);
    });
  }

  test('keeps declines for unrelated edits and changes to other plans', async () => {
    const date = '2031-03-02';
    const { id, requestId } = await decline(date);
    const times = plan.times.map((slot) =>
      slot.id === serviceId ? { ...slot, label: 'New label', minutes: 60 } : slot,
    );
    const renamed = { ...plan, id, date, version: 5, title: 'New title', times };
    expect(await store.save({ type: 'plan', plan: renamed })).toBe('ok');
    const other = await decline('2031-03-09');
    const moved = { ...plan, id: other.id, date: '2031-03-16', version: 5 };
    expect(await store.save({ type: 'plan', plan: moved })).toBe('ok');
    expect(await personal()).toMatchObject({ duties: [{ id, requestId, status: 'declined' }] });
  });

  test('flags overlapping rehearsals across plans and clears conflicts after cancellation', async () => {
    const first = await create('2031-03-02');
    const draft = await reviewWarnings(first.id);
    const times = plan.times.map((slot) =>
      slot.kind === 'rehearsal' ? { ...slot, dayOffset: -11, time: '20:15' } : slot,
    );
    const second = await create('2031-03-09', times);
    expect(await draft.status()).toMatchObject({ changed: true });
    expect(await draft.send({ ...first, type: 'request', version: 3 })).toBe('conflict');
    expect(
      await schedule({ type: 'availability', date: '2031-02-26', unavailable: true }, 'musician'),
    ).toBe('ok');
    const firstReview = await reviewWarnings(first.id);
    const secondReview = await reviewWarnings(second.id);
    expect(await firstReview.send({ ...first, type: 'request', version: 3 })).toBe('ok');
    expect(await secondReview.send({ ...second, type: 'request', version: 3 })).toBe('ok');
    const duties = await personal();
    expect(duties?.duties.map((row) => [row.overlap, row.unavailable])).toEqual([
      [true, true],
      [true, true],
    ]);
    const active = await detail(first.id);
    expect(active?.team?.positions[0]).toMatchObject({ overlap: true, unavailable: true });
    const unfilled = await openings();
    expect(unfilled?.map((row) => row.planId)).toEqual([first.id, second.id]);
    expect(await store.save({ type: 'cancel', id: second.id, version: 4, cancelled: true })).toBe(
      'ok',
    );
    expect(await schedule({ ...second, type: 'retry', version: 5 })).toBe('conflict');
    expect(
      await schedule(
        {
          type: 'respond',
          id: second.id,
          requestId: duties?.duties[1]?.requestId ?? '',
          response: 'accepted',
        },
        'musician',
      ),
    ).toBe('conflict');
    expect(
      await schedule({ type: 'availability', date: '2031-02-26', unavailable: false }, 'musician'),
    ).toBe('ok');
    const refreshed = await detail(first.id);
    expect(refreshed?.team?.positions[0]).toMatchObject({ overlap: false, unavailable: false });
  });

  async function expectReviewerCredit(id: string) {
    const readOnly = await store.read({ ...upcoming, plan: id }, reviewer);
    expect(readOnly?.active?.order.items[0]?.leader).toBe('Max');
    expect(readOnly?.active?.order.items[0]).not.toHaveProperty('positionId');
    expect(readOnly?.leaders).toBeUndefined();
    expect(readOnly?.team).toBeUndefined();
  }

  test('freezes accepted leaders at publication and copies only remapped requirements', async () => {
    const target = await create('2031-03-02');
    const { id, positionId } = target;
    const item = { ...baptism(serviceId), positionId, leader: 'Forged' };
    const order = { items: [item], targetMinutes: null };
    expect(
      await store.save({
        type: 'order',
        id,
        version: 3,
        order: { ...order, items: [{ ...item, serviceIds: null }] },
      }),
    ).toBe('invalid_order');
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    expect(await schedule({ ...target, type: 'request', version: 4 })).toBe('ok');
    const inbox = await personal();
    expect(
      await schedule(
        { type: 'respond', id, requestId: inbox?.duties[0]?.requestId ?? '', response: 'accepted' },
        'musician',
      ),
    ).toBe('ok');
    expect(await openings()).toEqual([]);
    const publisher = { id: 'editor', name: 'Sam' };
    const review = await readPlanner({
      db: store.db,
      ...north,
      view: { ...upcoming, plan: id },
    });
    expect(review?.active?.order.items[0]?.leader).toBe('Max');
    expect(review?.leaders?.[0]?.leader).toBe('Piano');
    await expectReviewerCredit(id);
    expect(
      await store.save({ type: 'plan', plan: { ...plan, id, date: '2031-04-04', version: 6 } }),
    ).toBe('review_schedule');
    const approveLeader = async (name: string) =>
      await changePlanner({
        db: store.db,
        ...north,
        publisher,
        change: { type: 'publish', id, version: 6, serviceTypeVersion: 1, reviewedLeaders: [name] },
      });
    expect(await approveLeader('Stale name')).toBe('conflict');
    expect(await approveLeader('Max')).toBe('ok');
    const copy = crypto.randomUUID();
    expect(
      await store.save({ type: 'copy', id, version: 7, date: '2031-03-09', newId: copy }),
    ).toBe('ok');
    expect(await store.save({ type: 'saveTemplate', name: 'Sunday', id, version: 7 })).toBe('ok');
    const templates = await store.read('templates');
    const reused = crypto.randomUUID();
    expect(
      await store.save({
        type: 'useTemplate',
        id: templates?.templates?.[0]?.id ?? '',
        date: '2031-03-16',
        newId: reused,
      }),
    ).toBe('ok');
    await Promise.all(
      [copy, reused].map(async (newId) => {
        const snapshot = await detail(newId);
        const slot = snapshot?.team?.positions[0];
        expect(slot).toMatchObject({ name: 'Piano', status: 'open' });
        expect(slot?.id).not.toBe(positionId);
        expect(slot?.serviceId).not.toBe(serviceId);
        expect(snapshot?.active?.order.items[0]).toMatchObject({
          positionId: slot?.id,
          serviceIds: [slot?.serviceId],
          leader: 'Piano',
        });
      }),
    );
    expect(deliveries).toHaveLength(1);
    expect(await schedule({ ...target, type: 'assign', version: 7, userId: null })).toBe('ok');
    const draft = await detail(id);
    const published = await store.read({ ...upcoming, plan: id }, reader);
    expect(draft?.active?.order.items[0]?.leader).toBe('Piano');
    expect(published?.active?.order.items[0]?.leader).toBe('Max');
    expect(JSON.stringify(published)).not.toMatch(/positionId|musician|requestId|volunteers/u);
  });

  const grant = async (permissions: Record<string, string[]>) => {
    await store.db.$client.query("UPDATE church_role SET permission=$1 WHERE id='read'", [
      JSON.stringify(permissions),
    ]);
  };

  test('requires Songs and scheduling for new direct credits and keeps existing links on edits', async () => {
    const { id } = plan;
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
    const coordinator = { ...north, coordinatorId: 'musician' };
    const scope = { ...coordinator, songs: musician };
    const scheduling = {
      'planner.plans': ['read'],
      'planner.drafts': ['read'],
      'planner.scheduling': ['read', 'write'],
    };
    await grant({ ...scheduling, 'songs.library': ['read'] });
    const song = { ...baptism(serviceId), kind: 'song' as const, memberId: 'editor' };
    const order = { items: [song], targetMinutes: null };
    const add = { type: 'order', id, version: 1, order } as const;
    expect(await store.save(add, coordinator)).toBe('invalid_order');
    const mismatched = { ...coordinator, songs: library };
    expect(await store.save(add, mismatched)).toBe('invalid_order');
    expect(await store.save(add, scope)).toBe('ok');

    const change = {
      ...add,
      version: 2,
      order: { ...order, items: [{ ...song, memberId: 'musician' }] },
    };
    await grant({
      'planner.plans': ['read'],
      'planner.drafts': ['read'],
      'songs.library': ['read'],
    });
    expect(await store.save(change, scope)).toBe('invalid_order');
    await grant(scheduling);
    expect(await store.save(change, coordinator)).toBe('invalid_order');
    expect(await store.save(change, scope)).toBe('invalid_order');
    const edit = { ...order, items: [{ ...song, cue: 'Wait', leader: 'Forged name' }] };
    expect(await store.save({ ...change, order: edit }, coordinator)).toBe('ok');
    const saved = await detail(id);
    expect(saved?.active?.order.items[0]).toMatchObject({
      memberId: 'editor',
      leader: 'Sam',
      cue: 'Wait',
    });
    await grant({ 'planner.plans': ['read'] });
  });

  test('rechecks coordinator and recipient grants before retrying an in-app request', async () => {
    const target = await create('2031-03-02');
    const plans = { 'planner.plans': ['read'], 'planner.drafts': ['read'] };
    await grant(plans);
    const request = { ...target, type: 'request', version: 3 } as const;
    expect(await schedule(request, 'musician')).toBe('unavailable');
    expect(await openings('musician')).toBeNull();
    await grant({ ...plans, 'planner.scheduling': ['read', 'write'] });
    expect(await schedule(request, 'musician')).toBe('unavailable');
    await grant({
      ...plans,
      'planner.scheduling': ['read'],
      'planner.requests': ['write'],
    });
    expect(await schedule(request, 'musician')).toBe('ok');
    const retry = { ...target, type: 'retry', version: 4 } as const;
    await grant(plans);
    expect(await schedule(retry, 'musician')).toBe('unavailable');
    await grant({});
    expect(await schedule(retry)).toBe('conflict');
    expect(await personal()).toBeNull();
    expect(deliveries).toHaveLength(1);
    await grant({ 'planner.plans': ['read'] });
  });

  async function changePayload(field: 'verified address' | 'schedule URL') {
    const target = await create('2031-03-02');
    let link = 'https://example.org/north/planner/my-schedule';
    const { attempts, accepted, send: deliver } = ambiguousProvider();
    const send = async (change: ScheduleChange) =>
      await changeSchedule({
        db: store.db,
        ...north,
        locale: 'en',
        reviewedWarnings: [{ id: target.positionId, overlap: false, unavailable: false }],
        change,
        renderEmail: async ({ reminder }) =>
          await Promise.resolve({
            from: 'church@example.org',
            subject: reminder ? 'Reminder' : 'Request',
            text: link,
          }),
        dispatch: deliver,
      });
    const position = async () => {
      const current = await detail(target.id);
      return current?.team?.positions[0];
    };
    expect(await send({ ...target, type: 'request', version: 3 })).toBe('ok');
    const [original] = accepted.keys();
    expect(attempts).toEqual([original, original, original]);
    const before = await position();
    expect(before).toMatchObject({ delivery: 'failed', canRetry: true });
    const deadline = Date.parse(before?.lastSent ?? '') + 86_400_000;
    if (field === 'verified address') {
      await store.db.$client.query(
        `UPDATE "user" SET email = 'new@example.com' WHERE id = 'musician'`,
      );
    } else {
      link = 'https://example.org/renamed/planner/my-schedule';
    }

    let now = deadline - 3_600_001;
    const clock = mock.method(Date, 'now', () => now);
    try {
      expect(await send({ ...target, type: 'retry', version: 4 })).toBe('conflict');
      expect(await position()).toMatchObject({
        delivery: 'superseded',
        canRetry: false,
        canRemind: false,
        lastSent: before?.lastSent,
        retryAt: new Date(deadline).toISOString(),
      });
      expect(await send({ ...target, type: 'retry', version: 5 })).toBe('conflict');
      expect(attempts).toHaveLength(3);
      const reminder = { ...target, type: 'remind', version: 5 } as const;
      now = deadline - 1;
      expect(await send(reminder)).toBe('conflict');
      now = deadline;
      expect(await send(reminder)).toBe('ok');
      expect(attempts).toHaveLength(4);
      expect(accepted.size).toBe(2);
      expect(attempts[3]).not.toBe(original);
      expect(accepted.get(attempts[3] ?? '')).toContain(link);
      expect(accepted.get(attempts[3] ?? '')).toContain(
        field === 'verified address' ? 'new@example.com' : 'max@example.com',
      );
      expect(await position()).toMatchObject({ delivery: 'sent', reminder: true });
    } finally {
      clock.mock.restore();
    }
  }

  test('retires an ambiguous delivery after the verified address changes', async () => {
    await changePayload('verified address');
  });

  test('retires an ambiguous delivery after the schedule URL changes', async () => {
    await changePayload('schedule URL');
  });

  test('keeps a legacy delivery in app until a fresh reminder is due', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await store.db.$client.query('UPDATE planner_delivery SET payload_digest = NULL');
    const draft = await detail(target.id);
    expect(draft?.team?.positions[0]).toMatchObject({ canRetry: false, canRemind: false });
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('conflict');
    expect(deliveries).toHaveLength(1);
    await store.db.$client.query(
      "UPDATE planner_delivery SET created_at=now()-interval '25 hours'",
    );
    expect(await schedule({ ...target, type: 'remind', version: 4 })).toBe('ok');
    expect(deliveries[1]?.idempotencyKey).not.toBe(deliveries[0]?.idempotencyKey);
  });

  test('recovers interrupted sends with the saved key and expires old retries', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await store.db.$client.query("UPDATE planner_delivery SET outcome='sending'");
    const retry = { ...target, type: 'retry', version: 4 } as const;
    expect(await schedule(retry)).toBe('conflict');
    await store.db.$client.query(
      "UPDATE planner_delivery SET created_at=now()-interval '3 minutes'",
    );
    expect(await schedule(retry)).toBe('ok');
    expect(deliveries[0]).toEqual(deliveries[1]);
    await store.db.$client.query(
      `UPDATE planner_delivery SET outcome='failed',
        created_at=created_at-interval '25 hours', retried_at=retried_at-interval '25 hours'`,
    );
    expect(await schedule({ ...retry, version: 5 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'remind', version: 5 })).toBe('ok');
    expect(deliveries[2]?.idempotencyKey).not.toBe(deliveries[0]?.idempotencyKey);
  });

  async function failedReminder() {
    const target = await create('2031-03-02');
    const send = async (change: ScheduleChange) =>
      await changeSchedule({
        db: store.db,
        churchId: 'north',
        userId: 'editor',
        locale: 'fr',
        reviewedWarnings: [{ id: target.positionId, overlap: false, unavailable: false }],
        change,
        dispatch: async (message) => {
          deliveries.push(message);
          return await Promise.resolve(message.reminder ? 'failed' : 'sent');
        },
      });
    expect(await send({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(await send({ ...target, type: 'remind', version: 4 })).toBe('ok');
    return { target, send };
  }

  test('keeps the reminder deadline when an unverified address blocks a retry', async () => {
    const { target, send } = await failedReminder();
    const draft = await detail(target.id);
    const lastSent = draft?.team?.positions[0]?.lastSent;
    const deadline = Date.parse(lastSent ?? '') + 86_400_000;
    await store.db.$client.query(`
      UPDATE "user" SET email = 'new@example.com', email_verified = false WHERE id = 'musician'
    `);
    let now = deadline - 2 * 3_600_000;
    const clock = mock.method(Date, 'now', () => now);
    try {
      expect(await send({ ...target, type: 'retry', version: 5 })).toBe('ok');
      expect(deliveries).toHaveLength(2);
      const blocked = await detail(target.id);
      expect(blocked?.team?.positions[0]).toMatchObject({
        delivery: 'unverified',
        lastSent,
        canRemind: false,
      });
      expect(await personal()).toMatchObject({ duties: [{ remindedAt: lastSent }] });
      await store.db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      const reminder = { ...target, type: 'remind', version: 6 } as const;
      now = deadline - 1;
      expect(await send(reminder)).toBe('conflict');
      now = deadline;
      expect(await send(reminder)).toBe('ok');
      expect(deliveries[2]).toMatchObject({ to: 'new@example.com', reminder: true });
    } finally {
      clock.mock.restore();
    }
  });

  test('keeps the last attempted retry time when email is disabled', async () => {
    const { target, send } = await failedReminder();
    expect(await send({ ...target, type: 'retry', version: 5 })).toBe('ok');
    const draft = await detail(target.id);
    const lastSent = draft?.team?.positions[0]?.lastSent;
    const result = await changeSchedule({
      db: store.db,
      ...north,
      locale: 'fr',
      change: { ...target, type: 'retry', version: 6 },
      reviewedWarnings: draft?.team?.positions,
      dispatch: async () => await Promise.resolve('unconfigured' as const),
    });
    expect(result).toBe('ok');
    const blocked = await detail(target.id);
    expect(blocked?.team?.positions[0]).toMatchObject({ delivery: 'unconfigured', lastSent });
    expect(await personal()).toMatchObject({ duties: [{ remindedAt: lastSent }] });
  });

  test('times the reminder cooldown from the retry without extending the retry window', async () => {
    const { target, send } = await failedReminder();
    const hour = 3_600_000;
    const bookedAt = Date.now();
    const retriedAt = bookedAt + 22 * hour;
    let now = retriedAt;
    const clock = mock.method(Date, 'now', () => now);
    try {
      expect(await send({ ...target, type: 'retry', version: 5 })).toBe('ok');
      now = bookedAt + 23 * hour;
      expect(await send({ ...target, type: 'retry', version: 6 })).toBe('conflict');

      now = bookedAt + 24 * hour;
      const lastSent = new Date(retriedAt).toISOString();
      const draft = await detail(target.id);
      expect(draft?.team?.positions[0]).toMatchObject({
        delivery: 'failed',
        lastSent,
        canRetry: false,
        canRemind: false,
      });
      expect(await personal()).toMatchObject({ duties: [{ remindedAt: lastSent }] });
      const reminder = { ...target, type: 'remind', version: 6 } as const;
      expect(await send(reminder)).toBe('conflict');
      now = retriedAt + 24 * hour;
      expect(await send(reminder)).toBe('ok');
    } finally {
      clock.mock.restore();
    }
  });

  const calendar = async (operation: string, userId = 'musician') =>
    await changeCalendar({
      db: store.db,
      churchId: 'north',
      userId,
      operation,
      locale: 'fr',
    });
  const accept = async (id: string) => {
    const inbox = await personal();
    const duty = inbox?.duties.find((row) => row.id === id && row.status === 'pending');
    expect(
      await schedule(
        { type: 'respond', id, requestId: duty?.requestId ?? '', response: 'accepted' },
        'musician',
      ),
    ).toBe('ok');
  };

  const previewMove = async (edit: PlanEdit) => await reviewMove(store, edit);
  const scheduleNotices = async (id: string) => {
    const result = await readCommunications({ db: store.db, ...reader, locale: 'en' });
    return result?.inbox.filter((item) => item.planId === id);
  };

  test.describe('Rescheduling', () => {
    test('keeps confirmations and calendar identities across the fall clock change without publishing', async () => {
      const { db } = store;
      const target = await create('2031-03-02');
      const { id } = target;
      const link = (await calendar('generate')) ?? '';
      expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
      await accept(id);
      const previousSchedule = await personal();
      const old = previousSchedule?.duties[0];
      const previousCalendar = await readCalendar(db, link);
      const events = previousCalendar?.events;
      const publisher = { id: 'editor', name: 'Sam' };
      const publishPlan = async (version: number) =>
        await changePlanner({
          db,
          ...north,
          publisher,
          change: { type: 'publish', id, version, serviceTypeVersion: 1 },
        });
      expect(await publishPlan(5)).toBe('ok');
      const member = async () => await store.read({ ...upcoming, plan: id }, reader);
      const published = await member();
      const edit = {
        ...plan,
        id,
        version: 6,
        date: '2031-11-02',
        venue: 'Chapel',
        times: plan.times.map((slot) =>
          slot.id === serviceId ? { ...slot, time: '01:30', minutes: 90 } : slot,
        ),
      };
      expect(await store.save({ type: 'plan', plan: edit })).toBe('review_schedule');
      const review = await previewMove(edit);
      expect(review.positions).toMatchObject([
        {
          status: 'accepted',
          volunteer: 'Max',
          blocked: false,
          proposed: { overlap: false, unavailable: false },
        },
      ]);
      expect(JSON.stringify(review)).not.toMatch(/membership|Private notes|@example/u);
      expect(await readCalendar(db, link)).toEqual({ locale: 'fr', events });
      const change = {
        type: 'plan',
        plan: edit,
        review: { token: review.token, reconfirm: false },
      } as const;
      expect(await store.save(change)).toBe('ok');
      expect(await store.save(change)).toBe('conflict');
      expect(await member()).toEqual(published);
      const afterMove = await personal();
      const current = afterMove?.duties[0];
      expect(current).toMatchObject({ status: 'accepted', venue: 'Chapel', date: edit.date });
      expect(current?.requestId).not.toBe(old?.requestId);
      expect(
        await schedule({ type: 'withdraw', id, requestId: old?.requestId ?? '' }, 'musician'),
      ).toBe('conflict');
      const movedCalendar = await readCalendar(db, link);
      expect(movedCalendar?.events).toMatchObject([
        { uid: events?.[0]?.uid, sequence: 7, venue: 'Chapel' },
        { uid: events?.[1]?.uid, start: Date.parse('2031-11-02T06:30Z'), minutes: 90, sequence: 7 },
      ]);
      expect(await scheduleNotices(id)).toMatchObject([
        {
          kind: 'rescheduled',
          team: 'Piano',
          venue: 'Chapel',
          duties: expect.arrayContaining([
            expect.objectContaining({ kind: 'service', minutes: 90 }),
          ]),
        },
      ]);
      const rows = await db.$client.query(
        'SELECT assignments FROM planner_reschedule WHERE plan_id=$1',
        [id],
      );
      expect(rows.rows).toMatchObject([
        {
          assignments: [
            {
              id: target.positionId,
              status: 'accepted',
              respondedAt: expect.any(String),
              requestId: old?.requestId,
              nextRequestId: current?.requestId,
              nextStatus: 'accepted',
            },
          ],
        },
      ]);
      expect(await publishPlan(7)).toBe('ok');
      const republished = await member();
      expect(republished?.active).toMatchObject({ date: edit.date, venue: 'Chapel' });
    });

    test('rolls back the move, calendar revision and reply when the history insert conflicts', async () => {
      const target = await create('2031-03-02');
      const { id } = target;
      const { db } = store;
      expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
      await accept(id);
      const link = (await calendar('generate')) ?? '';
      const before = await personal();
      const feed = await readCalendar(db, link);
      const edit = { ...plan, id, version: 5, date: '2031-03-09' };
      const { token } = await previewMove(edit);
      await db.$client.query(
        `INSERT INTO planner_reschedule
        (church_id,plan_id,version,actor_id,"before","after",assignments)
        VALUES ('north',$1,6,'editor','{}','{}','[]')`,
        [id],
      );
      expect(
        await store.save({ type: 'plan', plan: edit, review: { token, reconfirm: true } }),
      ).toBe('conflict');
      expect(await readCalendar(db, link)).toEqual(feed);
      expect(await personal()).toEqual(before);
      const savedDraft = await detail(id);
      expect(savedDraft?.active).toMatchObject({ version: 5, date: '2031-03-02' });
      expect(await scheduleNotices(id)).toEqual([]);
    });

    test('rechecks conflicts and access before renewing an invitation across time zones', async () => {
      const target = await create('2031-03-02');
      const { id } = target;
      expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
      const old = await personal();
      const scope = { ...north, db: store.db };
      const edit = { ...plan, id, version: 4, date: '2031-03-09', timezone: 'America/Chicago' };
      const gap = {
        ...edit,
        times: plan.times.map((slot) =>
          slot.id === serviceId ? { ...slot, time: '02:30' } : slot,
        ),
      };
      expect(await previewReschedule({ ...scope, plan: gap })).toBe('invalid_time');
      expect(await previewReschedule({ ...scope, ...south, plan: edit })).toBe('conflict');
      expect(await previewReschedule({ ...scope, ...reader, plan: edit })).toBe('unavailable');
      expect(await previewReschedule({ ...scope, userId: 'musician', plan: edit })).toBe(
        'unavailable',
      );
      const limited = { ...north, rights: { ...admin, canSendRequests: false } };
      expect(await previewReschedule({ ...scope, ...limited, plan: edit })).toBe(
        'reschedule_access',
      );
      const initial = await previewMove(edit);
      const change = {
        type: 'plan',
        plan: edit,
        review: { token: initial.token, reconfirm: false },
      } as const;
      expect(await store.save(change, limited)).toBe('reschedule_access');
      expect(await store.save({ ...change, plan: { ...edit, venue: 'Elsewhere' } })).toBe(
        'conflict',
      );
      expect(
        await schedule({ type: 'availability', date: '2031-03-05', unavailable: true }, 'musician'),
      ).toBe('ok');
      await create(
        edit.date,
        plan.times.map((slot) => (slot.id === serviceId ? { ...slot, time: '12:00' } : slot)),
      );
      expect(await store.save(change)).toBe('conflict');
      const unchanged = await personal();
      expect(unchanged?.duties).toEqual(old?.duties);
      const updated = await previewMove(edit);
      expect(updated.positions).toMatchObject([
        {
          existing: { unavailable: false, overlap: false },
          proposed: { unavailable: true, overlap: true },
        },
      ]);
      expect(
        await store.save({ ...change, review: { token: updated.token, reconfirm: false } }),
      ).toBe('ok');
      const afterChange = await personal();
      const duty = afterChange?.duties[0];
      expect(duty).toMatchObject({ status: 'pending', timezone: edit.timezone, unavailable: true });
      expect(await scheduleNotices(id)).toMatchObject([{ kind: 'reconfirm' }]);
      expect(
        await schedule(
          { type: 'respond', id, requestId: old?.duties[0]?.requestId ?? '', response: 'accepted' },
          'musician',
        ),
      ).toBe('conflict');
      await accept(id);
      expect(await scheduleNotices(id)).toEqual([]);
    });

    test('keeps the early reply and renews only the moved start for a volunteer serving twice', async () => {
      const date = '2031-03-02';
      const target = await create(date);
      const { id } = target;
      expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
      await accept(id);
      const early = plan.times[1]?.id;
      const position = crypto.randomUUID();
      const request = crypto.randomUUID();
      await store.db.$client.query(
        `INSERT INTO planner_position
        (church_id,plan_id,id,name,service_id,user_id,membership,status,responded_at,request_id)
        SELECT church_id,plan_id,$1,'Leader',$2,user_id,membership,status,responded_at,$3
        FROM planner_position WHERE id=$4`,
        [position, early, request, target.positionId],
      );
      const move = (time: string) => ({
        ...plan,
        id,
        date,
        version: 5,
        times: plan.times.map((slot) => (slot.id === serviceId ? { ...slot, time } : slot)),
      });
      const overlap = await previewMove(move('09:30'));
      expect(overlap.positions).toMatchObject([{ proposed: { overlap: true } }]);
      expect(overlap.unchanged).toMatchObject([{ proposed: { overlap: true } }]);
      const edit = move('11:30');
      const review = await previewMove(edit);
      expect(review.positions).toMatchObject([
        {
          id: target.positionId,
          after: expect.arrayContaining([serviceId]),
          blocked: false,
        },
      ]);
      expect(review.unchanged).toMatchObject([
        {
          id: position,
          name: 'Leader',
          volunteer: 'Max',
          status: 'accepted',
          before: expect.arrayContaining([early]),
          proposed: { overlap: false },
        },
      ]);
      expect(JSON.stringify(review)).not.toMatch(/membership|Private notes|@example/u);
      expect(JSON.stringify(review)).not.toContain(request);
      expect(await scheduleNotices(id)).toEqual([]);
      expect(
        await store.save({
          type: 'plan',
          plan: edit,
          review: { token: review.token, reconfirm: true },
        }),
      ).toBe('ok');
      const result = await personal();
      expect(result?.duties.find((row) => row.name === 'Leader')).toMatchObject({
        status: 'accepted',
        requestId: request,
      });
      expect(await scheduleNotices(id)).toMatchObject([
        {
          kind: 'reconfirm',
          team: 'Piano',
          duties: expect.arrayContaining([
            expect.objectContaining({
              start: '2031-03-02 · 11:30 America/New_York',
            }),
          ]),
        },
      ]);
    });

    test('reconfirms only affected positions and replaces stale reminders', async () => {
      const target = await create('2031-03-02');
      const { id } = target;
      const { db } = store;
      expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
      await accept(id);
      const link = (await calendar('generate')) ?? '';
      const other = crypto.randomUUID();
      const oldRequest = crypto.randomUUID();
      const call = plan.times.find((time) => time.kind === 'rehearsal');
      await db.$client.query(
        `INSERT INTO planner_position
        (church_id,plan_id,id,name,service_id,user_id,membership,status,responded_at,request_id,attendance)
        SELECT church_id,plan_id,$1,'Leader',$2,user_id,membership,status,responded_at,$3,$4
        FROM planner_position WHERE id=$5`,
        [
          other,
          plan.times[1]?.id,
          oldRequest,
          JSON.stringify({ [call?.id ?? '']: false }),
          target.positionId,
        ],
      );
      const rule = {
        teamId: '',
        version: 0,
        service: 0,
        rehearsal: 60,
        gap: 0,
        requestText: '',
        reminderText: '',
        messageText: '',
      };
      expect(await changeCommunications({ ...north, db, change: { type: 'rule', rule } })).toBe(
        'ok',
      );
      await scheduleNotifications({ db, now: Date.parse('2031-02-27T00:00:00Z') });
      expect(await scheduleNotices(id)).toContainEqual(
        expect.objectContaining({ kind: 'rehearsal' }),
      );
      const edit = {
        ...plan,
        id,
        date: '2031-03-02',
        version: 5,
        times: plan.times.map((slot) => (slot.id === call?.id ? { ...slot, time: '21:30' } : slot)),
      };
      const review = await previewMove(edit);
      expect(review.positions.map((row) => row.id)).toEqual([target.positionId]);
      expect(review.unchanged).toMatchObject([{ id: other, status: 'accepted' }]);
      expect(review.unchanged[0]?.after).not.toContain(call?.id);
      expect(
        await store.save({
          type: 'plan',
          plan: edit,
          review: { token: review.token, reconfirm: true },
        }),
      ).toBe('ok');
      const reconfirmed = await personal();
      expect(reconfirmed?.duties).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'Leader', status: 'accepted', requestId: oldRequest }),
          expect.objectContaining({ name: 'Piano', status: 'pending' }),
        ]),
      );
      const remaining = await readCalendar(db, link);
      expect(remaining?.events).toMatchObject([{ positions: ['Leader'] }]);
      expect(await scheduleNotices(id)).toMatchObject([{ kind: 'reconfirm' }]);
      const now = Date.parse('2031-02-27T02:00:00Z');
      await scheduleNotifications({ db, now });
      await scheduleNotifications({ db, now });
      const scheduled = await scheduleNotices(id);
      expect(scheduled?.filter((item) => item.kind === 'rehearsal')).toMatchObject([
        { dates: ['2031-02-26 · 21:30 America/New_York'] },
      ]);
      await accept(id);
      const acceptedFeed = await readCalendar(db, link);
      expect(acceptedFeed?.events).toHaveLength(3);
      await db.$client.query('DELETE FROM planner_communication_rule');
    });

    test('keeps unsent assignments private and ignores changes outside a volunteer’s duties', async () => {
      const target = await create('2031-03-02');
      const { id } = target;
      const edit = { ...plan, id, version: 3, date: '2031-03-09' };
      const review = await previewMove(edit);
      expect(review.positions).toMatchObject([{ status: 'assigned' }]);
      expect(
        await store.save({
          type: 'plan',
          plan: edit,
          review: { token: review.token, reconfirm: true },
        }),
      ).toBe('ok');
      expect(await personal()).toMatchObject({ duties: [] });
      expect(await scheduleNotices(id)).toEqual([]);
      expect(await schedule({ ...target, type: 'request', version: 4 })).toBe('ok');
      const before = await personal();
      const times = edit.times.map((slot) =>
        slot.id === plan.times[1]?.id ? { ...slot, time: '10:00' } : slot,
      );
      expect(await store.save({ type: 'plan', plan: { ...edit, version: 5, times } })).toBe('ok');
      expect(await personal()).toEqual(before);
      const moved = { ...edit, version: 6, venue: 'Hall', times };
      const current = await previewMove(moved);
      await accept(id);
      expect(
        await store.save({
          type: 'plan',
          plan: moved,
          review: { token: current.token, reconfirm: true },
        }),
      ).toBe('conflict');
      const afterReply = await personal();
      expect(afterReply?.duties[0]).toMatchObject({
        status: 'accepted',
        venue: edit.venue,
      });
    });
  });

  test('converts an old day, edits a weekly block and keeps accepted replies', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(target.id);
    const original = await reviewWarnings(target.id);
    const date = '2031-03-03';
    expect(await schedule({ type: 'availability', date, unavailable: true }, 'musician')).toBe(
      'ok',
    );
    const initial = await personal();
    const version = initial?.availability?.version ?? '';
    const block = {
      id: crypto.randomUUID(),
      from: '2031-02-19',
      through: '2031-02-26',
      repeat: 'weekly',
      timezone: 'America/New_York',
      hours: { start: '20:15', end: '02:00' },
    } as const;
    const save = {
      type: 'settings',
      version,
      edit: { kind: 'block', block, replaceDate: date },
    } as const;
    expect(await schedule(save, 'outsider')).toBe('unavailable');
    expect(await schedule(save, 'editor')).toBe('conflict');
    expect(await schedule(save, 'musician')).toBe('ok');
    expect(await schedule(save, 'musician')).toBe('conflict');
    expect(await original.status()).toMatchObject({ changed: true });
    const after = await personal();
    expect(after).toMatchObject({
      dates: [],
      duties: [{ status: 'accepted', unavailable: true }],
      availability: { blocks: [block] },
    });
    const board = await detail(target.id);
    expect(board?.team?.positions[0]).toMatchObject({ status: 'accepted', unavailable: true });
    expect(JSON.stringify(board)).not.toContain(block.id);
    const edit = {
      kind: 'block',
      block: { ...block, hours: { start: '20:30', end: '23:00' } },
    } as const;
    expect(
      await schedule({ ...save, version: after?.availability?.version ?? '', edit }, 'musician'),
    ).toBe('ok');
    const current = await personal();
    expect(current?.duties[0]).toMatchObject({ status: 'accepted', unavailable: false });
    expect(
      await schedule(
        {
          ...save,
          version: current?.availability?.version ?? '',
          edit: { kind: 'delete', id: block.id },
        },
        'musician',
      ),
    ).toBe('ok');
    expect(await personal()).toMatchObject({ availability: { blocks: [] } });
  });

  test('requires matching household consent, binds confirmation to the partner and honors either withdrawal', async () => {
    const target = await create('2031-03-02');
    const change = async (
      edit: Extract<ScheduleChange, { type: 'household' }>['edit'],
      userId = 'musician',
    ) => await schedule({ type: 'household', edit }, userId);
    const flag = async () => {
      const board = await detail(target.id);
      return board?.team?.positions[0]?.preferences;
    };
    const invite = async (mode: 'together' | 'separate') => {
      expect(await change({ kind: 'invite', mode })).toBe('ok');
      const created = await personal();
      const id = created?.availability?.links[0]?.id ?? '';
      expect(await change({ kind: 'join', id, mode })).toBe('conflict');
      expect(
        await change(
          { kind: 'join', id, mode: mode === 'together' ? 'separate' : 'together' },
          'editor',
        ),
      ).toBe('conflict');
      expect(await change({ kind: 'join', id, mode }, 'editor')).toBe('ok');
      expect(await flag()).toBeUndefined();
      const pending = await personal();
      const confirmation = pending?.availability?.links[0]?.confirmation ?? '';
      const confirm = { kind: 'confirm', id, confirmation } as const;
      expect(await change(confirm, 'editor')).toBe('conflict');
      expect(await change({ ...confirm, confirmation: '0'.repeat(64) })).toBe('conflict');
      expect(await change(confirm)).toBe('ok');
      const partner = await personal('editor');
      expect(partner?.availability?.links).toEqual([{ id, mode, name: 'Max', state: 'linked' }]);
      return id;
    };
    expect(await change({ kind: 'invite', mode: 'together' })).toBe('ok');
    const invitation = await personal();
    const expired = invitation?.availability?.links[0]?.id ?? '';
    await store.db.$client.query(
      "UPDATE planner_household SET expires=now() - interval '1 minute' WHERE id=$1",
      [expired],
    );
    expect(await change({ kind: 'join', id: expired, mode: 'together' }, 'editor')).toBe(
      'conflict',
    );
    expect(await personal()).toMatchObject({ availability: { links: [] } });
    const id = await invite('together');
    expect(await flag()).toEqual(['household_preference']);
    const add = { type: 'position', id: target.id, version: 3, name: 'Sound', serviceId } as const;
    expect(await schedule(add)).toBe('ok');
    const board = await detail(target.id);
    const positionId = board?.team?.positions.find((row) => row.name === 'Sound')?.id ?? '';
    const request = { positionId, id: target.id, version: 4 };
    const people = await candidates(request);
    expect(people?.find((row) => row.userId === 'editor')?.preferences).toBeUndefined();
    expect(JSON.stringify(people)).not.toContain(id);
    expect(
      await schedule({
        ...request,
        type: 'assign',
        userId: 'editor',
        reviewedWarnings: { overlap: false, unavailable: false },
      }),
    ).toBe('ok');
    expect(await flag()).toBeUndefined();
    expect(await change({ kind: 'remove', id }, 'editor')).toBe('ok');
    expect(await change({ kind: 'join', mode: 'together', id }, 'editor')).toBe('conflict');
    const second = await invite('separate');
    expect(await flag()).toEqual(['household_preference']);
    expect(await change({ kind: 'remove', id: second })).toBe('ok');
    expect(await flag()).toBeUndefined();
    await invite('separate');
    await store.db.$client.query(
      "DELETE FROM church_member WHERE id='direct'; INSERT INTO church_member (id,user_id,church_id) VALUES ('rejoined','musician','north')",
    );
    expect(await personal('editor')).toMatchObject({ availability: { links: [] } });
    expect(await personal()).toMatchObject({ availability: { links: [] } });
    await store.db.$client.query("UPDATE church_member SET id='direct' WHERE id='rejoined'");
  });

  test('combines only personal requests and shares generic warnings between opted-in churches until revoked', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const { db } = store;
    await db.$client.query(`
      INSERT INTO church_app (id,church_id,app_id,enabled) VALUES ('s','south','planner',true);
      INSERT INTO church_member (id,user_id,church_id) VALUES ('remote','musician','south');
      INSERT INTO church_role (id,church_id,name,permission) VALUES ('sr','south','member','{"planner.plans":["read"]}');
      INSERT INTO planner_service_type (id,church_id,name,timezone,time,venue)
        VALUES ('type','south','Secret service','UTC','16:00','Hidden venue');
      INSERT INTO planner_plan (church_id,id,service_type_id,date,timezone,title,theme,scripture,notes,venue,times)
        VALUES ('south','remote-plan','type','2031-03-02','UTC','Secret title','','','','Hidden venue',
          '[{"id":"other","kind":"service","dayOffset":0,"time":"16:30"}]');
      INSERT INTO planner_position (church_id,plan_id,id,name,user_id,membership,status,request_id)
        VALUES ('south','remote-plan','remote-role','Private role','musician','["b","remote"]','accepted',gen_random_uuid()),
               ('south','remote-plan','unsent','Unsent','musician','["b","remote"]','assigned',NULL),
               ('south','remote-plan','old','Expired','musician','former','accepted',gen_random_uuid());
    `);
    const combined = async (userId = 'musician') =>
      await readPersonalSchedule({ db, churchId: 'north', userId, combined: true });
    const editSettings = async (
      churchId: string,
      edit: Extract<ScheduleChange, { type: 'settings' }>['edit'],
    ) => {
      const scope = { db, churchId, userId: 'musician' };
      const current = await readPersonalSchedule(scope);
      const version = current?.availability?.version;
      return await changeSchedule({
        ...scope,
        locale: 'en',
        dispatch,
        change: { type: 'settings', version, edit },
      });
    };
    const share = async (churchId: string, enabled: boolean) =>
      await editSettings(churchId, { kind: 'sharing', enabled });
    const agenda = await combined();
    expect(agenda?.combined?.filter((row) => row.kind === 'service')).toMatchObject([
      { church: 'North', status: 'pending', overlap: true },
      { church: 'South', role: 'Private role', status: 'accepted', overlap: true },
    ]);
    expect(JSON.stringify(agenda)).not.toMatch(
      /Hidden venue|Secret title|remote-plan|Expired|Unsent/u,
    );
    expect(await combined('editor')).toMatchObject({ combined: [] });
    expect(await combined('outsider')).toBeNull();
    const flags = async () => {
      const people = await candidates({ ...target, version: 4 });
      return people?.find((row) => row.userId === 'musician');
    };
    const clear = { userId: 'musician', name: 'Max', overlap: false, unavailable: false };
    expect(await flags()).toEqual(clear);
    expect(await share('north', true)).toBe('ok');
    expect(await flags()).toEqual(clear);
    const reviewed = await reviewWarnings(target.id);
    expect(await share('south', true)).toBe('ok');
    expect(await flags()).toEqual({ ...clear, unavailable: true });
    expect(await reviewed.status()).toMatchObject({ changed: true });
    const unfilled = await openings();
    expect(unfilled?.[0]?.position).toMatchObject({ unavailable: true });
    expect(JSON.stringify(await detail(target.id))).not.toMatch(
      /Private role|South|remote-plan|Secret title|remote-role/u,
    );
    expect(await share('south', false)).toBe('ok');
    expect(await flags()).toEqual(clear);
    expect(await share('south', true)).toBe('ok');
    await db.$client.query("UPDATE planner_position SET status='pending' WHERE id='remote-role'");
    expect(await flags()).toEqual(clear);
    // The local Wednesday rehearsal ends at 01:30 UTC on Thursday.
    const block = {
      id: crypto.randomUUID(),
      from: '2031-02-20',
      through: null,
      repeat: 'weekly',
      timezone: 'UTC',
      hours: { start: '01:15', end: '01:30' },
    } as const;
    expect(await editSettings('south', { kind: 'block', block })).toBe('ok');
    expect(await flags()).toEqual({ ...clear, unavailable: true });
    expect(await share('north', false)).toBe('ok');
    expect(await flags()).toEqual(clear);
    expect(await share('north', true)).toBe('ok');
    expect(await editSettings('south', { kind: 'delete', id: block.id })).toBe('ok');
    expect(await flags()).toEqual(clear);
    await db.$client.query(
      "INSERT INTO planner_unavailable VALUES ('south','musician','2031-03-02')",
    );
    expect(await flags()).toEqual({ ...clear, unavailable: true });
    await db.$client.query("UPDATE church_app SET enabled=false WHERE id='s'");
    expect(await flags()).toEqual(clear);
    expect(await combined()).toMatchObject({
      combined: [{ church: 'North' }, { church: 'North' }, { church: 'North' }],
    });
    await db.$client.query(
      "DELETE FROM church_member WHERE id='remote'; UPDATE church_app SET enabled=true WHERE id='s'; INSERT INTO church_member (id,user_id,church_id) VALUES ('back','musician','south')",
    );
    expect(await flags()).toEqual(clear);
    expect(await combined()).toMatchObject({
      combined: [{ church: 'North' }, { church: 'North' }, { church: 'North' }],
    });
    await db.$client.query(`
      DELETE FROM church_member WHERE id='back';
      DELETE FROM church_role WHERE id='sr';
      DELETE FROM church_app WHERE id='s';
      DELETE FROM planner_plan WHERE church_id='south';
      DELETE FROM planner_service_type WHERE church_id='south';
    `);
  });

  test('protects an acceptance across loss and restoration of the volunteer grant', async () => {
    const target = await create('2031-03-02');
    const request = { ...target, type: 'request', version: 3 } as const;
    await grant({});
    const unsent = await reviewWarnings(target.id);
    await grant({ 'planner.plans': ['read'] });
    expect(await unsent.send(request)).toBe('conflict');
    const assigned = await reviewWarnings(target.id);
    expect(await assigned.send(request)).toBe('ok');
    await accept(target.id);
    const accepted = await reviewWarnings(target.id);
    const clear = { ...target, type: 'assign', version: 5, userId: null } as const;
    await grant({});
    try {
      expect(await accepted.status()).toMatchObject({ changed: true });
      expect(await accepted.send(clear)).toBe('conflict');
      const revoked = await reviewWarnings(target.id);
      expect(await revoked.status()).toMatchObject({ changed: false });
      await grant({ 'planner.plans': ['read'] });
      expect(await revoked.status()).toMatchObject({ changed: true });
      expect(await revoked.send(clear)).toBe('conflict');
      expect(await revoked.send({ ...clear, userId: 'editor' })).toBe('conflict');
      expect(await submitSchedule(clear, { userId: 'editor' })).toBe('conflict');
      expect(await personal()).toMatchObject({ duties: [{ status: 'accepted' }] });
      const fresh = await reviewWarnings(target.id);
      expect(await fresh.status()).toMatchObject({ changed: false });
      expect(await fresh.send(clear)).toBe('ok');
    } finally {
      await grant({ 'planner.plans': ['read'] });
    }
  });

  test('preserves the linked request when a coordinator regroups a position', async () => {
    const target = await create('2031-03-02');
    const { id, positionId } = target;
    const item = { ...baptism(serviceId), positionId };
    const order = { items: [item], targetMinutes: null };
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    expect(await schedule({ ...target, type: 'request', version: 4 })).toBe('ok');
    const inbox = await personal();
    const requestId = inbox?.duties[0]?.requestId ?? '';
    const change = { ...target, type: 'regroup', group: '  Worship  ', version: 5 } as const;
    const plans = { 'planner.plans': ['read'], 'planner.drafts': ['read'] };
    await grant(plans);
    expect(await schedule(change, 'musician')).toBe('unavailable');
    await grant({ ...plans, 'planner.scheduling': ['read', 'write'] });
    expect(await schedule(change, 'musician')).toBe('unavailable');
    await grant({
      ...plans,
      'planner.scheduling': ['read'],
      'planner.positions': ['write'],
    });
    expect(await schedule({ ...change, positionId: crypto.randomUUID() })).toBe('conflict');
    expect(await schedule(change, 'musician')).toBe('ok');
    await grant({ 'planner.plans': ['read'] });
    expect(await schedule({ ...change, group: 'Other' })).toBe('conflict');
    const pending = { id: positionId, name: 'Piano', serviceId, group: 'Worship' };
    const draft = await detail(id);
    expect(draft?.active?.version).toBe(6);
    expect(draft?.leaders).toEqual([{ ...pending, leader: 'Piano' }]);
    expect(draft?.team?.positions).toMatchObject([
      { ...pending, status: 'pending', volunteer: { userId: 'musician' }, delivery: 'failed' },
    ]);
    expect(await openings()).toMatchObject([{ position: pending }]);
    expect(await personal()).toMatchObject({ duties: [{ requestId, group: 'Worship' }] });
    const reply = { type: 'respond', id, requestId, response: 'accepted' } as const;
    expect(await schedule(reply, 'musician')).toBe('ok');
    expect(await schedule({ ...target, type: 'regroup', version: 7, group: ' ' })).toBe('ok');
    const accepted = await detail(id);
    expect(accepted?.active?.order.items).toMatchObject([
      { id: item.id, positionId, serviceIds: [serviceId], leader: 'Max' },
    ]);
    expect(accepted?.team?.positions).toMatchObject([
      { id: positionId, group: null, status: 'accepted', volunteer: { userId: 'musician' } },
    ]);
    expect(await personal()).toMatchObject({ duties: [{ requestId, status: 'accepted' }] });
    expect(deliveries).toHaveLength(1);
  });

  test('keeps requests, reminders and replies in app for an unverified address', async () => {
    await store.db.$client.query(`UPDATE "user" SET email_verified = false WHERE id = 'musician'`);
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const draft = await detail(target.id);
    expect(draft?.team?.positions[0]).toMatchObject({
      status: 'pending',
      delivery: 'unverified',
      canRetry: false,
      canRemind: true,
    });
    expect(await schedule({ ...target, type: 'remind', version: 4 })).toBe('ok');
    const inbox = await personal();
    expect(inbox?.duties[0]?.remindedAt).toBeTruthy();
    await accept(target.id);
    expect(await personal()).toMatchObject({ duties: [{ status: 'accepted' }] });
    expect(deliveries).toHaveLength(0);
  });

  test('rechecks a changed address for retries and reminders after verification', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(deliveries[0]?.to).toBe('max@example.com');
    await store.db.$client.query(`
      UPDATE "user" SET email = 'new@example.com', email_verified = false WHERE id = 'musician'
    `);
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('ok');
    const draft = await detail(target.id);
    expect(draft?.team?.positions[0]?.delivery).toBe('unverified');
    expect(deliveries).toHaveLength(1);
    await store.db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
    expect(await schedule({ ...target, type: 'remind', version: 5 })).toBe('ok');
    expect(deliveries[1]).toMatchObject({ to: 'new@example.com', reminder: true });
    await store.db.$client.query(`
      UPDATE planner_delivery SET created_at = created_at - interval '25 hours';
      UPDATE "user" SET email_verified = false WHERE id = 'musician';
    `);
    expect(await schedule({ ...target, type: 'remind', version: 6 })).toBe('ok');
    expect(deliveries).toHaveLength(2);
    await accept(target.id);
  });

  test('keeps a verified volunteer’s request available when email is disabled', async () => {
    const target = await create('2031-03-02');
    const result = await changeSchedule({
      db: store.db,
      churchId: 'north',
      userId: 'editor',
      locale: 'en',
      change: { ...target, type: 'request', version: 3 },
      reviewedWarnings: [{ id: target.positionId, overlap: false, unavailable: false }],
      dispatch: async () => await Promise.resolve('unconfigured' as const),
    });
    expect(result).toBe('ok');
    const draft = await detail(target.id);
    expect(draft?.team?.positions[0]?.delivery).toBe('unconfigured');
    await accept(target.id);
  });

  async function longSchedule() {
    // The first and 21st duties share a rehearsal. The ended plan, unsent
    // assignment and former membership must not take up space or warn.
    await store.db.$client.query(`
      INSERT INTO planner_plan
        (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes,
         times, calendar_version, calendar_updated_at)
        SELECT 'north', n, '${serviceType.id}', CURRENT_DATE + n * 7, 'UTC', '', '', '', '', '',
          jsonb_build_array(
            jsonb_build_object('id','practice','kind','rehearsal','time','19:30',
              'dayOffset',CASE WHEN n = 21 THEN -142 ELSE -2 END),
            jsonb_build_object('id','service','kind','service','dayOffset',0,'time','09:00')),
          3, now()
        FROM generate_series(-1, 41) n WHERE n <> 0;
      INSERT INTO planner_position
        (church_id, plan_id, id, name, user_id, membership, status, request_id, responded_at)
        SELECT church_id, id, id, 'Role ' || id, 'musician', '["b","direct"]', 'accepted', gen_random_uuid(), now()
        FROM planner_plan;
      INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status, request_id)
        VALUES ('north','2','unsent','Unsent','musician','["b","direct"]','assigned',NULL),
               ('north','2','old','Old','musician','former','pending',gen_random_uuid());
      INSERT INTO planner_unavailable VALUES ('north','musician',CURRENT_DATE + 5);
    `);
  }

  test('puts pending invitations ahead of earlier commitments across pages', async () => {
    await longSchedule();
    const { db } = store;
    await db.$client.query(`
      UPDATE planner_position SET status = 'pending', responded_at = NULL WHERE id IN ('41', '1');
      UPDATE planner_plan SET cancelled = true WHERE id = '1';
      UPDATE planner_plan SET date = CURRENT_DATE + 14, timezone = 'Asia/Tokyo' WHERE id = '3';
    `);
    const first = await personal();
    expect(first?.duties[0]).toMatchObject({ id: '41', status: 'pending' });
    // Plan 21 rehearses first. For the same wall clock, Tokyo precedes UTC.
    expect(first?.duties.slice(1, 4).map((duty) => duty.id)).toEqual(['21', '3', '2']);
    const last = await readPersonalSchedule({ ...reader, db, page: 2 });
    expect(last?.duties).toMatchObject([{ id: '1', cancelled: true }]);
  });

  test('pages remaining personal duties with conflicts across page boundaries', async () => {
    await longSchedule();
    const { db } = store;
    // Put the shared rehearsal on opposite sides of the response boundary.
    await db.$client.query(`
      UPDATE planner_position SET status = 'pending', responded_at = NULL
      WHERE status = 'accepted' AND plan_id::int BETWEEN 1 AND 20;
    `);
    const read = async (page: number) => await readPersonalSchedule({ ...reader, db, page });
    const client = await db.$client.connect();
    const reads = mock.method(client, 'query');
    client.release();
    const first = await read(0);
    reads.mock.restore();
    const queries: unknown[] = reads.mock.calls.map((call) => call.result);
    const responses = await Promise.all(queries.filter((result) => result instanceof Promise));
    expect(responses).toMatchObject([
      { command: 'BEGIN' },
      { rowCount: 1 },
      // Church zone, own settings, active teams and invitations.
      { rowCount: 1 },
      { rowCount: 0 },
      { rowCount: 0 },
      { rowCount: 0 },
      { rowCount: 21 },
      { rowCount: 1 },
      { rowCount: 1 },
      // Warning profiles, household links, latest deliveries and calendar.
      { rowCount: 0 },
      { rowCount: 0 },
      { rowCount: 0 },
      { rowCount: 0 },
      { command: 'COMMIT' },
    ]);
    const second = await read(1);
    const last = await read(2);
    expect(first).toMatchObject({ page: 0, hasNext: true });
    expect(second).toMatchObject({ page: 1, hasNext: true });
    expect(last).toMatchObject({ page: 2, hasNext: false, duties: [{ id: '41' }] });
    const duties = [first, second, last].flatMap((data) => data?.duties ?? []);
    const ids = Array.from({ length: 41 }, (_, i) => String(i + 1));
    expect(duties.map((duty) => duty.id)).toEqual(ids);
    expect(duties.filter((duty) => duty.overlap).map((duty) => duty.id)).toEqual(['1', '21']);
    expect(duties.filter((duty) => duty.unavailable).map((duty) => duty.id)).toEqual(['1', '21']);
    expect(await read(-1)).toBeNull();
  });

  test('keeps every event while bounding digest work outside the calendar transaction', async () => {
    await longSchedule();
    const { db } = store;
    const token = (await calendar('generate')) ?? '';
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let outstanding = 0;
    let peak = 0;
    let held = false;
    const track = async (...args: Parameters<typeof digest>) => {
      outstanding += 1;
      peak = Math.max(peak, outstanding);
      held ||= db.$client.idleCount !== db.$client.totalCount;
      const result = await digest(...args);
      outstanding -= 1;
      return result;
    };
    const hashes = mock.method(crypto.subtle, 'digest', track);
    try {
      const feed = await readCalendar(db, token);
      expect(feed?.events).toHaveLength(82);
      expect(new Set(feed?.events.map((event) => event.uid)).size).toBe(82);
      expect(feed?.events.at(-1)).toMatchObject({ positions: ['Role 41'], kind: 'service' });
      expect(held).toBe(false);
      expect(peak).toBeGreaterThan(0);
      expect(peak).toBeLessThanOrEqual(32);
    } finally {
      hashes.mock.restore();
    }
  });

  test('pages five years of openings by service month with conflicts outside the page', async () => {
    const { db } = store;
    const scope = { db, churchId: 'north', userId: 'editor' };
    // Five roles per week, plus an accepted role sorted before the visible rows.
    // The last December rehearsal coincides with the first, and January's first
    // accepted rehearsal coincides with the second December rehearsal.
    await db.$client.query(`
      INSERT INTO planner_plan
        (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
        SELECT 'north', n, '${serviceType.id}', date '2031-12-01' + n * 7, 'UTC', '', '', '', '', '',
          jsonb_build_array(
            jsonb_build_object('id','service','kind','service','dayOffset',0,'time','09:00'),
            jsonb_build_object('id','practice','kind','rehearsal','time','19:30',
              'dayOffset',CASE WHEN n IN (4,5) THEN -32 ELSE -4 END))
        FROM generate_series(0, 259) n;
      INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status)
        SELECT 'north', id, id || '-' || role, 'Role ' || role,
          CASE WHEN role = 0 THEN 'editor' WHEN role = 1 THEN 'musician' END,
          CASE WHEN role = 0 THEN '["a",null]' WHEN role = 1 THEN '["b","direct"]' END,
          CASE WHEN role = 0 OR (role = 1 AND id = '5') THEN 'accepted'
            WHEN role = 1 THEN 'assigned' END
        FROM planner_plan CROSS JOIN generate_series(0, 5) role;
      INSERT INTO planner_unavailable (church_id, user_id, date)
        VALUES ('north', 'musician', '2031-11-27');
    `);

    const client = await db.$client.connect();
    const reads = mock.method(client, 'query');
    client.release();
    const first = await readOpenings(scope);
    reads.mock.restore();
    // Count real rows fetched, including the lookahead and one warning per active assignee.
    const queries: unknown[] = reads.mock.calls.map((call) => call.result);
    const responses = await Promise.all(queries.filter((result) => result instanceof Promise));
    expect(responses).toMatchObject([
      { command: 'BEGIN' },
      { rowCount: 3 },
      { rowCount: 1 },
      { rowCount: 21 },
      { rowCount: 4 },
      { rowCount: 0 },
      { rowCount: 0 },
      { command: 'COMMIT' },
    ]);
    expect(first).toMatchObject({ month: '2031-12', page: 0, hasNext: true });
    expect(first?.rows).toHaveLength(20);
    expect(first?.rows[0]?.position).toMatchObject({ id: '0-1', overlap: true, unavailable: true });
    expect(first?.rows[5]?.position).toMatchObject({
      id: '1-1',
      overlap: true,
      unavailable: false,
    });
    expect(first?.rows[10]?.position).toMatchObject({ id: '2-1', overlap: false });
    expect(first?.rows.at(-1)?.position.id).toBe('3-5');

    const read = async (month: string, page = 0) =>
      await readOpenings({ ...scope, view: { month, page } });
    const second = await read('2031-12', 1);
    expect(second).toMatchObject({ month: '2031-12', page: 1, hasNext: false });
    expect(second?.rows).toHaveLength(5);
    expect(second?.rows[0]?.position).toMatchObject({
      id: '4-1',
      overlap: true,
      unavailable: true,
    });
    const january = await read('2032-01');
    expect(january?.rows[0]?.position.id).toBe('5-2');
    const later = await read('2035-12');
    expect(later?.rows[0]?.date).toMatch(/^2035-12/u);
    expect(await read('2031-13')).toBeNull();
    expect(await read('2031-12', -1)).toBeNull();
  });

  test('finds an overnight conflict between rehearsals at opposite offset limits', async () => {
    const service = plan.times.filter((slot) => slot.id === serviceId);
    const rehearsal = (dayOffset: number, time: string) => [
      ...service,
      {
        id: crypto.randomUUID(),
        kind: 'rehearsal' as const,
        label: '',
        dayOffset,
        time,
        minutes: 45,
      },
    ];
    const first = await create('2031-12-31', rehearsal(366, '23:45'));
    expect(await schedule({ ...first, type: 'request', version: 3 })).toBe('ok');
    await accept(first.id);
    // The rehearsals meet on New Year's Day 2033, 733 days between service dates.
    const second = await create('2034-01-02', rehearsal(-366, '00:15'));
    const read = async () =>
      await readOpenings({
        db: store.db,
        churchId: 'north',
        userId: 'editor',
        view: { month: '2034-01', page: 0 },
      });
    const overlap = await read();
    expect(overlap?.rows).toMatchObject([{ planId: second.id, position: { overlap: true } }]);
    await store.db.$client.query('UPDATE planner_plan SET times=$1 WHERE id=$2', [
      JSON.stringify(rehearsal(-366, '00:30')),
      second.id,
    ]);
    const adjacent = await read();
    expect(adjacent?.rows).toMatchObject([{ planId: second.id, position: { overlap: false } }]);
  });

  test('opens the first month with an unfilled position after a fully staffed month', async () => {
    const march = await create('2031-03-02');
    expect(await schedule({ ...march, type: 'request', version: 3 })).toBe('ok');
    await accept(march.id);
    const april = await create('2031-04-06');
    const page = await readOpenings({ db: store.db, churchId: 'north', userId: 'editor' });
    expect(page).toMatchObject({ month: '2031-04', rows: [{ planId: april.id }] });
  });

  test('hides accepted positions from openings but keeps their rehearsal conflicts', async () => {
    const first = await create('2031-03-02');
    expect(await schedule({ ...first, type: 'request', version: 3 })).toBe('ok');
    await accept(first.id);
    const times = plan.times.map((slot) =>
      slot.kind === 'rehearsal' ? { ...slot, dayOffset: -11 } : slot,
    );
    const second = await create('2031-03-09', times);
    expect(await openings()).toMatchObject([
      { planId: second.id, position: { status: 'assigned', overlap: true } },
    ]);

    await store.db.$client.query("UPDATE planner_position SET membership='former' WHERE id=$1", [
      first.positionId,
    ]);
    expect(await openings()).toMatchObject([
      { planId: first.id, position: { status: 'revoked', overlap: false } },
      { planId: second.id, position: { status: 'assigned', overlap: false } },
    ]);
  });

  const expectWithdrawal = async (state: 'past' | 'cancelled') => {
    const target = await create('2031-03-02');
    const { id, positionId } = target;
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    if (state === 'past') {
      await accept(id);
      await store.db.$client.query("UPDATE planner_plan SET date='2021-03-07' WHERE id=$1", [id]);
    } else {
      expect(await store.save({ type: 'cancel', id, version: 4, cancelled: true })).toBe('ok');
    }

    const draft = await detail(id);
    expect(draft?.team).not.toHaveProperty('volunteers');
    expect(draft?.team).toMatchObject({
      withdrawOnly: true,
      positions: [
        {
          id: positionId,
          status: state === 'past' ? 'accepted' : 'pending',
          volunteer: { name: 'Max' },
        },
      ],
    });
    const moved = { ...plan, id, date: '2031-03-09', version: 5 };
    const reviewed = await reviewWarnings(id);
    expect(await reviewed.status()).toMatchObject({ changed: false });
    expect(await store.save({ type: 'plan', plan: moved })).toBe('review_schedule');
    const preview = await previewReschedule({ ...north, db: store.db, plan: moved });
    expect(preview).toMatchObject({ positions: [{ blocked: true }] });
    const clear = { ...target, type: 'assign', version: 5, userId: null } as const;
    expect(await schedule(clear, 'musician')).toBe('unavailable');
    expect(await schedule({ ...clear, version: 4 })).toBe('conflict');
    expect(await schedule({ ...clear, userId: 'editor' })).toBe('conflict');
    expect(await schedule({ ...target, type: 'remove', version: 5 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'regroup', version: 5, group: 'Choir' })).toBe(
      'conflict',
    );
    expect(await schedule({ ...target, type: 'retry', version: 5 })).toBe('conflict');
    expect(await reviewed.send(clear)).toBe('ok');
    expect(await personal()).toMatchObject({ duties: [] });
    if (state === 'cancelled') {
      const cleared = await detail(id);
      expect(cleared?.team).toBeUndefined();
      expect(await schedule({ ...target, type: 'remove', version: 6 })).toBe('conflict');
    }
    expect(await store.save({ type: 'plan', plan: { ...moved, version: 6 } })).toBe('ok');
    const updated = await detail(id);
    expect(updated?.active).toMatchObject({ date: moved.date, cancelled: state === 'cancelled' });
    expect(updated?.leaders).toMatchObject([{ id: positionId, leader: 'Piano' }]);
    const history = await store.db.$client.query(
      'SELECT id FROM planner_delivery WHERE position_id=$1',
      [positionId],
    );
    expect(history.rows).toEqual([{ id: deliveries[0]?.idempotencyKey }]);
    expect(deliveries).toHaveLength(1);
  };

  test('withdraws an accepted request before rescheduling a past plan', async () => {
    await expectWithdrawal('past');
  });

  test('withdraws a pending request before rescheduling a cancelled plan', async () => {
    await expectWithdrawal('cancelled');
  });

  test('preserves declined requests on cancelled plans', async () => {
    const { id, positionId, requestId } = await decline('2031-03-02');
    expect(await store.save({ type: 'cancel', id, version: 5, cancelled: true })).toBe('ok');
    const cancelled = await detail(id);
    expect(cancelled?.team).toBeUndefined();
    const clear = { id, positionId, type: 'assign', version: 6, userId: null } as const;
    expect(await schedule(clear)).toBe('conflict');
    expect(await personal()).toMatchObject({ duties: [{ requestId, status: 'declined' }] });
  });

  test('blocks withdrawals from archived plans', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(await store.save({ type: 'archive', id: target.id, version: 4, archived: true })).toBe(
      'ok',
    );
    const archived = await detail(target.id);
    expect(archived?.team).toBeUndefined();
    const clear = { ...target, type: 'assign', version: 5, userId: null } as const;
    expect(await schedule(clear)).toBe('conflict');
  });

  test('limits unlinked assignee names to coordinators in draft snapshots', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(target.id);

    const position = { id: target.positionId, name: 'Piano', serviceId, group: null };
    const coordinator = await detail(target.id);
    expect(coordinator?.leaders).toEqual([{ ...position, leader: 'Max' }]);
    const editor = await store.read({ ...upcoming, plan: target.id });
    expect(editor?.active?.order.items).toEqual([]);
    expect(JSON.stringify(editor)).not.toMatch(/Max|musician/u);
    expect(editor?.leaders).toEqual([{ ...position, leader: 'Piano' }]);
  });

  test('counts current acceptances once and compares resolved leader identities on the index', async () => {
    const { db } = store;
    const publisher = { id: 'editor', name: 'Sam' };
    const scope = { db, ...north, coordinatorId: 'editor', publisher };
    const target = await create('2031-03-02');
    const { id, positionId } = target;
    const item = { ...baptism(serviceId), positionId };
    const order = { items: [item], targetMinutes: null };
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    expect(await schedule({ ...target, type: 'request', version: 4 })).toBe('ok');
    const index = async () => await readPlanner({ ...scope, view: upcoming });
    const pending = await index();
    expect(pending?.plans).toMatchObject([{ coverage: { accepted: 0, required: 1 } }]);
    expect(pending?.team).toBeUndefined();
    await accept(id);
    const change = {
      type: 'publish',
      id,
      version: 6,
      serviceTypeVersion: 1,
      reviewedLeaders: ['Max'],
    };
    expect(await changePlanner({ ...scope, change })).toBe('ok');
    expect(
      await schedule({ id, type: 'position', name: 'Sound', serviceId: null, version: 7 }),
    ).toBe('ok');
    const approved = await index();
    expect(approved?.plans).toMatchObject([
      { publication: 'published', coverage: { accepted: 1, required: 2 } },
    ]);
    expect(JSON.stringify(approved)).not.toMatch(/Max|musician|requestId|positionId/u);
    const view = { ...upcoming, plan: id };
    const restricted = { ...scope, coordinatorId: 'musician' };
    const unauthorized = await readPlanner({ ...restricted, view });
    const restrictedIndex = await readPlanner({ ...restricted, view: upcoming });
    expect(restrictedIndex?.plans[0]).not.toHaveProperty('coverage');
    expect(unauthorized?.team).toBeUndefined();
    expect(unauthorized?.pendingChanges).toEqual([]);
    const plain = await store.read(upcoming);
    expect(plain?.plans).toMatchObject([{ publication: 'published' }]);
    expect(plain?.plans[0]).not.toHaveProperty('coverage');
    const member = await readPlanner({ ...scope, ...reader, view });
    const published = await readPlanner({ ...scope, view: { ...view, published: true } });
    const memberIndex = await readPlanner({ ...scope, ...reader, view: upcoming });
    const publishedIndex = await readPlanner({ ...scope, view: { ...upcoming, published: true } });
    expect(publishedIndex?.plans).toEqual(memberIndex?.plans);
    expect(published?.active).toEqual(member?.active);
    expect(JSON.stringify([publishedIndex, published])).not.toMatch(
      /coverage|positionId|musician|requestId/u,
    );

    // Two accepted leaders can have the same display name.
    await db.$client.query(`UPDATE "user" SET name='Max' WHERE id='editor'`);
    await db.$client.query(
      `UPDATE planner_position SET user_id='editor', membership='["a",null]' WHERE id=$1`,
      [positionId],
    );
    const changed = await store.read(view);
    expect(changed?.active?.order.items[0]?.leader).toBe('Max');
    expect(changed?.pendingChanges).toMatchObject([{ kind: 'updated' }]);
    expect(await store.read(upcoming)).toMatchObject({
      plans: [{ publication: 'unpublished_changes' }],
    });
    expect(await store.read(view, reader)).toEqual(member);
    await db.$client.query(`UPDATE "user" SET name='Sam' WHERE id='editor'`);
    await db.$client.query("UPDATE planner_position SET membership='former' WHERE id=$1", [
      positionId,
    ]);
    const revoked = await index();
    expect(revoked?.plans).toMatchObject([
      {
        publication: 'unpublished_changes',
        coverage: { accepted: 0, required: 2 },
        nextService: {
          staffing: {
            vacancies: expect.arrayContaining([expect.objectContaining({ id: positionId })]),
          },
        },
      },
    ]);
  });

  test('preserves direct membership duties and feed across admin promotion and demotion', async () => {
    const { db } = store;
    const target = await create('2031-03-09');
    const { id } = target;
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(id);
    const token = (await calendar('generate')) ?? '';
    const feed = await readCalendar(db, token);
    expect(feed?.events).toHaveLength(2);

    await db.$client.query("UPDATE organization_member SET role='admin' WHERE user_id='musician'");
    expect(await openings('musician')).toEqual([]);
    expect(await personal()).toMatchObject({
      calendarGeneration: await calendarGeneration({ token }),
      duties: [{ id, status: 'accepted' }],
    });
    expect(await readCalendar(db, token)).toEqual(feed);

    const choir = { id, version: 5, type: 'position', name: 'Choir', serviceId } as const;
    expect(await schedule(choir, 'musician')).toBe('ok');
    const state = await detail(id);
    const positionId = state?.team?.positions.find((row) => row.name === 'Choir')?.id ?? '';
    expect(await schedule({ id, positionId, type: 'assign', userId: 'musician', version: 6 })).toBe(
      'ok',
    );
    const reviewed = await reviewWarnings(id);
    expect(await reviewed.send({ id, positionId, type: 'request', version: 7 })).toBe('ok');
    await accept(id);
    const updated = await readCalendar(db, token);
    expect(updated?.events[0]?.positions.toSorted()).toEqual(['Choir', 'Piano']);

    await db.$client.query("UPDATE organization_member SET role='member' WHERE user_id='musician'");
    expect(await openings('musician')).toBeNull();
    expect(await openings()).toEqual([]);
    const inbox = await personal();
    expect(inbox?.duties).toHaveLength(2);
    expect(await readCalendar(db, token)).toEqual(updated);
  });

  test('limits subscriptions to current accepted service and rehearsal times with stable revisions', async () => {
    const target = await create('2031-03-09');
    const { db } = store;
    const token = (await calendar('generate')) ?? '';
    expect(token).toMatch(/^[a-f0-9]{64}$/u);
    const storage = await db.$client.query('SELECT * FROM planner_calendar');
    expect(JSON.stringify(storage.rows)).not.toContain(token);
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(await readCalendar(db, token)).toMatchObject({ events: [] });
    await accept(target.id);
    const initial = await readCalendar(db, token);
    expect(initial?.events).toMatchObject([
      { kind: 'rehearsal', start: Date.parse('2031-03-06T00:30Z'), sequence: 5 },
      { kind: 'service', start: Date.parse('2031-03-09T15:00Z'), sequence: 5 },
    ]);
    expect(JSON.stringify(initial)).not.toMatch(
      /Private|Choir|Peace|John|Palm|Max|@example|musician/u,
    );
    const other = await calendar('generate', 'editor');
    expect(await readCalendar(db, other ?? '')).toMatchObject({ events: [] });
    expect(await schedule({ ...target, type: 'assign', userId: null, version: 5 })).toBe('ok');
    expect(await readCalendar(db, token)).toMatchObject({ events: [] });
    expect(
      await store.save({
        type: 'plan',
        plan: { ...plan, id: target.id, date: '2031-03-09', venue: 'Chapel', version: 6 },
      }),
    ).toBe('ok');
    expect(await schedule({ ...target, type: 'assign', userId: 'musician', version: 7 })).toBe(
      'ok',
    );
    expect(await schedule({ ...target, type: 'request', version: 8 })).toBe('ok');
    await accept(target.id);
    const updated = await readCalendar(db, token);
    expect(updated?.events.map((event) => event.uid)).toEqual(
      initial?.events.map((event) => event.uid),
    );
    expect(updated?.events[1]).toMatchObject({ sequence: 10, venue: 'Chapel' });
    expect(await store.save({ type: 'cancel', id: target.id, cancelled: true, version: 10 })).toBe(
      'ok',
    );
    expect(await readCalendar(db, token)).toMatchObject({ events: [] });
    expect(await store.save({ type: 'cancel', id: target.id, cancelled: false, version: 11 })).toBe(
      'ok',
    );
    const restored = await readCalendar(db, token);
    expect(restored?.events[1]).toMatchObject({ uid: updated?.events[1]?.uid, sequence: 12 });
    expect(restored?.events[1]?.stamp.getTime()).toBeGreaterThan(
      updated?.events[1]?.stamp.getTime() ?? 0,
    );
  });

  const acceptChoir = async (id: string) => {
    expect(
      await schedule({ id, version: 5, type: 'position', name: 'Choir', serviceId: null }),
    ).toBe('ok');
    const state = await detail(id);
    const positionId = state?.team?.positions.find((row) => row.name === 'Choir')?.id ?? '';
    expect(await schedule({ id, positionId, type: 'assign', userId: 'musician', version: 6 })).toBe(
      'ok',
    );
    const reviewed = await reviewWarnings(id);
    expect(await reviewed.send({ id, positionId, type: 'request', version: 7 })).toBe('ok');
    await accept(id);
    return { id, positionId };
  };

  test('advances a shared rehearsal by a full second when the latest acceptance is withdrawn', async () => {
    const { db } = store;
    const target = await create('2031-03-09');
    const token = (await calendar('generate')) ?? '';
    const rehearsal = async () => {
      const feed = await readCalendar(db, token);
      const event = feed?.events.find((row) => row.kind === 'rehearsal');
      if (!event) {
        throw new Error('Missing rehearsal');
      }
      return calendarText([event], { service: 'Service', rehearsal: 'Rehearsal' })
        .replaceAll('\r\n ', '')
        .split('\r\n');
    };
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2030-01-01T10:00:00.100Z') });
    try {
      await accept(target.id);
      mock.timers.tick(10_000);
      const choir = await acceptChoir(target.id);
      const shared = await rehearsal();
      const uid = shared.find((line) => line.startsWith('UID:'));
      expect(uid).toBeTruthy();
      expect(shared).toContain('SEQUENCE:9');
      expect(shared).toContain('DTSTAMP:20300101T100010Z');
      expect(shared.find((line) => line.startsWith('SUMMARY:'))).toMatch(
        /^SUMMARY:Rehearsal · (Choir · Piano|Piano · Choir)$/u,
      );

      mock.timers.tick(100);
      expect(await schedule({ ...choir, type: 'assign', userId: null, version: 9 })).toBe('ok');
      const remaining = await rehearsal();
      expect(remaining).toContain(uid);
      expect(remaining).toContain('SUMMARY:Rehearsal · Piano');
      expect(remaining).toContain('SEQUENCE:10');
      expect(remaining).toContain('DTSTAMP:20300101T100011Z');

      expect(await schedule({ ...choir, type: 'remove', version: 10 })).toBe('ok');
      expect(await rehearsal()).toEqual(remaining);
    } finally {
      mock.timers.reset();
    }
  });

  test('groups accepted positions by slot and retains distinct prior service days in workloads', async () => {
    const { db } = store;
    const target = await create('2031-03-09');
    const { id } = target;
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(id);
    await acceptChoir(id);
    const token = (await calendar('generate')) ?? '';
    const feed = await readCalendar(db, token);
    expect(feed?.events).toHaveLength(3);
    expect(feed?.events.find((row) => row.kind === 'rehearsal')?.positions.toSorted()).toEqual([
      'Choir',
      'Piano',
    ]);
    // Move the fixture into history without changing the system clock.
    await db.$client.query("UPDATE planner_plan SET date='2021-03-07' WHERE id=$1", [id]);
    const history = await readOverview({
      db,
      ...north,
      coordinatorId: 'editor',
      view: { from: '2021-03-01', to: '2021-03-31' },
    });
    expect(history?.team?.people.find((person) => person.userId === 'musician')).toMatchObject({
      dates: ['2021-03-07'],
      accepted: 2,
    });
    expect(await readCalendar(db, token)).toMatchObject({ events: [] });
  });

  test('invalidates old keys and rechecks the grant, installation and original membership on refresh', async () => {
    const { db } = store;
    expect(await calendar('generate', 'outsider')).toBeNull();
    expect(await calendar('forged')).toBeNull();
    const first = (await calendar('generate')) ?? '';
    const generation = await calendarGeneration({ token: first });
    const storage = await db.$client.query('SELECT digest FROM planner_calendar');
    expect(generation).not.toBe(first);
    expect(JSON.stringify(storage.rows)).not.toContain(generation);
    expect(await personal()).toStrictEqual({
      availability: {
        version: expect.any(String),
        timezone: 'America/New_York',
        sharing: false,
        teams: [],
        links: [],
        blocks: [],
        preferences: { monthly: null, times: [], weeks: [], limits: [] },
      },
      page: 0,
      hasNext: false,
      calendarGeneration: generation,
      duties: [],
      dates: [],
    });

    const second = (await calendar('generate')) ?? '';
    const replacement = await calendarGeneration({ token: second });
    expect(replacement).not.toBe(generation);
    expect(await personal()).toMatchObject({ calendarGeneration: replacement });
    expect(await readCalendar(db, first)).toBeNull();
    expect(await readCalendar(db, second)).toMatchObject({ locale: 'fr' });
    await grant({});
    expect(await readCalendar(db, second)).toBeNull();
    await grant({ 'planner.plans': ['read'] });
    await db.$client.query('UPDATE church_app SET enabled=false');
    expect(await readCalendar(db, second)).toBeNull();
    await db.$client.query(
      "UPDATE church_app SET enabled=true; UPDATE church_member SET id='changed' WHERE id='direct'",
    );
    expect(await readCalendar(db, second)).toBeNull();
    expect(await personal()).toMatchObject({ calendarGeneration: null });
    await db.$client.query("UPDATE church_member SET id='direct' WHERE id='changed'");
    expect(await calendar('revoke')).toBe('');
    expect(await personal()).toMatchObject({ calendarGeneration: null });
    expect(await readCalendar(db, second)).toBeNull();
  });

  const period = { from: '2031-03-02', to: '2031-03-30', serviceTypeId: serviceType.id };
  const overview = async (scope = north, coordinatorId?: string) =>
    await readOverview({
      db: store.db,
      ...scope,
      coordinatorId,
      view: period,
    });
  const recurrence = {
    type: 'repeat',
    first: period.from,
    serviceTypeId: serviceType.id,
    series: 'Exodus',
    season: 'Lent',
    weeks: 1,
    end: { count: 5 },
  };
  const batch = async (input: unknown, fingerprint?: string, coordinatorId = 'editor') =>
    await planBatch({
      db: store.db,
      ...north,
      coordinatorId,
      input,
      fingerprint,
    });
  const preview = async (input: unknown) => {
    const result = await batch(input);
    if (typeof result === 'string') {
      throw new TypeError(result);
    }
    return result;
  };

  test('keeps selected starts and personal calls consistent across a spring clock change', async () => {
    const { db } = store;
    const date = '2031-03-08';
    const later = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      time: '11:00',
      dayOffset: 1,
      label: '',
    };
    const setup = {
      ...later,
      id: crypto.randomUUID(),
      kind: 'setup' as const,
      time: '01:30',
      minutes: 90,
      optIn: true,
    };
    const teardown = {
      ...setup,
      id: crypto.randomUUID(),
      kind: 'teardown' as const,
      time: '13:00',
    };
    const times = [...plan.times, later, setup, teardown];
    const { id, positionId } = await create(date, times);
    const rehearsal = times.find((slot) => slot.kind === 'rehearsal')?.id ?? '';
    const arrival = times.find((slot) => slot.kind === 'arrival')?.id ?? '';
    const change = {
      type: 'duties' as const,
      id,
      positionId,
      version: 3,
      serviceId: null,
      serviceIds: [serviceId, later.id],
      calls: { [rehearsal]: false, [teardown.id]: true },
    };
    expect(await schedule({ ...change, serviceIds: [serviceId, setup.id] })).toBe('invalid');
    expect(await schedule({ ...change, serviceId })).toBe('invalid');
    expect(await schedule(change, 'musician')).toBe('unavailable');
    expect(await schedule(change)).toBe('ok');
    expect(await schedule(change)).toBe('conflict');
    const attendance = {
      type: 'attendance' as const,
      id,
      version: 4,
      positionId,
      calls: { [setup.id]: true, [arrival]: false, [teardown.id]: false },
    };
    expect(await schedule({ ...attendance, calls: { [later.id]: true } })).toBe('invalid');
    expect(await schedule(attendance, 'musician')).toBe('unavailable');
    expect(await schedule(attendance)).toBe('ok');
    expect(
      await schedule({ type: 'availability', date: '2031-03-04', unavailable: true }, 'musician'),
    ).toBe('ok');
    expect(await openings()).toMatchObject([
      { time: '11:00 · 2031-03-09 · 11:00', position: { unavailable: false } },
    ]);
    const item = { ...baptism(later.id), positionId };
    const order = { items: [item], targetMinutes: null };
    expect(await store.save({ type: 'order', id, version: 5, order })).toBe('ok');
    expect(await schedule({ ...change, version: 6, serviceId, serviceIds: undefined })).toBe(
      'position_in_use',
    );
    expect(await schedule({ type: 'request', id, positionId, version: 6 })).toBe('ok');
    expect(await schedule({ ...attendance, version: 7, calls: {} })).toBe('schedule_locked');
    const pending = await personal();
    expect(pending?.duties[0]?.times.map((slot) => slot.id)).toEqual([
      serviceId,
      setup.id,
      later.id,
    ]);
    await accept(id);
    expect(await schedule({ ...change, version: 8 })).toBe('schedule_locked');
    const feed = await readCalendar(db, (await calendar('generate')) ?? '');
    expect(feed?.events).toMatchObject([
      { start: Date.parse('2031-03-08T16:00Z'), kind: 'service' },
      { start: Date.parse('2031-03-09T06:30Z'), kind: 'setup', minutes: 90 },
      { start: Date.parse('2031-03-09T15:00Z'), kind: 'service' },
    ]);
    const matrix = await overview(north, 'editor');
    expect(matrix?.columns[0]?.services.map((slot) => slot.coverage?.accepted)).toEqual([0, 1, 1]);
    expect(matrix?.team?.people).toContainEqual(
      expect.objectContaining({ userId: 'musician', dates: [date, '2031-03-09'] }),
    );
    expect(
      await changePlanner({
        ...north,
        db,
        coordinatorId: 'editor',
        publisher: { id: 'editor', name: 'Sam' },
        change: {
          type: 'publish',
          id,
          version: 8,
          serviceTypeVersion: 1,
          reviewedLeaders: ['Max'],
        },
      }),
    ).toBe('ok');
    const published = await store.read({ ...upcoming, plan: id }, reader);
    const confirmed = await personal();
    expect(confirmed?.duties).toMatchObject([
      {
        serviceId: null,
        status: 'accepted',
        publication: { serviceIds: [serviceId, later.id], changes: [] },
        times: [{ id: serviceId }, { start: Date.parse('2031-03-09T06:30Z') }, { id: later.id }],
      },
    ]);
    expect(JSON.stringify(confirmed)).not.toMatch(/Choir|Private notes|Baptism|Max/u);
    expect(published?.active?.starts[later.id]).toBe(Date.parse('2031-03-09T15:00Z'));
    expect(published?.active?.order.items[0]?.leader).toBe('Max');
    expect(JSON.stringify(published)).not.toMatch(/teamCalls|attendance|positionId/u);
    expect(await schedule({ type: 'assign', id, positionId, version: 9, userId: 'editor' })).toBe(
      'ok',
    );
    const replaced = await detail(id);
    expect(replaced).toMatchObject({ team: { positions: [{ status: 'assigned' }] } });
    expect(JSON.stringify(replaced?.team)).not.toContain('attendance');
    expect(await personal()).toMatchObject({ duties: [] });
  });

  test('rotates a subset of starts using the copied position defaults and local dates', async () => {
    const later = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      time: '11:00',
      dayOffset: 1,
      label: '',
    };
    const times = [...plan.times, later];
    const { id, positionId } = await create(period.from, times);
    const calls = Object.fromEntries(
      times.filter((slot) => slot.kind !== 'service').map((slot) => [slot.id, false]),
    );
    expect(
      await schedule({
        type: 'duties',
        id,
        positionId,
        version: 3,
        serviceId: null,
        serviceIds: [serviceId, later.id],
        calls,
      }),
    ).toBe('ok');
    const name = crypto.randomUUID();
    expect(await store.save({ type: 'saveTemplate', name, id, version: 4 })).toBe('ok');
    const catalog = await store.read('templates');
    const templateId = catalog?.templates?.find((row) => row.name === name)?.id;
    const rule = { ...recurrence, templateId, end: { count: 2 } };
    const repeated = await preview(rule);
    expect(await batch(rule, repeated.fingerprint)).toBe('ok');
    const matrix = await overview(north, 'editor');
    expect(matrix?.team?.roles).toHaveLength(1);
    const role = matrix?.team?.roles[0];
    expect(role?.starts).toEqual([
      { time: '11:00', dayOffset: 0 },
      { time: '11:00', dayOffset: 1 },
    ]);
    const plans = matrix ? selectablePlans(matrix).map(planTarget) : [];
    const rotation = { ...period, ...role, plans, type: 'rotate', users: ['musician'], every: 1 };
    expect(
      await schedule({ type: 'availability', date: '2031-03-05', unavailable: true }, 'musician'),
    ).toBe('ok');
    const review = await preview(rotation);
    expect(review.dates[1]).toMatchObject({
      plan: { times: ['11:00', '2031-03-10 · 11:00'], calls: [] },
      warnings: { unavailable: false },
    });
    expect(await batch(rotation, review.fingerprint)).toBe('ok');
    const rotated = await detail(review.dates[1]?.plan?.id ?? '');
    expect(rotated?.team?.positions[0]?.status).toBe('assigned');
  });

  test('keeps openings and explicit placements scoped to the approved service times', async () => {
    const { id } = await create(period.from);
    const early = plan.times[1]?.id ?? '';
    const first: OrderItem = {
      ...baptism(early),
      kind: 'song',
      title: 'Light',
      key: 'G',
      placement: 'response',
    };
    const slot: OrderItem = {
      ...baptism(serviceId),
      kind: 'placeholder',
      title: '',
      placement: 'response',
    };
    const shared = { ...first, id: crypto.randomUUID(), serviceIds: null, placement: undefined };
    const save = async (items: OrderItem[], version = 3) =>
      await store.save({ type: 'order', id, version, order: { targetMinutes: null, items } });
    expect(await save([first, { ...slot, serviceIds: null }])).toBe('invalid_order');
    expect(await save([first, { ...slot, serviceIds: [early, serviceId] }])).toBe('invalid_order');
    expect(await save([first, slot, shared])).toBe('ok');
    const publisher = { ...north, publisher: { id: 'editor', name: 'Sam' } };
    const approve = { type: 'publish', id, version: 4, serviceTypeVersion: 1 } as const;
    expect(await store.save(approve, publisher)).toBe('ok');
    const member = await overview(reader, 'editor');
    expect(member?.columns[0]?.music).toMatchObject([
      { id: first.id, placement: 'response', key: 'G', serviceIds: [early] },
      { id: slot.id, kind: 'placeholder', placement: 'response', serviceIds: [serviceId] },
      { id: shared.id, serviceIds: null },
    ]);
    expect(member?.columns[0]?.services).toMatchObject([
      {
        serviceId: early,
        openingId: first.id,
        missing: 0,
      },
      {
        serviceId,
        openingId: slot.id,
        missing: 1,
      },
    ]);
    expect(JSON.stringify(member)).not.toMatch(/roles|coverage|musician|Piano|draft|team|notes/u);
    const filled: OrderItem = { ...slot, kind: 'song', title: 'Living hope', key: 'D' };
    expect(await save([first, filled, shared], 5)).toBe('ok');
    const draft = await overview();
    expect(draft?.columns[0]?.music[1]).toMatchObject({
      id: slot.id,
      title: 'Living hope',
      placement: 'response',
      key: 'D',
      serviceIds: [serviceId],
    });
    expect(draft?.columns[0]?.services[1]).toMatchObject({
      openingId: slot.id,
      missing: 0,
    });
    expect(await overview(reader)).toEqual(member);
  });

  test('counts duplicate roles and excludes revoked and cancelled duties', async () => {
    const { db } = store;
    const { id, positionId } = await create(period.from);
    const cancelled = await create(period.to);
    expect(
      await store.save({ type: 'cancel', id: cancelled.id, version: 3, cancelled: true }),
    ).toBe('ok');
    await db.$client.query(
      `INSERT INTO planner_position
        (church_id, plan_id, id, name, group_label, user_id, membership, status) VALUES
        ('north', $1, 'one', 'Sound', 'Production', 'musician', '["b","direct"]', 'accepted'),
        ('north', $1, 'two', 'Sound', 'Production', null, null, null),
        ('north', $1, 'three', 'Slides', 'Production', 'musician', 'former', 'accepted'),
        ('north', $1, 'four', 'Greeter', null, 'editor', '["a",null]', 'pending'),
        ('north', $1, 'five', 'Reader', null, 'musician', '["b","direct"]', 'declined')`,
      [id],
    );
    const result = await overview(north, 'editor');
    const current = result?.columns[0];
    expect(current?.coverage).toEqual({ required: 6, accepted: 1 });
    expect(current?.services.map((slot) => slot.coverage)).toEqual([
      { required: 5, accepted: 1 },
      { required: 6, accepted: 1 },
    ]);
    const sound = { name: 'Sound', group: 'Production', serviceId: null };
    const shared = { group: null, serviceId: null };
    const common = [
      { ...shared, id: 'four', name: 'Greeter', status: 'pending', volunteerName: 'Sam' },
      { ...shared, id: 'five', name: 'Reader', status: 'declined', volunteerName: 'Max' },
      { id: 'three', name: 'Slides', group: 'Production', serviceId: null, status: 'revoked' },
      { ...sound, id: 'one', status: 'accepted', volunteerName: 'Max' },
      { ...sound, id: 'two', status: 'open', editable: true },
    ];
    expect(current?.services[0]?.roles).toStrictEqual(common);
    expect(current?.services[1]?.roles).toStrictEqual([
      common[0],
      {
        id: positionId,
        name: 'Piano',
        group: null,
        serviceId,
        status: 'assigned',
        volunteerName: 'Max',
        editable: true,
      },
      ...common.slice(1),
    ]);
    expect(result?.team?.people.find((person) => person.userId === 'musician')).toMatchObject({
      assigned: 1,
      accepted: 1,
      dates: [period.from],
    });
    expect(result?.plans[1]?.cancelled).toBe(true);
    expect(JSON.stringify(result?.columns[1])).not.toMatch(/roles|coverage/u);
    const index = await readAsCoordinator(upcoming);
    expect(index?.plans.find((row) => row.id === cancelled.id)).not.toHaveProperty('coverage');
    expect(JSON.stringify([result?.plans, result?.columns])).not.toMatch(
      /membership|musician|requestId|userId/u,
    );
    const restricted = await overview(north, 'musician');
    expect(JSON.stringify(restricted)).not.toMatch(/roles|coverage|team|Sound|Max/u);
    await db.$client.query("UPDATE church_member SET id='new' WHERE id='direct'");
    const refreshed = await overview(north, 'editor');
    await db.$client.query("UPDATE church_member SET id='direct' WHERE id='new'");
    expect(refreshed?.plans[0]?.coverage).toEqual({ required: 6, accepted: 0 });
    expect(JSON.stringify(refreshed?.columns)).not.toContain('Max');
  });

  test('limits copy choices to the selected dates and service type when comparing drafts', async () => {
    const date = '2031-02-23';
    const { id } = await create(date);
    const current = await create(period.from);
    const order = { targetMinutes: null, items: [baptism(serviceId)] };
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    const scope = { db: store.db, ...north };
    const result = await readOverview({ ...scope, view: { ...period, compare: true } });
    expect(result?.canCopy).toBe(false);
    expect(result?.plans[0]?.id).toBe(id);
    expect(result?.plans[0]).not.toHaveProperty('draft');
    expect(result?.plans[1]).toMatchObject({ id: current.id, draft: { version: 3 } });

    const source = { id, version: 4 };
    expect(await readCopyChoices({ ...scope, period, source })).toBeNull();
    const selected = { from: date, to: date };
    const other = { ...selected, serviceTypeId: crypto.randomUUID() };
    expect(await readCopyChoices({ ...scope, period: other, source })).toBeNull();
    expect(await readCopyChoices({ ...scope, period: selected, source })).toMatchObject([
      { title: 'Baptism' },
    ]);
  });

  test('returns shared songs once per overview column across 48 service times', async () => {
    const times = Array.from({ length: 48 }, (_, index) => ({
      id: index === 47 ? serviceId : crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: 0,
      label: '',
      time: `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
    }));
    const items = Array.from({ length: 200 }, (_, index) => ({
      ...baptism(serviceId),
      kind: 'song' as const,
      title: `Song ${index}`,
      serviceIds: index === 199 ? [serviceId] : null,
    }));
    const { id } = await create(period.from, times);
    const order = { targetMinutes: null, items };
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    await store.db.$client.query(
      `INSERT INTO planner_plan
        (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order)
        SELECT church_id, gen_random_uuid(), service_type_id, date + n, timezone, title, theme,
          scripture, venue, notes, times, service_order
        FROM planner_plan CROSS JOIN generate_series(1, 11) n WHERE id=$1`,
      [id],
    );
    const result = await overview();
    expect(result?.columns).toHaveLength(12);
    const bytes = Buffer.byteLength(JSON.stringify(result));
    test.info().annotations.push({ type: 'Overview bytes', description: String(bytes) });
    expect(bytes).toBeLessThan(512 * 1024);
    for (const column of result?.columns ?? []) {
      expect(column.music).toHaveLength(200);
      expect(column.music.at(-1)?.serviceIds).toEqual([serviceId]);
      expect(column.services).toHaveLength(48);
      expect(column.services[0]?.songs).toBe(199);
      expect(column.services.at(-1)).toMatchObject({ serviceId, songs: 200 });
    }
  });

  test('bounds order reads across a full year and comparison while retaining all duties and copy targets', async () => {
    const { db } = store;
    const { id } = await create(period.from);
    const previous = await create('2031-02-23');
    const periodEnd = '2032-03-01';
    const last = await create(periodEnd);
    const opening = { ...baptism(serviceId), kind: 'song', title: 'Light', key: 'G' } as const;
    const reading = { ...baptism(serviceId), kind: 'reading', title: 'Psalm 23' } as const;
    const order = { targetMinutes: null, items: [opening, reading, ...largeItems(serviceId, 198)] };
    expect(Buffer.byteLength(JSON.stringify(order))).toBeGreaterThan(1024 * 1024);
    expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
    // Daily plans for both periods, with weekly 200-item orders.
    await db.$client.query(
      `INSERT INTO planner_plan
        (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order)
        SELECT church_id, gen_random_uuid(), service_type_id, date + n, timezone, title, theme,
          scripture, venue, notes, times,
          CASE WHEN n % 7 = 0 THEN service_order ELSE '{"items":[],"targetMinutes":null}'::jsonb END
        FROM planner_plan CROSS JOIN generate_series(-366, 364) n WHERE id=$1 AND n NOT IN (-7, 0)`,
      [id],
    );
    await db.$client.query(
      "UPDATE planner_position SET name='Sound', status='accepted' WHERE plan_id=$1",
      [last.id],
    );
    const scope = { ...north, db, coordinatorId: 'editor' };
    const range = { ...period, to: periodEnd };
    const view = { ...range, compare: true };
    const client = await db.$client.connect();
    const { stream } = client.connection;
    const query = mock.method(client, 'query');
    client.release();
    if (!(stream instanceof Socket)) {
      throw new TypeError('Expected the test pool to use a PostgreSQL socket');
    }
    try {
      await readOverview({ ...scope, view: { ...period, to: period.from } });
      const count = query.mock.callCount();
      expect(count).toBeGreaterThan(0);
      query.mock.resetCalls();
      const before = stream.bytesRead;
      const result = await readOverview({ ...scope, view });
      const read = stream.bytesRead - before;
      const returned = Buffer.byteLength(JSON.stringify(result));
      test.info().annotations.push({
        type: 'Overview bytes',
        description: JSON.stringify({ database: read, response: returned }),
      });
      expect(read).toBeGreaterThan(0);
      expect(read).toBeLessThan(512 * 1024);
      expect(returned).toBeLessThan(512 * 1024);
      expect(query.mock.callCount()).toBe(count);
      if (!result?.team) {
        throw new Error('Missing coordinator overview');
      }
      expect(result.period).toEqual(range);
      expect(result.canCopy).toBe(true);
      expect(result.plans).toHaveLength(732);
      expect(result.columns).toHaveLength(12);
      expect(result.plans[359]).toMatchObject({ id: previous.id, coverage: { required: 1 } });
      expect(result.plans[366]).toMatchObject({ id, draft: { version: 4 } });
      expect(result.plans.at(-1)).toMatchObject({
        date: periodEnd,
        coverage: { required: 1, accepted: 1 },
        services: [{ coverage: { required: 0 } }, { coverage: { accepted: 1 } }],
      });
      expect(result.team.people.find((row) => row.userId === 'musician')).toMatchObject({
        assigned: 1,
        accepted: 1,
        dates: [period.from, periodEnd],
      });
      expect(result.team.roles.map((role) => role.name)).toEqual(['Piano', 'Sound']);
      const current = await readOverview({ ...scope, view: { ...view, column: id } });
      expect(current?.team).toEqual(result.team);
      expect(current?.columns).toHaveLength(12);
      expect(current?.columns[6]).toMatchObject({
        id,
        scripture: plan.scripture,
        music: [{ id: opening.id, title: 'Light', serviceIds: [serviceId] }],
        services: [
          { songs: 0, reading: '' },
          { songs: 1, openingId: opening.id, reading: 'Psalm 23' },
        ],
      });
      expect(JSON.stringify(current)).not.toMatch(/雪|Baptism|Fade/u);
      const filtered = await readOverview({ ...scope, view: { ...view, series: 'Other' } });
      expect(filtered?.columns).toEqual([]);
      expect(filtered?.team).toEqual(result.team);
      expect(filtered?.plans).toEqual(result.plans);
    } finally {
      query.mock.restore();
    }
    const sources = await readCopySources({ ...scope, period: range });
    expect(sources).toHaveLength(53);
    expect(sources).toContain(id);
    expect(sources).not.toContain(last.id);
    const source = { id, version: 4 };
    const lookup = { ...scope, period: range, source };
    const choices = await readCopyChoices(lookup);
    expect(choices).toHaveLength(200);
    expect(choices?.[0]).toMatchObject({ id: opening.id, times: ['11:00'] });
    expect(JSON.stringify(choices)).not.toMatch(/雪|Fade|Pastor|Mic 2/u);
    expect(await readCopyChoices({ ...lookup, ...reader })).toBeNull();
    expect(await readCopyChoices({ ...lookup, ...south })).toBeNull();
    expect(await readCopyChoices({ ...lookup, source: { id, version: 3 } })).toBeNull();
    const input = { source, destination: { id: last.id, version: 3 }, items: [opening.id] };
    expect(await copyItems({ ...scope, input })).toBe('ok');
    const final = await readOverview({ ...scope, view: { ...view, column: last.id } });
    expect(final?.columns.at(-1)).toMatchObject({
      id: last.id,
      music: [{ title: 'Light', serviceIds: [serviceId] }],
      services: [{ songs: 0 }, { songs: 1, coverage: { accepted: 1 } }],
    });
    expect(await readOverview({ ...scope, view: { ...view, to: '2032-03-02' } })).toBeNull();
  });

  test('rejects competing placements in stored drafts and templates before reuse', async () => {
    const { db } = store;
    const { id } = await create(period.from);
    const version = 3;
    const name = 'Conflicting songs';
    const template = { type: 'saveTemplate', name, id, version } as const;
    expect(await store.save(template)).toBe('ok');
    const setup = await store.read('templates');
    const templateId = setup?.templates?.find((row) => row.name === name)?.id ?? '';
    const rule = { ...recurrence, templateId };
    const review = await preview(rule);
    const slot = {
      ...baptism(''),
      serviceIds: null,
      kind: 'placeholder',
      title: '',
      placement: 'closing',
    };
    const items = [slot, { ...slot, id: crypto.randomUUID() }];
    const invalid = JSON.stringify({ items, targetMinutes: null });
    await db.$client.query('UPDATE planner_plan SET service_order=$1 WHERE id=$2', [invalid, id]);
    await db.$client.query('UPDATE planner_template SET service_order=$1 WHERE id=$2', [
      invalid,
      templateId,
    ]);
    const revisionId = await publish(db, newSong());
    const scope = { ...planner, publisher: { id: 'editor', name: 'Sam' } };
    const target = { id, version };
    const copy = { date: period.to, newId: crypto.randomUUID() };
    const changes: PlannerChange[] = [
      { type: 'publish', ...target, serviceTypeVersion: 1 },
      { type: 'appendSong', ...target, revisionId, key: 'G' },
      {
        type: 'plan',
        plan: { ...plan, ...target, date: period.from, times: plan.times.slice(0, 1) },
      },
      { type: 'copy', ...target, ...copy },
      { ...template, name: 'Another' },
      { type: 'useTemplate', id: templateId, ...copy },
    ];
    const results = await Promise.all(
      changes.map(async (change) => await store.save(change, scope)),
    );
    expect(results).toEqual(changes.map(() => 'invalid_order'));
    expect(await batch(rule)).toBe('invalid_order');
    expect(await batch(rule, review.fingerprint)).toBe('invalid_order');
    const result = await overview();
    expect(result?.plans).toMatchObject([{ id, draft: { version } }]);
  });

  test('keeps grouped leader links and placements in copies and recurring drafts', async () => {
    const target = await create(period.from);
    const { id, positionId } = target;
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(id);
    expect(await schedule({ ...target, type: 'regroup', version: 5, group: 'Worship' })).toBe('ok');
    const item: OrderItem = {
      ...baptism(serviceId),
      positionId,
      kind: 'song',
      placement: 'response',
    };
    const closing: OrderItem = {
      ...baptism(''),
      serviceIds: null,
      kind: 'placeholder',
      title: '',
      placement: 'closing',
    };
    const order = { items: [item, closing], targetMinutes: null };
    expect(await store.save({ type: 'order', id, version: 6, order })).toBe('ok');
    const copy = crypto.randomUUID();
    const reused = crypto.randomUUID();
    expect(
      await store.save({ type: 'copy', id, version: 7, newId: copy, date: '2031-03-09' }),
    ).toBe('ok');
    const name = 'Grouped roles';
    expect(await store.save({ type: 'saveTemplate', name, id, version: 7 })).toBe('ok');
    const templates = await store.read('templates');
    const templateId = templates?.templates?.find((row) => row.name === name)?.id ?? '';
    const use = { type: 'useTemplate', id: templateId, newId: reused, date: '2031-03-16' } as const;
    expect(await store.save(use)).toBe('ok');
    const rule = { ...recurrence, templateId };
    const review = await preview(rule);
    expect(await batch(rule, review.fingerprint)).toBe('ok');
    const result = await overview();
    const drafts = result?.columns.filter((row) => row.id !== id) ?? [];
    expect(drafts).toHaveLength(4);
    for (const row of drafts) {
      expect(row.music).toMatchObject([
        { placement: 'response', kind: 'song', serviceIds: [row.services[1]?.serviceId] },
        { placement: 'closing', kind: 'placeholder', serviceIds: null },
      ]);
    }
    const positions = await Promise.all(
      drafts.map(async (row) => {
        const draft = await detail(row.id);
        const slot = draft?.team?.positions[0];
        expect(slot).toMatchObject({ name: 'Piano', group: 'Worship', status: 'open' });
        expect(slot?.serviceId).not.toBe(serviceId);
        expect(draft?.active?.order.items[0]).toMatchObject({
          positionId: slot?.id,
          serviceIds: [slot?.serviceId],
          leader: 'Piano',
        });
        return slot?.id;
      }),
    );
    expect(new Set([positionId, ...positions]).size).toBe(5);
    const assigned = await store.db.$client.query(`
      SELECT id FROM planner_position
      WHERE user_id IS NOT NULL OR membership IS NOT NULL OR request_id IS NOT NULL
        OR status IS NOT NULL OR responded_at IS NOT NULL
    `);
    expect(assigned.rows).toEqual([{ id: positionId }]);
    expect(deliveries).toHaveLength(1);
  });

  test('reuses legacy template JSON in individual and recurring drafts', async () => {
    const { id } = await create(period.from);
    const name = 'Legacy roles';
    expect(await store.save({ type: 'saveTemplate', name, id, version: 3 })).toBe('ok');
    const templates = await store.read('templates');
    const templateId = templates?.templates?.find((row) => row.name === name)?.id ?? '';
    await store.db.$client.query(
      "UPDATE planner_template SET positions = positions #- '{0,group}' WHERE id=$1",
      [templateId],
    );
    const newId = crypto.randomUUID();
    expect(
      await store.save({ type: 'useTemplate', id: templateId, newId, date: '2031-03-09' }),
    ).toBe('ok');
    const rule = { ...recurrence, templateId, end: { count: 3 } };
    const review = await preview(rule);
    expect(await batch(rule, review.fingerprint)).toBe('ok');
    const result = await overview();
    const drafts = result?.plans.filter((row) => row.id !== id) ?? [];
    expect(drafts).toHaveLength(2);
    const plans = await Promise.all(drafts.map(async (row) => await detail(row.id)));
    for (const draft of plans) {
      expect(draft?.team?.positions).toMatchObject([
        { name: 'Piano', group: null, status: 'open' },
      ]);
    }
  });

  test('rotates noncontiguous selected plans without changing a gap or another plan that day', async () => {
    const open = async (date: string) => {
      const target = await create(date);
      expect(await schedule({ ...target, type: 'assign', version: 3, userId: null })).toBe('ok');
      return { id: target.id, version: 4 };
    };
    const first = await open(period.from);
    const gap = await open('2031-03-09');
    const last = await open('2031-03-16');
    const other = await create(period.from);
    const input = {
      ...period,
      type: 'rotate',
      plans: [last, first],
      name: 'Piano',
      time: '11:00',
      every: 1,
      users: ['musician', 'editor'],
    };
    const scope = {
      ...north,
      db: store.db,
      locale: 'en',
      coordinatorId: 'editor',
      upcomingServicesOnly: true,
    };
    const review = await planBatch({ ...scope, input });
    if (typeof review === 'string') {
      throw new TypeError(review);
    }
    expect(review.dates).toMatchObject([
      { plan: { id: first.id, times: ['11:00'] }, userId: 'musician', warnings: { overlap: true } },
      { plan: { id: last.id, times: ['11:00'] }, userId: 'editor' },
    ]);
    const alternate = await preview({ ...input, every: 2 });
    expect(alternate.dates.map((row) => row.plan?.id)).toEqual([first.id]);
    expect(await batch({ ...input, plans: [] })).toBe('invalid');
    expect(await batch({ ...input, plans: [first, first] })).toBe('invalid');
    expect(await batch({ ...input, plans: [first, { ...last, version: 3 }] })).toBe('conflict');
    expect(await batch({ ...input, to: '2031-03-09' })).toBe('conflict');
    expect(await batch({ ...input, plans: [first, gap] }, review.fingerprint)).toBe('conflict');
    expect(await planBatch({ ...scope, input, fingerprint: review.fingerprint })).toBe('ok');
    expect(await batch(input, review.fingerprint)).toBe('conflict');
    expect(await detail(gap.id)).toMatchObject({
      active: { version: gap.version },
      team: { positions: [{ status: 'open' }] },
    });
    expect(await detail(other.id)).toMatchObject({ active: { version: 3 } });
    expect(deliveries).toHaveLength(0);

    const matrix = await overview(north, 'editor');
    const plans = matrix ? selectablePlans(matrix).map(planTarget) : [];
    const mail = {
      plans: plans.filter((row) => [first.id, last.id].includes(row.id)),
      audience: 'request',
    };
    const previewed = await previewMailing({ ...scope, input: mail });
    expect(previewed?.recipients).toHaveLength(2);
    const request = {
      ...mail,
      nonce: crypto.randomUUID(),
      body: '',
      fingerprint: previewed?.fingerprint,
    };
    expect(await sendMailing({ ...scope, input: request })).toBe('ok');
    expect(await sendMailing({ ...scope, input: request })).toBe('conflict');
    expect(await detail(other.id)).toMatchObject({
      active: { version: 3 },
      team: { positions: [{ status: 'assigned' }] },
    });
    expect(await detail(first.id)).toMatchObject({ team: { positions: [{ status: 'pending' }] } });
    expect(await detail(last.id)).toMatchObject({ team: { positions: [{ status: 'pending' }] } });
  });

  test('keeps proposals and skips in turn order across plans on the same day', async () => {
    const date = period.from;
    const morning = { ...plan, id: '00000000-0000-4000-8000-000000000001', date, title: 'Morning' };
    const evening = {
      ...morning,
      id: '00000000-0000-4000-8000-000000000002',
      title: 'Evening',
      times: plan.times
        .filter((slot) => slot.id === serviceId)
        .map((slot) => ({ ...slot, time: '18:00' })),
    };
    const add = { type: 'position', name: 'Host', version: 1, serviceId: null } as const;
    expect(await store.save({ type: 'plan', plan: morning })).toBe('ok');
    expect(await store.save({ type: 'plan', plan: evening })).toBe('ok');
    expect(await schedule({ ...add, id: morning.id })).toBe('ok');
    expect(await schedule({ ...add, id: evening.id })).toBe('ok');
    const later = await detail(evening.id);
    const positionId = later?.team?.positions[0]?.id ?? '';
    const target = { id: evening.id, version: 2, positionId };
    expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
    const rotation = {
      ...period,
      type: 'rotate',
      plans: [
        { id: morning.id, version: 2 },
        { id: evening.id, version: 3 },
      ],
      name: 'Host',
      time: null,
      every: 1,
      users: ['editor', 'musician'],
    };
    const review = await preview(rotation);
    expect(review.dates).toMatchObject([
      {
        date,
        plan: { id: morning.id, title: morning.title, times: ['09:00', '11:00'] },
        userId: 'editor',
      },
      { date, plan: { id: evening.id, title: evening.title, times: ['18:00'] }, skip: 'occupied' },
    ]);
    expect(await batch(rotation, review.fingerprint)).toBe('ok');
    const assigned = await detail(morning.id);
    const skipped = await detail(evening.id);
    expect(assigned?.team?.positions).toMatchObject([
      { serviceId: null, volunteer: { userId: 'editor' } },
    ]);
    expect(skipped?.team?.positions).toMatchObject([
      { serviceId: null, volunteer: { userId: 'musician' } },
    ]);
    expect(assigned?.team?.positions[0]?.serviceIds).toBeUndefined();
    expect(skipped?.team?.positions[0]?.serviceIds).toBeUndefined();
  });

  test('reviews and rotates one group and time while skipping duplicate positions', async () => {
    const { id } = await create(period.from);
    const role = { name: 'Piano', time: '11:00', serviceTypeId: serviceType.id };
    const add = { type: 'position', name: role.name, id, serviceId } as const;
    expect(await schedule({ ...add, version: 3, group: '  Worship  ' })).toBe('ok');
    expect(await schedule({ ...add, version: 4, group: 'Production' })).toBe('ok');
    expect(await schedule({ ...add, version: 5, serviceId: null, group: 'Worship' })).toBe('ok');
    const other = await create(period.to);
    const duplicate = { ...add, id: other.id, group: 'Worship' };
    expect(await schedule({ ...duplicate, version: 3 })).toBe('ok');
    expect(await schedule({ ...duplicate, version: 4 })).toBe('ok');
    const result = await overview(north, 'editor');
    const roles = result?.team?.roles;
    expect(roles).toHaveLength(4);
    expect(roles).toEqual(
      expect.arrayContaining([
        { ...role, group: null },
        { ...role, group: 'Worship' },
        { ...role, group: 'Production' },
        { ...role, group: 'Worship', time: null },
      ]),
    );
    const restricted = await overview(north, 'musician');
    expect(restricted?.team).toBeUndefined();
    const plans = result ? selectablePlans(result).map(planTarget) : [];
    const rotation = { type: 'rotate', ...period, ...role, plans, every: 1, users: ['editor'] };
    const ungrouped = await preview(rotation);
    expect(ungrouped.dates).toMatchObject([
      { date: period.from, plan: { id, times: ['11:00'] }, skip: 'occupied' },
      { date: period.to, plan: { id: other.id, times: ['11:00'] }, skip: 'occupied' },
    ]);
    const blank = await preview({ ...rotation, group: ' ' });
    expect(blank.fingerprint).toBe(ungrouped.fingerprint);
    const input = { ...rotation, group: 'Worship' };
    const review = await preview(input);
    expect(review.role).toEqual({ ...role, group: 'Worship' });
    expect(review.dates).toMatchObject([
      { date: period.from, userId: 'editor' },
      { date: period.to, plan: { id: other.id, times: ['11:00'] }, skip: 'ambiguous' },
    ]);
    expect(await batch({ ...input, group: 'Production' }, review.fingerprint)).toBe('conflict');
    expect(await batch(input, review.fingerprint)).toBe('ok');
    const assigned = await store.db.$client.query(`
      SELECT plan_id, group_label, service_id, status FROM planner_position WHERE user_id='editor'
    `);
    expect(assigned.rows).toEqual([
      { plan_id: id, group_label: 'Worship', service_id: serviceId, status: 'assigned' },
    ]);
    expect(deliveries).toHaveLength(0);
  });

  test('copies a leader only to a unique destination in the same group', async () => {
    const first = await create(period.from);
    const second = await create(period.to);
    expect(await schedule({ ...first, type: 'regroup', version: 3, group: 'Worship' })).toBe('ok');
    const item = { ...baptism(serviceId), positionId: first.positionId };
    const order = { items: [item], targetMinutes: null };
    expect(await store.save({ type: 'order', id: first.id, version: 4, order })).toBe('ok');
    const source = { id: first.id, version: 5 };
    const copy = async (version: number) =>
      await copyItems({
        db: store.db,
        ...north,
        input: { source, destination: { id: second.id, version }, items: [item.id] },
      });
    expect(await copy(3)).toBe('copy_mismatch');
    const add = {
      type: 'position',
      name: 'Piano',
      group: 'Worship',
      id: second.id,
      serviceId,
    } as const;
    expect(await schedule({ ...add, version: 3 })).toBe('ok');
    expect(await copy(4)).toBe('ok');
    const destination = await detail(second.id);
    const match = destination?.team?.positions.find((row) => row.group === 'Worship');
    expect(match?.id).toBeTruthy();
    expect(destination?.active?.order.items[0]?.positionId).toBe(match?.id);
    expect(await schedule({ ...add, version: 5 })).toBe('ok');
    expect(await copy(6)).toBe('copy_mismatch');
    const unchanged = await detail(second.id);
    expect(unchanged?.active?.order.items).toHaveLength(1);
  });

  test('shares rehearsal and arrival times across consecutive services without overlap warnings', async () => {
    const times = plan.times.map((slot) =>
      slot.time === '09:00' ? { ...slot, minutes: 120 } : slot,
    );
    const late = await create(period.from, times);
    const early = {
      id: late.id,
      type: 'position',
      version: 3,
      name: 'Piano',
      serviceId: times.find((slot) => slot.time === '09:00')?.id ?? '',
    } as const;
    expect(await schedule(early)).toBe('ok');
    const rotation = {
      type: 'rotate',
      ...period,
      plans: [{ id: late.id, version: 4 }],
      name: early.name,
      time: '09:00',
      every: 1,
      users: ['musician'],
    };
    const review = await preview(rotation);
    expect(review.dates).toMatchObject([{ warnings: { overlap: false } }]);
    expect(await batch(rotation, review.fingerprint)).toBe('ok');
    const draft = await detail(late.id);
    const positions = draft?.team?.positions;
    expect(positions).toMatchObject([{ overlap: false }, { overlap: false }]);
    expect(await openings()).toMatchObject([
      { position: { overlap: false } },
      { position: { overlap: false } },
    ]);
    const positionId = positions?.find((row) => row.serviceId === early.serviceId)?.id ?? '';
    expect(await schedule({ ...late, type: 'request', version: 5 })).toBe('ok');
    expect(await schedule({ id: late.id, positionId, type: 'request', version: 6 })).toBe('ok');
    const inbox = await personal();
    expect(inbox?.duties).toMatchObject([{ overlap: false }, { overlap: false }]);
  });

  async function assignTeardown(mode: string) {
    const date = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const teardown = {
      id: crypto.randomUUID(),
      kind: 'teardown' as const,
      optIn: true,
      dayOffset: 6,
      time: '13:00',
      label: '',
    };
    const times = [...plan.times, teardown];
    const { id } = plan;
    expect(await store.save({ type: 'plan', plan: { ...plan, date, times } })).toBe('ok');
    const add = { type: 'position' as const, version: 1, name: 'Production', id, serviceId };
    expect(await schedule(add)).toBe('conflict');
    expect(await schedule({ ...add, calls: { [teardown.id]: true } })).toBe('ok');
    const board = await detail(id);
    expect(board?.team?.withdrawOnly).toBeUndefined();
    const positionId = board?.team?.positions[0]?.id ?? '';
    const target = { id, positionId };
    expect(await openings()).toMatchObject([{ calls: [{ kind: 'teardown' }] }]);
    if (mode === 'rotation') {
      const input = {
        type: 'rotate',
        plans: [{ id, version: 2 }],
        from: date,
        to: date,
        serviceTypeId: serviceType.id,
        name: add.name,
        time: '11:00',
        every: 1,
        users: ['musician'],
      };
      const review = await preview(input);
      expect(review.dates[0]?.plan).toMatchObject({ times: [], calls: [{ kind: 'teardown' }] });
      expect(await batch(input, review.fingerprint)).toBe('ok');
    } else {
      expect(await schedule({ ...target, type: 'assign', userId: 'musician', version: 2 })).toBe(
        'ok',
      );
    }
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(await personal()).toMatchObject({ duties: [{ times: [{ id: teardown.id }] }] });
    await accept(id);
    const history = await readOverview({
      ...north,
      db: store.db,
      coordinatorId: 'editor',
      view: { from: date, to: date },
    });
    expect(history?.team?.people.find((person) => person.userId === 'musician')).toMatchObject({
      accepted: 1,
      dates: [],
    });
    const token = (await calendar('generate')) ?? '';
    expect(await readCalendar(store.db, token)).toMatchObject({ events: [{ kind: 'teardown' }] });
  }

  for (const mode of ['manual assignment', 'rotation']) {
    test(`keeps only an assigned teardown active after the plan ends with ${mode}`, async () => {
      await assignTeardown(mode);
    });
  }

  test('schedules a future rehearsal after the service date', async () => {
    const date = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const times = plan.times.map((slot) =>
      slot.kind === 'rehearsal' ? { ...slot, dayOffset: 4 } : slot,
    );
    const target = await create(date, times);
    expect(await schedule({ ...target, type: 'assign', version: 3, userId: null })).toBe('ok');
    const rotation = {
      type: 'rotate',
      plans: [{ id: target.id, version: 4 }],
      from: date,
      to: date,
      serviceTypeId: serviceType.id,
      name: 'Piano',
      time: null,
      starts: [],
      every: 1,
      users: ['musician'],
    };
    const scope = { ...north, db: store.db, coordinatorId: 'editor', upcomingServicesOnly: true };
    const matrix = await readOverview({ ...scope, view: { from: date, to: date } });
    expect(matrix?.plans[0]?.draft).toBeUndefined();
    expect(await planBatch({ ...scope, input: rotation })).toBe('conflict');
    // Individual scheduling can still cover an upcoming call after the last service.
    const unrestricted = await preview({ ...rotation, starts: undefined });
    expect(unrestricted.dates).toEqual([]);
    const review = await preview(rotation);
    expect(review.dates).toMatchObject([{ date, userId: 'musician' }]);
    expect(await batch(rotation, review.fingerprint)).toBe('ok');
    const input = { plans: [{ id: target.id, version: 5 }], audience: 'request' };
    expect(await previewMailing({ ...scope, input })).toMatchObject({ recipients: [] });
    expect(await openings()).toMatchObject([{ planId: target.id }]);
    expect(await schedule({ ...target, type: 'request', version: 5 })).toBe('ok');
    expect(await schedule({ ...target, type: 'retry', version: 6 })).toBe('ok');
    expect(await schedule({ ...target, type: 'remind', version: 7 })).toBe('ok');
    expect(await personal()).toMatchObject({
      duties: [{ times: [{ kind: 'rehearsal', dayOffset: 4 }] }],
    });
    await accept(target.id);
    expect(await openings()).toEqual([]);
  });

  function betweenServices() {
    // Keep local time between 06:00 and 18:00 regardless of when the test runs.
    const now = new Date();
    const hour = now.getUTCHours();
    const timezone = hour >= 6 && hour < 18 ? 'UTC' : 'Pacific/Tarawa';
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
    const times = plan.times
      .filter((slot) => slot.kind === 'service')
      .map((slot) => ({ ...slot, time: slot.id === serviceId ? '03:00' : '22:00' }));
    return { date, timezone, times };
  }

  test('features an in-progress service before a later start on the same plan', async () => {
    const { date, timezone, times } = betweenServices();
    const live = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      dayOffset: 0,
      minutes: 780,
      time: '06:00',
      label: '',
    };
    const draft = { ...plan, date, timezone, times: [...times, live] };
    expect(await store.save({ type: 'plan', plan: draft })).toBe('ok');
    const index = await store.read(upcoming);
    expect(index?.plans[0]?.nextService).toMatchObject({
      serviceId: live.id,
      otherServices: [
        { date, time: '03:00' },
        { date, time: '22:00' },
      ],
    });
  });

  test('keeps coverage and position links consistent after the first service ends', async () => {
    const { db } = store;
    const { date, timezone, times } = betweenServices();
    const evening = times.find((slot) => slot.id !== serviceId)?.id;
    expect(await store.save({ type: 'plan', plan: { ...plan, date, timezone, times } })).toBe('ok');
    await db.$client.query(
      `INSERT INTO planner_position
        (church_id, plan_id, id, name, service_id, user_id, membership, status) VALUES
        ('north', $1, gen_random_uuid(), 'Door', $2, null, null, null),
        ('north', $1, gen_random_uuid(), 'Piano', $2, 'musician', '["b","direct"]', 'assigned'),
        ('north', $1, gen_random_uuid(), 'Reader', $2, 'musician', '["b","direct"]', 'declined'),
        ('north', $1, gen_random_uuid(), 'Sound', $2, 'musician', 'former', 'accepted'),
        ('north', $1, gen_random_uuid(), 'Slides', null, 'editor', '["a",null]', 'accepted'),
        ('north', $1, gen_random_uuid(), 'Host', $3, null, null, null)`,
      [plan.id, serviceId, evening],
    );
    const scope = { ...north, db, coordinatorId: 'editor' };
    const snapshot = await detail(plan.id);
    const matrix = await readOverview({ ...scope, view: { from: date, to: date } });
    const summary = matrix?.columns[0];
    expect(matrix).toMatchObject({
      team: { roles: [{ name: 'Host' }, { name: 'Slides' }] },
      plans: [{ draft: { roleIndexes: [0, 1] } }],
    });
    const coverage = { required: 6, accepted: 1 };
    const agenda = await readAsCoordinator(upcoming);
    expect(agenda).toMatchObject({ plans: [{ coverage }] });
    const staffing = agenda?.plans[0]?.nextService?.staffing;
    expect(staffing?.vacancies).toMatchObject([{ name: 'Host', serviceId: evening }]);
    expect(staffing?.requests).toBeUndefined();
    expect(summary?.coverage).toEqual(coverage);
    expect(summary?.services.map((slot) => slot.coverage)).toEqual([
      { required: 5, accepted: 1 },
      { required: 2, accepted: 1 },
    ]);
    expect(snapshot?.team?.endedServiceIds).toEqual([serviceId]);
    expect(snapshot?.team?.positions).toHaveLength(coverage.required);
    const links =
      summary?.services.flatMap((slot) =>
        (slot.roles ?? []).map((role) => ({ role, serviceId: slot.serviceId })),
      ) ?? [];
    expect(links).toHaveLength(7);
    await Promise.all(
      links.map(async ({ role, serviceId: selected }) => {
        const linked = await readPlanner({
          ...scope,
          view: {
            ...upcoming,
            plan: plan.id,
            panel: 'teams',
            serviceId: selected,
            positionId: role.id,
          },
        });
        const entry = linked?.team?.positions.find((row) => row.id === role.id);
        expect(entry).toMatchObject({ serviceId: role.serviceId, status: role.status });
      }),
    );
    expect(await openings()).toMatchObject([{ position: { name: 'Host' } }]);

    await db.$client.query("UPDATE planner_plan SET date='2021-03-07' WHERE id=$1", [plan.id]);
    await db.$client.query("UPDATE planner_position SET membership='former' WHERE name='Piano'");
    const ended = await readPlanner({ ...scope, view: { ...past, plan: plan.id, panel: 'teams' } });
    expect(await readAsCoordinator(past)).toMatchObject({ plans: [{ coverage }] });
    expect(ended?.team?.positions).toHaveLength(coverage.required);
    expect(ended?.team?.positions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Sound', status: 'revoked', locksSchedule: true }),
        expect.objectContaining({ name: 'Piano', status: 'revoked', locksSchedule: false }),
      ]),
    );
    expect(await openings()).toEqual([]);
  });

  const clearEnded = async (status: 'assigned' | 'declined') => {
    const { date, timezone, times } = betweenServices();
    const prepare = status === 'declined' ? decline : create;
    const { id, positionId } = await prepare('2031-03-02', times);
    await store.db.$client.query('UPDATE planner_plan SET date=$1, timezone=$2', [date, timezone]);
    const version = status === 'declined' ? 5 : 3;
    const target = { id, positionId, version };
    expect(await schedule({ ...target, type: 'request' })).toBe('conflict');
    expect(await schedule({ ...target, type: 'assign', userId: 'editor' })).toBe('conflict');
    expect(await schedule({ ...target, type: 'remove' })).toBe('conflict');
    expect(await schedule({ ...target, type: 'assign', userId: null })).toBe('ok');
    expect(await schedule({ ...target, type: 'remove', version: version + 1 })).toBe('ok');
    const evening = times.filter((slot) => slot.id !== serviceId);
    const edit = { ...plan, id, date, timezone, times: evening, version: version + 2 };
    expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
    expect(await detail(id)).toMatchObject({ active: { times: evening }, team: { positions: [] } });
  };

  for (const status of ['assigned', 'declined'] as const) {
    test(`clears an ended ${status} position before removing its time`, async () => {
      await clearEnded(status);
    });
  }

  test('removes a withdrawn morning position and its time while keeping the evening service', async () => {
    const { date, timezone, times } = betweenServices();
    const target = await create('2031-03-02', times);
    const unsent = await create('2031-03-09', times);
    const { id } = target;
    expect(await schedule({ ...target, type: 'remove', version: 3 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const inbox = await personal();
    const requestId = inbox?.duties[0]?.requestId ?? '';

    await store.db.$client.query('UPDATE planner_plan SET date=$1, timezone=$2', [date, timezone]);
    const draft = await detail(id);
    expect(draft?.team).toMatchObject({
      endedServiceIds: [serviceId],
      positions: [{ status: 'pending', canRetry: false, canRemind: false }],
    });
    expect(await personal()).toMatchObject({ duties: [] });
    expect(await openings()).toEqual([]);
    expect(await schedule({ ...unsent, type: 'request', version: 3 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('conflict');
    await store.db.$client.query("UPDATE planner_delivery SET outcome='sent'");
    expect(await schedule({ ...target, type: 'remind', version: 4 })).toBe('conflict');
    const reply = { type: 'respond', id, requestId, response: 'accepted' } as const;
    expect(await schedule(reply, 'musician')).toBe('conflict');
    expect(await schedule({ ...target, type: 'remove', version: 4 })).toBe('conflict');
    expect(await schedule({ ...target, type: 'assign', version: 4, userId: null })).toBe('ok');
    const cleared = await detail(id);
    expect(cleared?.team?.positions).toMatchObject([{ id: target.positionId, status: 'open' }]);
    expect(await openings()).toEqual([]);
    expect(await candidates({ ...target, version: 5 })).toBeNull();
    expect(await schedule({ ...target, type: 'assign', version: 5, userId: 'editor' })).toBe(
      'conflict',
    );
    const rotation = await preview({
      type: 'rotate',
      plans: [{ id, version: 5 }],
      from: date,
      to: date,
      serviceTypeId: serviceType.id,
      name: 'Piano',
      time: '03:00',
      every: 1,
      users: ['musician'],
    });
    expect(rotation.dates).toEqual([]);
    const add = { type: 'position', name: 'Choir', id, version: 5, serviceId } as const;
    expect(await schedule(add)).toBe('conflict');
    expect(await schedule({ ...add, serviceId: null })).toBe('ok');
    expect(await openings()).toMatchObject([{ position: { name: 'Choir' } }]);
    const evening = times.filter((slot) => slot.id !== serviceId);
    const edit = { ...plan, id, date, timezone, times: evening };
    expect(await store.save({ type: 'plan', plan: { ...edit, version: 6 } })).toBe(
      'position_in_use',
    );
    const remove = { ...target, type: 'remove', version: 6 } as const;
    expect(await schedule(remove, 'musician')).toBe('unavailable');
    expect(await schedule({ ...remove, version: 5 })).toBe('conflict');
    expect(await schedule(remove)).toBe('ok');
    expect(await store.save({ type: 'plan', plan: { ...edit, version: 7 } })).toBe('ok');
    const saved = await detail(id);
    expect(saved?.active?.times).toEqual(evening);
    expect(saved?.team?.positions).toMatchObject([{ name: 'Choir' }]);
    expect(deliveries).toHaveLength(1);
  });

  test('protects a never-filled position on a past plan until its leader link is cleared', async () => {
    const { id } = plan;
    expect(await store.save({ type: 'plan', plan: { ...plan, date: '2031-03-02' } })).toBe('ok');
    expect(await schedule({ type: 'position', name: 'Host', id, version: 1, serviceId })).toBe(
      'ok',
    );
    const draft = await detail(id);
    const positionId = draft?.team?.positions[0]?.id ?? '';
    const order = { items: [{ ...baptism(serviceId), positionId }], targetMinutes: null };
    expect(await store.save({ type: 'order', id, version: 2, order })).toBe('ok');
    expect(await store.save({ type: 'plan', plan: { ...plan, version: 3 } })).toBe('ok');
    const ended = await detail(id);
    expect(ended?.team).toMatchObject({
      withdrawOnly: true,
      positions: [{ id: positionId, status: 'open' }],
    });
    expect(await openings()).toEqual([]);
    const remove = { type: 'remove', id, positionId, version: 4 } as const;
    expect(await schedule(remove)).toBe('position_in_use');
    const cleared = { ...order, items: [] };
    expect(await store.save({ type: 'order', id, version: 4, order: cleared })).toBe('ok');
    expect(await schedule({ ...remove, version: 5 })).toBe('ok');
    const saved = await detail(id);
    expect(saved?.leaders).toEqual([]);
  });

  test('bounds recurring order writes and rolls back earlier dates on a late failure', async () => {
    const { id } = plan;
    const order = { items: largeItems(serviceId, 100), targetMinutes: null };
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
    expect(await store.save({ type: 'order', id, version: 1, order })).toBe('ok');
    expect(await store.save({ type: 'saveTemplate', name: 'Large', id, version: 2 })).toBe('ok');
    const templates = await store.read('templates');
    const templateId = templates?.templates?.find((row) => row.name === 'Large')?.id;
    const input = { ...recurrence, templateId };
    const { fingerprint } = await preview(input);
    const client = await store.db.$client.connect();
    await client.query(
      "ALTER TABLE planner_plan ADD CONSTRAINT last_day CHECK (date <> '2031-03-30')",
    );
    const queries = mock.method(client, 'query');
    client.release();
    try {
      await expect(batch(input, fingerprint)).rejects.toMatchObject({
        cause: { constraint: 'last_day' },
      });
      const sizes = queries.mock.calls.map((call) =>
        Buffer.byteLength(JSON.stringify(call.arguments)),
      );
      expect(sizes.filter((size) => size > 512 * 1024)).toHaveLength(5);
      expect(Math.max(...sizes)).toBeLessThan(1024 * 1024);
    } finally {
      queries.mock.restore();
      await store.db.$client.query('ALTER TABLE planner_plan DROP CONSTRAINT last_day');
    }
    const rolledBack = await overview();
    expect(rolledBack?.plans).toEqual([]);
    expect(await batch(input, fingerprint)).toBe('ok');
    const saved = await overview();
    expect(saved?.plans).toHaveLength(5);
  });

  test('creates reviewed drafts across DST once and isolates published metadata from later edits', async () => {
    const { db } = store;
    const gap = { ...serviceType, id: crypto.randomUUID(), name: 'Night', time: '02:30' };
    expect(await store.save({ type: 'serviceType', serviceType: gap })).toBe('ok');
    expect(await batch({ ...recurrence, serviceTypeId: gap.id })).toBe('invalid_time');
    expect(await batch({ ...recurrence, first: '2020-03-01' })).toBe('invalid_range');
    expect(await planBatch({ db, ...reader, input: recurrence })).toBe('unavailable');
    expect(await planBatch({ db, ...south, input: recurrence })).toBe('unavailable');
    const review = await preview(recurrence);
    const empty = await overview();
    expect(empty?.plans).toEqual([]);
    const input = {
      ...recurrence,
      lessons: { [period.from]: { theme: 'Freedom', scripture: 'Exodus 1' } },
    };
    const invalid = { ...input, lessons: { '2035-01-01': { theme: '', scripture: '' } } };
    expect(await batch(invalid, review.fingerprint)).toBe('invalid');
    expect(await batch(input, review.fingerprint)).toBe('ok');
    expect(await batch(input, review.fingerprint)).toBe('conflict');
    expect(await batch(recurrence, review.fingerprint)).toBe('conflict');
    const repeated = await preview(recurrence);
    expect(repeated.dates.every((row) => row.skip === 'duplicate_date')).toBeTruthy();
    const draft = await overview();
    expect(draft?.plans).toHaveLength(5);
    expect(draft?.columns[0]).toMatchObject({
      series: 'Exodus',
      season: 'Lent',
      theme: 'Freedom',
      scripture: 'Exodus 1',
      services: [{ time: '09:00', reading: '' }],
    });
    const unpublished = await overview(reader);
    expect(unpublished?.plans).toEqual([]);
    const id = draft?.plans[0]?.id ?? '';
    const start = async (index: number) => {
      const result = await detail(draft?.plans[index]?.id ?? '');
      return Object.values(result?.active?.starts ?? {})[0] ?? 0;
    };
    expect((await start(1)) - (await start(0))).toBe(167 * 3_600_000);
    expect(
      await changePlanner({
        db,
        ...north,
        publisher: { id: 'editor', name: 'Sam' },
        change: { type: 'publish', id, version: 1, serviceTypeVersion: 1 },
      }),
    ).toBe('ok');
    expect(
      await store.save({
        type: 'plan',
        plan: {
          ...plan,
          id,
          date: period.from,
          series: 'Unpublished',
          speaker: 'Draft speaker',
          version: 2,
        },
      }),
    ).toBe('ok');
    const visible = await overview(reader, 'editor');
    expect(visible?.plans).toHaveLength(1);
    expect(visible?.plans[0]?.series).toBe('Exodus');
    expect(JSON.stringify(visible)).not.toMatch(
      /Unpublished|Draft speaker|coverage|requestId|volunteers|draft|team|Private/u,
    );
    const restricted = await overview(north, 'musician');
    expect(restricted?.team).toBeUndefined();
    const otherChurch = await overview(south);
    expect(otherChurch?.plans).toEqual([]);
    const history = await readOverview({
      db,
      ...north,
      view: { from: '2031-03-09', to: '2031-03-15', compare: true },
    });
    expect(history?.plans.map((row) => row.date)).toEqual(['2031-03-02', '2031-03-09']);
  });

  test('rotates consecutive weeks with warnings and never replaces an accepted position or sends requests', async () => {
    const target = await create(period.from);
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    await accept(target.id);
    expect(
      await store.save({ type: 'saveTemplate', name: 'Rotation', id: target.id, version: 5 }),
    ).toBe('ok');
    const templates = await store.read('templates');
    const templateId = templates?.templates?.find((row) => row.name === 'Rotation')?.id;
    const rule = { ...recurrence, templateId };
    const review = await preview(rule);
    expect(review.dates[0]?.skip).toBe('duplicate_date');
    expect(await batch(rule, review.fingerprint)).toBe('ok');
    const extra = await create(
      '2031-04-06',
      plan.times.map((slot) => (slot.kind === 'rehearsal' ? { ...slot, dayOffset: -25 } : slot)),
    );
    expect(extra.id).not.toBe(target.id);
    const matrix = await overview();
    const rotation = {
      plans: matrix ? selectablePlans(matrix).map(planTarget) : [],
      type: 'rotate',
      ...period,
      name: 'Piano',
      time: '11:00',
      every: 1,
      users: ['musician', 'editor'],
    };
    expect(await batch(rotation, undefined, 'musician')).toBe('unavailable');
    expect(await batch({ ...rotation, users: ['outsider'] })).toBe('unavailable');
    const stale = await preview(rotation);
    expect(
      await schedule({ type: 'availability', date: '2031-03-12', unavailable: true }, 'musician'),
    ).toBe('ok');
    expect(await batch(rotation, stale.fingerprint)).toBe('conflict');
    const current = await preview(rotation);
    expect(current.dates).toMatchObject([
      { date: period.from, skip: 'occupied' },
      { date: '2031-03-09', userId: 'editor' },
      { date: '2031-03-16', userId: 'musician', warnings: { unavailable: true, overlap: true } },
      { date: '2031-03-23', userId: 'editor' },
      { date: '2031-03-30', userId: 'musician' },
    ]);
    expect(await batch(rotation, current.fingerprint)).toBe('ok');
    expect(await batch(rotation, current.fingerprint)).toBe('conflict');
    const stats = await overview(north, 'editor');
    expect(stats?.plans[0]?.services.map((slot) => slot.coverage)).toEqual([
      { accepted: 0, required: 0 },
      { accepted: 1, required: 1 },
    ]);
    expect(stats?.team?.people.find((row) => row.userId === 'musician')).toMatchObject({
      accepted: 1,
      assigned: 2,
      dates: ['2031-03-02', '2031-03-16', '2031-03-30'],
    });
    const inbox = await personal();
    expect(inbox?.duties).toHaveLength(1);
    expect(deliveries).toHaveLength(1);
    const unpublished = await overview(reader);
    expect(unpublished?.plans).toEqual([]);
  });

  test('saves a full order after copying items past one MiB', async () => {
    const source = { id: plan.id, version: 2 };
    const destination = { id: crypto.randomUUID(), version: 1 };
    const items = largeItems(serviceId, 100);
    const order = { targetMinutes: null, items };
    expect(Buffer.byteLength(JSON.stringify(order))).toBeLessThan(1024 * 1024);
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
    expect(await store.save({ type: 'order', id: plan.id, version: 1, order })).toBe('ok');
    expect(
      await store.save({ type: 'copy', ...source, newId: destination.id, date: '2031-03-09' }),
    ).toBe('ok');
    const input = { source, destination, items: items.map((item) => item.id) };
    expect(await copyItems({ db: store.db, ...north, input })).toBe('ok');
    const snapshot = await detail(destination.id);
    const combined = { targetMinutes: 60, items: snapshot?.active?.order.items ?? [] };
    expect(combined.items).toHaveLength(200);
    expect(Buffer.byteLength(JSON.stringify(combined))).toBeGreaterThan(1024 * 1024);
    expect(
      await store.save({ type: 'order', id: destination.id, version: 2, order: combined }),
    ).toBe('ok');
    const extra = { ...baptism(''), serviceIds: null };
    const oversized = { ...combined, items: [...combined.items, extra] };
    expect(
      await store.save({ type: 'order', id: destination.id, version: 3, order: oversized }),
    ).toBe('invalid');
    expect(
      await copyItems({
        db: store.db,
        ...north,
        input: {
          source,
          destination: { ...destination, version: 3 },
          items: input.items.slice(0, 1),
        },
      }),
    ).toBe('copy_mismatch');
    const saved = await detail(destination.id);
    expect(saved?.active?.version).toBe(3);
    expect(saved?.active?.order).toEqual(combined);
  });

  test('appends only selected items with exact pins and remapped links without changing either publication', async () => {
    const { db } = store;
    const first = await create(period.from);
    const second = await create(period.to);
    const pin = await publish(db, newSong());
    const item: OrderItem = {
      ...appearance(pin),
      positionId: first.positionId,
      serviceIds: [serviceId],
      placement: 'closing',
    };
    expect(
      await store.save(
        {
          type: 'order',
          id: first.id,
          version: 3,
          order: { targetMinutes: null, items: [item, baptism(serviceId)] },
        },
        planner,
      ),
    ).toBe('ok');
    const approveTarget = async (id: string, version: number) =>
      await changePlanner({
        db,
        ...north,
        publisher: { id: 'editor', name: 'Sam' },
        change: {
          type: 'publish',
          id,
          version,
          serviceTypeVersion: 1,
          reviewedLeaders: ['Piano'],
        },
      });
    expect(await approveTarget(first.id, 4)).toBe('ok');
    expect(await approveTarget(second.id, 3)).toBe('ok');
    const input = {
      source: { id: first.id, version: 5 },
      destination: { id: second.id, version: 4 },
      items: [item.id],
    };
    expect(await copyItems({ db, ...reader, input })).toBe('unavailable');
    expect(await copyItems({ db, ...south, input })).toBe('conflict');
    expect(await copyItems({ db, ...north, input })).toBe('invalid_chart');
    expect(await copyItems({ db, ...planner, input })).toBe('ok');
    expect(await copyItems({ db, ...planner, input })).toBe('conflict');
    const again = { ...input, destination: { id: second.id, version: 5 } };
    expect(await copyItems({ db, ...planner, input: again })).toBe('copy_mismatch');
    const edited = await detail(second.id);
    expect(edited?.active?.order.items).toMatchObject([
      {
        title: 'Light',
        revisionId: pin,
        key: 'D',
        positionId: second.positionId,
        serviceIds: [serviceId],
        placement: 'closing',
      },
    ]);
    expect(edited?.active?.order.items[0]?.id).not.toEqual(item.id);
    const original = await detail(first.id);
    expect(original?.active?.version).toBe(5);
    const visible = await overview(reader);
    expect(visible?.columns[0]?.services[1]?.openingId).toBe(item.id);
    expect(visible?.columns[0]?.music).toEqual([
      {
        id: item.id,
        kind: 'song',
        title: 'Light',
        key: 'D',
        section: 'during',
        placement: 'closing',
        serviceIds: [serviceId],
      },
    ]);
    expect(visible?.columns[1]?.services[1]?.openingId).toBeUndefined();
    expect(visible?.columns[1]?.music).toEqual([]);
    expect(JSON.stringify(visible)).not.toMatch(/musician|Piano|pinned|coverage/u);
  });

  test('clears renamed and removed account leaders but keeps typed names when reusing songs', async () => {
    const { db } = store;
    await db.$client.query(
      "INSERT INTO church_member (id,church_id,user_id) VALUES ('guest','north','outsider')",
    );
    expect(await store.save({ type: 'plan', plan })).toBe('ok');
    const song = { ...baptism(serviceId), kind: 'song' as const, title: 'Light' };
    const items = [
      { ...song, memberId: 'musician' },
      { ...song, id: crypto.randomUUID(), memberId: 'outsider' },
      { ...song, id: crypto.randomUUID(), leader: 'Max' },
    ];
    const scope = { ...north, coordinatorId: 'editor', songs: library };
    const order = { items, targetMinutes: null };
    expect(await store.save({ type: 'order', id: plan.id, version: 1, order }, scope)).toBe('ok');
    await db.$client.query(`
      UPDATE "user" SET name='Maxine' WHERE id='musician';
      DELETE FROM church_member WHERE id='guest';
    `);
    const source = { id: plan.id, version: 2 };
    const draft = await detail(plan.id);
    expect(draft?.active?.order.items.map((item) => item.leader)).toEqual(['Maxine', '', 'Max']);

    const copy = crypto.randomUUID();
    expect(await store.save({ type: 'copy', ...source, date: '2031-03-09', newId: copy })).toBe(
      'ok',
    );
    const name = 'Song leaders';
    expect(await store.save({ type: 'saveTemplate', ...source, name })).toBe('ok');
    const templates = await store.read('templates');
    const template = templates?.templates?.find((row) => row.name === name);
    const reused = crypto.randomUUID();
    expect(
      await store.save({
        type: 'useTemplate',
        id: template?.id ?? '',
        date: '2031-03-16',
        newId: reused,
      }),
    ).toBe('ok');
    const destination = { id: crypto.randomUUID(), version: 1 };
    expect(
      await store.save({ type: 'plan', plan: { ...plan, id: destination.id, date: '2031-03-23' } }),
    ).toBe('ok');
    const input = { source, destination, items: items.map((item) => item.id) };
    expect(await copyItems({ db, ...north, input })).toBe('ok');
    await db.$client.query(`UPDATE "user" SET name='Max' WHERE id='musician'`);
    const snapshots = await Promise.all([copy, reused, destination.id].map(detail));
    for (const snapshot of snapshots) {
      const copied = snapshot?.active?.order.items;
      expect(copied?.map((item) => item.leader)).toEqual(['', '', 'Max']);
      expect(copied?.map((item) => item.memberId)).toEqual([undefined, undefined, undefined]);
    }
  });

  test('rejects dispatch and responses after membership or app revocation', async () => {
    const target = await create('2031-03-02');
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const inbox = await personal();
    await store.db.$client.query("DELETE FROM church_member WHERE id='direct'");
    expect(await personal()).toBeNull();
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('conflict');
    await store.db.$client.query(
      "INSERT INTO church_member (id,church_id,user_id) VALUES ('rejoined','north','musician')",
    );
    expect(
      await schedule(
        {
          type: 'respond',
          id: target.id,
          requestId: inbox?.duties[0]?.requestId ?? '',
          response: 'accepted',
        },
        'musician',
      ),
    ).toBe('conflict');
    const unfilled = await openings();
    expect(unfilled?.[0]?.position.status).toBe('revoked');
    await store.db.$client.query("UPDATE church_app SET enabled=false WHERE church_id='north'");
    expect(await schedule({ ...target, type: 'retry', version: 4 })).toBe('unavailable');
    expect(await openings()).toBeNull();
    expect(deliveries).toHaveLength(1);
  });
});

test.describe('Ministry teams', () => {
  const teamId = crypto.randomUUID();
  const second = { ...serviceType, name: 'Midweek', id: crypto.randomUUID() };
  const draft = { ...plan, date: '2099-03-01' };
  const grants = {
    'planner.plans': ['read'],
    'planner.drafts': ['read'],
    'planner.scheduling': ['read'],
    'planner.teamAssignments': ['write'],
    'planner.teamRequests': ['write'],
  } as const;
  const team = {
    type: 'team',
    id: teamId,
    version: 0,
    serviceTypeIds: [serviceType.id, second.id],
    name: 'Band',
  } as const;

  async function setup() {
    const store = await resetPlanner();
    const { db } = store;
    await db.$client.query(`
      INSERT INTO "user" (id, name, email) VALUES ('leader','Kim','kim@example.com');
      INSERT INTO organization_member (id,user_id,organization_id,role) VALUES
        ('b','musician','org','member'), ('c','leader','org','member');
      INSERT INTO church_member (id,church_id,user_id,role) VALUES
        ('m','north','musician','member'), ('l','north','leader','lead');
      INSERT INTO church_role (id,church_id,name,permission) VALUES
        ('read','north','member','{"planner.plans":["read"]}'),
        ('delegate','north','lead','${JSON.stringify(grants)}');
      INSERT INTO church_app (id,church_id,app_id,enabled) VALUES ('southern','south','planner',true);
    `);
    expect(await store.save({ type: 'serviceType', serviceType })).toBe('ok');
    expect(await store.save({ type: 'serviceType', serviceType: second })).toBe('ok');
    const scope = { db, churchId: 'north', userId: 'editor' };
    const manage = async (change: unknown, userId = 'editor') =>
      await changeMinistry({ ...scope, userId, change });
    const read = async (userId = 'editor') => await readMinistries({ ...scope, userId });
    expect(await manage(team)).toBe('ok');
    const role = { type: 'role', id: teamId, name: 'Keys', needed: 2, version: 1 };
    expect(await manage(role)).toBe('ok');
    expect(await manage({ ...role, name: 'Drums', needed: 1, version: 2 })).toBe('ok');
    const directory = await read();
    const roles = directory?.teams[0]?.positions ?? [];
    const member = (userId: string, version: number) => ({
      type: 'member',
      id: teamId,
      version,
      userId,
      generation: directory?.people.find((row) => row.userId === userId)?.generation,
      active: true,
      leader: true,
      positionIds: userId === 'musician' ? roles.map((row) => row.id) : [],
    });
    expect(await manage(member('leader', 3))).toBe('ok');
    expect(await manage(member('musician', 4))).toBe('ok');
    expect(await store.save({ type: 'plan', plan: draft })).toBe('ok');
    const detail = async (id: string, coordinatorId = 'editor') => {
      const current = await readPlanner({
        ...north,
        db,
        coordinatorId,
        rights: coordinatorId === 'editor' ? admin : plannerRights(grants),
        view: { ...upcoming, plan: id },
      });
      if (!current?.team) {
        throw new Error('Missing plan team');
      }
      return current.team.positions;
    };
    const board = await detail(draft.id);
    const keys = board.find((row) => row.name === 'Keys' && row.seat === 1);
    if (!keys?.teamPositionId) {
      throw new Error('Missing first keyboard position');
    }
    const target = { id: draft.id, version: 1, positionId: keys.id };
    const candidates = async (request: unknown, userId = 'leader') =>
      await readCandidates({ ...scope, userId, request });
    const schedule = async (change: unknown, userId = 'leader') =>
      await changeSchedule({
        ...scope,
        userId,
        locale: 'en',
        change,
        dispatch: async () => await Promise.resolve('unconfigured' as const),
        reviewedWarnings: await detail(draft.id),
      });
    return {
      store,
      scope,
      read,
      manage,
      member,
      detail,
      keys,
      target,
      candidates,
      schedule,
      board,
      role,
    };
  }

  test('projects categorized notes per reader and keeps coordinator notes out of approved data', async () => {
    const { scope, store, manage, member } = await setup();
    const category = {
      id: crypto.randomUUID(),
      name: 'Production',
      scope: 'both',
      archived: false,
    };
    const settings = { type: 'category', version: 0, category };
    expect(await changeSettings({ ...scope, userId: 'leader', change: settings })).toBe(
      'unavailable',
    );
    expect(await changeSettings({ ...scope, change: settings })).toBe('ok');
    expect(await changeSettings({ ...scope, change: settings })).toBe('conflict');
    const item = { ...baptism(''), serviceIds: null };
    const { id } = draft;
    expect(
      await store.save({
        type: 'order',
        id,
        version: 1,
        order: { items: [item], targetMinutes: null },
      }),
    ).toBe('ok');
    const change = { type: 'note', id, settingsVersion: 1 } as const;
    const note = {
      id: crypto.randomUUID(),
      categoryId: category.id,
      text: 'Team monitor',
      audience: 'team',
      teamId,
      itemId: item.id,
    } as const;
    expect(
      await store.save({ ...change, version: 2, note: { ...note, teamId: crypto.randomUUID() } }),
    ).toBe('invalid');
    expect(await store.save({ ...change, version: 2, note })).toBe('ok');
    const hidden = {
      id: crypto.randomUUID(),
      categoryId: category.id,
      text: 'Confidential reminder',
      audience: 'private',
    } as const;
    expect(await store.save({ ...change, version: 3, note: hidden })).toBe('ok');
    const general = {
      id: crypto.randomUUID(),
      categoryId: category.id,
      text: 'Open doors',
      audience: 'everyone',
    } as const;
    expect(await store.save({ ...change, version: 4, note: general })).toBe('ok');
    const view = { ...upcoming, plan: id };
    const restricted = await store.read(view, reviewer);
    expect(JSON.stringify(restricted)).not.toContain(hidden.text);
    expect(JSON.stringify(restricted)).not.toContain(note.text);
    const delegated = await store.read(view, {
      ...north,
      userId: 'leader',
      rights: plannerRights(grants),
    });
    expect(delegated?.active?.order.items).toEqual([]);
    expect(JSON.stringify(delegated)).not.toContain(item.title);
    expect(await store.read(view)).toMatchObject({ extraNotes: [note, hidden, general] });
    const approve = { type: 'publish', id, version: 5, serviceTypeVersion: 1 };
    expect(
      await changePlanner({
        ...scope,
        rights: admin,
        publisher: { id: 'editor', name: 'Sam' },
        change: approve,
      }),
    ).toBe('ok');
    const approved = { ...view, published: true };
    const stored = await scope.db.$client.query('SELECT extra_notes FROM planner_publication');
    expect(JSON.stringify(stored.rows)).not.toContain(hidden.text);
    expect(await store.read(approved, reader)).toMatchObject({ extraNotes: [note, general] });
    expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
    const revoked = await store.read(approved, reader);
    expect(revoked?.extraNotes).toMatchObject([general]);
    expect(JSON.stringify(revoked)).not.toContain(note.text);
    expect(
      await store.save({ ...change, version: 6, note: { ...hidden, text: 'New private text' } }),
    ).toBe('ok');
    const privateEdit = await store.read(view);
    expect(privateEdit?.pendingChanges).toEqual([]);
    expect(
      await store.save({ ...change, version: 7, note: { ...general, text: 'New draft' } }),
    ).toBe('ok');
    const sharedEdit = await store.read(view);
    expect(sharedEdit?.pendingChanges).toMatchObject([{ kind: 'details', fields: ['notes'] }]);
    const previous = await store.read(approved, reader);
    expect(previous?.extraNotes).toMatchObject([general]);
    const newId = crypto.randomUUID();
    expect(await store.save({ type: 'copy', id, newId, version: 8, date: '2099-03-08' })).toBe(
      'ok',
    );
    const copied = await store.read({ ...view, plan: newId });
    expect(copied?.extraNotes).toBeUndefined();
    expect(copied?.active?.notes).toBe(draft.notes);
    expect(
      await changeSettings({
        ...scope,
        change: { ...settings, version: 1, category: { ...category, archived: true } },
      }),
    ).toBe('ok');
    expect(await store.save({ ...change, version: 8, note: general })).toBe('conflict');
    expect(await store.save({ ...change, settingsVersion: 2, version: 8, note: general })).toBe(
      'invalid',
    );
  });

  test('scopes an editor across Services, Compare weeks, creation, music, scheduling and Live', async () => {
    const { scope, store, target, candidates, schedule } = await setup();
    const { db } = scope;
    const grantsForEditor = {
      ...grants,
      'planner.order': ['write'],
      'planner.creation': ['write'],
      'planner.drafts': ['read', 'write'],
      'planner.publication': ['write'],
      'planner.live': ['read', 'write'],
      'planner.media': ['write'],
      'planner.history': ['read'],
    } as const;
    await db.$client.query('UPDATE church_role SET permission=$1 WHERE name=$2', [
      JSON.stringify(grantsForEditor),
      'lead',
    ]);
    const actor = {
      ...scope,
      userId: 'leader',
      coordinatorId: 'leader',
      rights: plannerRights(grantsForEditor),
    };
    const forbidden = {
      ...draft,
      id: crypto.randomUUID(),
      serviceTypeId: second.id,
      title: 'Midweek secret',
    };
    expect(await store.save({ type: 'plan', plan: forbidden })).toBe('ok');
    const restriction = { userId: 'leader', serviceTypeIds: [serviceType.id], assignedOnly: false };
    const change = { type: 'access', restriction, version: 0 };
    expect(await changeSettings({ ...scope, change })).toBe('ok');
    expect(await changeSettings({ ...actor, change: { ...change, version: 1 } })).toBe(
      'unavailable',
    );
    const list = await readPlanner({ ...actor, view: upcoming });
    expect(list?.types.map((row) => row.id)).toEqual([serviceType.id]);
    expect(list?.plans.map((row) => row.id)).toEqual([draft.id]);
    expect(await readPlanner({ ...actor, view: { ...upcoming, plan: forbidden.id } })).toBeNull();
    const search = await readPlanner({ ...actor, view: { ...upcoming, search: 'Midweek' } });
    expect(search?.plans).toEqual([]);
    const period = { from: draft.date, to: '2099-03-15', compare: true };
    const overview = await readOverview({ ...actor, view: period });
    expect(overview?.plans.map((row) => row.id)).toEqual([draft.id]);
    const destinations = await readSongDestinations(actor);
    expect(destinations.map((row) => row.id)).toEqual([draft.id]);
    expect(await readDraft({ ...actor, request: { serviceTypeId: second.id } })).toBeNull();
    expect(await readDraft({ ...actor, request: { serviceTypeId: serviceType.id } })).toBeTruthy();
    expect(await searchMedia({ ...actor, input: { query: '', page: 0 } })).toBeNull();
    const history = await readMusicHistory({
      ...actor,
      songs: { userId: 'leader', canEdit: false },
    });
    expect(history?.songs).toEqual([]);
    expect(await candidates(target)).toHaveLength(1);
    expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
    const openings = await readOpenings({ ...scope, view: { month: '2099-03', page: 0 } });
    const hidden = openings?.rows.find((row) => row.planId === forbidden.id);
    expect(hidden).toBeDefined();
    const wrong = { id: forbidden.id, version: 1, positionId: hidden?.position.id };
    expect(await candidates(wrong)).toBeNull();
    expect(await schedule({ ...wrong, type: 'assign', userId: 'musician' })).toBe('unavailable');
    const scopedOpenings = await readOpenings({ ...actor, view: { month: '2099-03', page: 0 } });
    expect(scopedOpenings?.rows.some((row) => row.planId === forbidden.id)).toBe(false);
    const order = { items: [{ ...baptism(''), serviceIds: null }], targetMinutes: null };
    const save = async (input: unknown) =>
      await changePlanner({ ...actor, change: input, publisher: { id: 'leader', name: 'Kim' } });
    expect(await save({ type: 'order', id: forbidden.id, version: 1, order })).toBe('unavailable');
    expect(await save({ type: 'order', id: draft.id, version: 2, order })).toBe('ok');
    expect(
      await save({ type: 'plan', plan: { ...draft, version: 3, serviceTypeId: second.id } }),
    ).toBe('unavailable');
    expect(await save({ type: 'plan', plan: { ...forbidden, id: crypto.randomUUID() } })).toBe(
      'unavailable',
    );
    expect(await save({ type: 'plan', plan: { ...draft, id: crypto.randomUUID() } })).toBe('ok');
    expect(await save({ type: 'publish', id: draft.id, version: 3, serviceTypeVersion: 1 })).toBe(
      'ok',
    );
    const published = await readPlanner({
      ...actor,
      view: { ...upcoming, plan: draft.id, published: true },
    });
    const slot = published?.liveTimes?.[0];
    const poll = {
      ...actor,
      planId: draft.id,
      audience: 'confidence' as const,
      input: { serviceId: slot?.serviceId, start: slot?.start, device: crypto.randomUUID() },
    };
    expect(await readLive(poll)).toBeTruthy();
    const start = { ...poll, input: { ...poll.input, token: '4', command: { type: 'start' } } };
    expect(await changeLive(start)).toBe('ok');
    const reassign = async (version: number, serviceTypeIds: string[]) =>
      await changeSettings({
        ...scope,
        change: { ...change, version, restriction: { ...restriction, serviceTypeIds } },
      });
    expect(await reassign(1, [second.id])).toBe('ok');
    expect(await readLive(poll)).toBeNull();
    expect(await changeLive(start)).toBe('unavailable');
    expect(
      await planStatus({ ...actor, target: { source: 'published', id: draft.id, version: 4 } }),
    ).toBeNull();
    expect(await save({ type: 'order', id: draft.id, version: 4, order })).toBe('unavailable');
    expect(await reassign(2, [second.id, serviceType.id])).toBe('ok');
    const expanded = await readPlanner({ ...actor, view: upcoming });
    expect(expanded?.plans).toHaveLength(3);
    // Stagger the move to exercise both sides of the draft and publication boundary.
    await db.$client.query('UPDATE planner_plan SET service_type_id=$1 WHERE id=$2', [
      second.id,
      draft.id,
    ]);
    expect(await reassign(3, [second.id])).toBe('ok');
    expect(await readPlanner({ ...actor, view: { ...upcoming, plan: draft.id } })).toBeNull();
    const basis = await readDraft({ ...actor, request: { serviceTypeId: second.id } });
    expect(basis?.plans.map((row) => row.id)).toEqual([forbidden.id]);
    await db.$client.query('UPDATE planner_publication SET service_type_id=$1 WHERE id=$2', [
      second.id,
      draft.id,
    ]);
    expect(await readPlanner({ ...actor, view: { ...upcoming, plan: draft.id } })).toBeTruthy();
    expect(await readLive(poll)).toBeNull();
    expect(await changeLive(start)).toBe('unavailable');
  });

  test.describe('Service type moves', () => {
    const midweek = { ...draft, serviceTypeId: second.id };

    test('blocks an unauthorized move until the assignment is cleared', async () => {
      const { scope, store, target, schedule, board, detail } = await setup();
      const { db } = scope;
      const restriction = {
        userId: 'musician',
        serviceTypeIds: [serviceType.id],
        assignedOnly: false,
      };
      expect(
        await changeSettings({ ...scope, change: { type: 'access', version: 0, restriction } }),
      ).toBe('ok');
      const save = async (version: number) =>
        await store.save({ type: 'plan', plan: { ...midweek, version } });
      expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
      expect(await save(2)).toBe('reschedule_blocked');
      expect(await schedule({ ...target, type: 'request', version: 2 })).toBe('ok');
      const viewer = { ...reader, db, locale: 'en' };
      const pending = await readPersonalSchedule(viewer);
      expect(await save(3)).toBe('reschedule_blocked');
      expect(await readPersonalSchedule(viewer)).toEqual(pending);
      const relocated = { ...midweek, version: 3, venue: 'Chapel' };
      expect(await store.save({ type: 'plan', plan: relocated })).toBe('review_schedule');
      expect(await previewReschedule({ ...scope, rights: admin, plan: relocated })).toMatchObject({
        positions: [{ id: target.positionId, blocked: true }],
      });
      const requestId = pending?.duties[0]?.requestId;
      expect(
        await schedule(
          { type: 'respond', id: draft.id, requestId, response: 'accepted' },
          'musician',
        ),
      ).toBe('ok');
      const positionId = board.find((row) => row.seat === 2)?.id;
      const openSheet = { type: 'sheet', id: draft.id, version: 4, positionId, open: true };
      expect(await schedule(openSheet)).toBe('ok');
      const token = (await changeCalendar({ ...viewer, operation: 'generate' })) ?? '';
      const feed = await readCalendar(db, token);
      expect(feed?.events.length).toBeGreaterThan(0);
      const accepted = await readPersonalSchedule(viewer);
      expect(accepted?.duties).toMatchObject([{ requestId, status: 'accepted' }]);
      const notices = async () => {
        const result = await db.$client.query<Record<string, unknown>>(
          'SELECT * FROM planner_notice ORDER BY id',
        );
        return result.rows;
      };
      const before = await notices();

      expect(await save(5)).toBe('reschedule_blocked');
      expect(await readPersonalSchedule(viewer)).toEqual(accepted);
      expect(await readCalendar(db, token)).toEqual(feed);
      expect(await notices()).toEqual(before);
      const positions = await detail(draft.id);
      expect(positions.find((row) => row.id === target.positionId)).toMatchObject({
        status: 'accepted',
        volunteer: { userId: 'musician' },
        ineligible: false,
      });
      expect(positions.find((row) => row.id === positionId)?.signup).toBe(true);
      expect(await schedule({ ...target, type: 'assign', version: 5, userId: null })).toBe('ok');
      expect(await save(6)).toBe('ok');
    });

    test('rejects a stale custom assignment even when another service time changes', async () => {
      const { scope, store, detail, schedule } = await setup();
      const { id } = draft;
      const serviceId = draft.times[0]?.id;
      const position = { type: 'position', name: 'Host', id, version: 1, serviceId };
      expect(await schedule(position, 'editor')).toBe('ok');
      const positions = await detail(id);
      const positionId = positions.find((row) => row.name === 'Host')?.id;
      const assign = { type: 'assign', id, positionId, version: 2, userId: 'musician' };
      expect(await schedule(assign, 'editor')).toBe('ok');
      expect(await store.save({ type: 'plan', plan: { ...midweek, version: 3 } })).toBe('ok');
      await scope.db.$client.query(`
        DELETE FROM church_member WHERE id = 'm';
        INSERT INTO church_member (id,church_id,user_id,role)
          VALUES ('new','north','musician','member');
      `);
      const times = draft.times.map((slot) =>
        slot.kind === 'service' && slot.id !== serviceId ? { ...slot, time: '08:45' } : slot,
      );
      expect(await store.save({ type: 'plan', plan: { ...draft, version: 4, times } })).toBe(
        'reschedule_blocked',
      );
    });

    test('requires a linked team and a currently qualified volunteer', async () => {
      const { store, target, schedule, manage, member } = await setup();
      expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
      const change = { type: 'plan', plan: { ...midweek, version: 2 } } as const;
      expect(await manage({ ...member('musician', 5), positionIds: [] })).toBe('ok');
      expect(await store.save(change)).toBe('reschedule_blocked');
      expect(await manage({ ...team, version: 6, serviceTypeIds: [serviceType.id] })).toBe('ok');
      expect(await store.save(change)).toBe('team_unlinked');
    });

    test('preserves requests, replies and calendar events without new notices', async () => {
      const { scope, store, target, schedule } = await setup();
      const { db } = scope;
      const viewer = { ...reader, db, locale: 'en' };
      const notices = async () => {
        const messages = await readCommunications(viewer);
        return messages?.inbox;
      };
      expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
      expect(await schedule({ ...target, type: 'request', version: 2 })).toBe('ok');
      const pending = await readPersonalSchedule(viewer);
      const requestId = pending?.duties[0]?.requestId;
      const before = await notices();
      expect(await store.save({ type: 'plan', plan: { ...midweek, version: 3 } })).toBe('ok');
      const moved = await store.read({ ...upcoming, plan: draft.id });
      expect(moved?.active?.serviceTypeId).toBe(second.id);
      expect(await readPersonalSchedule(viewer)).toMatchObject({
        duties: [{ requestId, status: 'pending' }],
      });
      expect(await notices()).toEqual(before);
      expect(
        await schedule(
          { type: 'respond', id: draft.id, requestId, response: 'accepted' },
          'musician',
        ),
      ).toBe('ok');
      const token = (await changeCalendar({ ...viewer, operation: 'generate' })) ?? '';
      const feed = await readCalendar(db, token);
      expect(feed?.events.length).toBeGreaterThan(0);
      const accepted = await notices();
      expect(await store.save({ type: 'plan', plan: { ...draft, version: 5 } })).toBe('ok');
      expect(await readPersonalSchedule(viewer)).toMatchObject({
        duties: [{ requestId, status: 'accepted' }],
      });
      expect(await readCalendar(db, token)).toEqual(feed);
      expect(await notices()).toEqual(accepted);
    });
  });

  test('revokes an assigned-only order on decline, loss of qualification or a changed service', async () => {
    const { scope, store, target, schedule, manage, member } = await setup();
    const { db } = scope;
    const restriction = { userId: 'musician', serviceTypeIds: null, assignedOnly: true };
    expect(
      await changeSettings({ ...scope, change: { type: 'access', version: 0, restriction } }),
    ).toBe('ok');
    const { id } = draft;
    const open = async () => await store.read({ ...upcoming, plan: id }, reader);
    const approve = { type: 'publish', id, version: 1, serviceTypeVersion: 1 };
    expect(
      await changePlanner({
        ...scope,
        rights: admin,
        publisher: { id: 'editor', name: 'Sam' },
        change: approve,
      }),
    ).toBe('ok');
    expect(await open()).toBeNull();
    expect(await schedule({ ...target, type: 'assign', version: 2, userId: 'musician' })).toBe(
      'ok',
    );
    expect(await open()).toBeNull();
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    const pending = await open();
    expect(pending?.active?.id).toBe(id);
    const list = await store.read(upcoming, reader);
    expect(list?.plans.map((row) => row.id)).toEqual([id]);
    const personal = await readPersonalSchedule({ ...reader, db });
    const requestId = personal?.duties[0]?.requestId;
    expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
    expect(await open()).toBeNull();
    expect(await manage(member('musician', 6))).toBe('ok');
    await db.$client.query('UPDATE planner_position SET service_id=$1 WHERE id=$2', [
      crypto.randomUUID(),
      target.positionId,
    ]);
    expect(await open()).toBeNull();
    await db.$client.query('UPDATE planner_position SET service_id=null WHERE id=$1', [
      target.positionId,
    ]);
    expect(
      await schedule({ type: 'respond', id, requestId, response: 'declined' }, 'musician'),
    ).toBe('ok');
    expect(await open()).toBeNull();
    const declined = await store.read(upcoming, reader);
    expect(declined?.types).toEqual([]);
    const afterDecline = await readPersonalSchedule({ ...reader, db });
    expect(afterDecline?.duties[0]?.publication).toBeUndefined();
  });

  test('withdraws shared media, personal notices and calendar events outside the selected types', async () => {
    const { scope, schedule, target } = await setup();
    const { db } = scope;
    const storage = createFileStorage({ directory: test.info().outputPath('restricted') });
    const filename = 'Welcome.key';
    expect(
      await uploadMedia({
        ...scope,
        storage,
        input: { filename, size: 5 },
        body: Readable.from([Buffer.from('stage')]),
      }),
    ).toBe('ok');
    const page = await searchMedia({ ...scope, input: { query: '', page: 0 } });
    const fileId = page?.results[0]?.id;
    if (!fileId) {
      throw new Error('Missing media');
    }
    const change = {
      type: 'attach',
      target: { type: 'service', id: serviceType.id, version: 1 },
      fileId,
    };
    expect(await changeMedia({ ...scope, storage, change })).toBe('ok');
    expect(
      await changePlanner({
        ...scope,
        rights: admin,
        publisher: { id: 'editor', name: 'Sam' },
        change: { type: 'publish', id: draft.id, version: 1, serviceTypeVersion: 2 },
      }),
    ).toBe('ok');
    const viewer = { ...reader, db, locale: 'en' };
    const open = async () =>
      await readMediaObject({ ...viewer, id: fileId, organizationId: 'org' });
    const restrict = async (version: number, id: string) =>
      await changeSettings({
        ...scope,
        change: {
          type: 'access',
          version,
          restriction: { userId: 'musician', assignedOnly: true, serviceTypeIds: [id] },
        },
      });
    expect(await restrict(0, serviceType.id)).toBe('ok');
    expect(await open()).toBeNull();
    expect(await schedule({ ...target, type: 'assign', version: 2, userId: 'musician' })).toBe(
      'ok',
    );
    expect(await schedule({ ...target, type: 'request', version: 3 })).toBe('ok');
    expect(await open()).toMatchObject({ filename });
    const pending = await readPersonalSchedule(viewer);
    const requestId = pending?.duties[0]?.requestId;
    const notice = await readCommunications(viewer);
    expect(notice?.inbox.length).toBeGreaterThan(0);
    expect(await restrict(1, second.id)).toBe('ok');
    expect(await open()).toBeNull();
    const hidden = await readCommunications(viewer);
    expect(hidden?.inbox).toEqual([]);
    expect(
      await schedule(
        { type: 'respond', id: draft.id, requestId, response: 'accepted' },
        'musician',
      ),
    ).toBe('unavailable');
    expect(await restrict(2, serviceType.id)).toBe('ok');
    expect(
      await schedule(
        { type: 'respond', id: draft.id, requestId, response: 'accepted' },
        'musician',
      ),
    ).toBe('ok');
    const token = await changeCalendar({ ...viewer, operation: 'generate' });
    const feed = await readCalendar(db, token ?? '');
    expect(feed?.events.length).toBeGreaterThan(0);
    expect(await restrict(3, second.id)).toBe('ok');
    expect(await readCalendar(db, token ?? '')).toMatchObject({ events: [] });
    expect(await open()).toBeNull();
  });

  test('limits a recurring file to invited seats of a currently qualified ministry role', async () => {
    const { scope, keys, member, manage, store } = await setup();
    const storage = createFileStorage({ directory: test.info().outputPath('team') });
    const actor = { ...scope, storage };
    const { db } = scope;
    const filename = 'Keys.key';
    expect(
      await uploadMedia({
        ...actor,
        input: { filename, size: 5 },
        body: Readable.from([Buffer.from('stage')]),
      }),
    ).toBe('ok');
    const libraryPage = await searchMedia({ ...scope, input: { query: '', page: 0 } });
    const fileId = libraryPage?.results[0]?.id;
    const typePage = await readPlanner({ ...scope, rights: admin });
    const role = typePage?.recurring?.[serviceType.id]?.choices.find(
      (choice) => choice.id === keys.teamPositionId,
    );
    if (!role || !fileId) {
      throw new Error('Missing recurring destination');
    }
    const target = { type: 'service', id: serviceType.id, version: 1 };
    const change = { type: 'attach', target, teamId, positionId: role.id, fileId };
    expect(await changeMedia({ ...actor, change })).toBe('ok');
    expect(
      await changePlanner({
        ...scope,
        rights: admin,
        publisher: { id: 'editor', name: 'Sam' },
        change: { type: 'publish', id: draft.id, version: 1, serviceTypeVersion: 2 },
      }),
    ).toBe('ok');
    const view = { ...upcoming, published: true, plan: draft.id };
    const open = async () =>
      await readMediaObject({ ...reader, db, id: fileId, organizationId: 'org' });
    expect(await open()).toBeNull();
    await db.$client.query(`UPDATE planner_position SET status='accepted', user_id='musician',
      membership='["b","m"]' WHERE name='Drums'`);
    expect(await open()).toBeNull();
    await db.$client.query(
      `UPDATE planner_position SET status='pending', user_id='musician',
      membership='["b","m"]' WHERE id=$1`,
      [keys.id],
    );
    expect(await open()).toMatchObject({ filename });
    expect(await store.read(view, reader)).toMatchObject({ attachments: [{ filename }] });
    expect(await manage({ ...member('musician', 5), positionIds: [] })).toBe('ok');
    expect(await open()).toBeNull();
    expect(await store.read(view, reader)).toMatchObject({ attachments: [] });
  });

  async function sheet() {
    const fixture = await setup();
    const { schedule, scope, target, manage, member, keys } = fixture;
    const personal = async (userId = 'musician') =>
      await readPersonalSchedule({ ...scope, userId });
    const inbox = async (userId: string) => {
      const feed = await readCommunications({ ...scope, userId, locale: 'en' });
      return feed?.inbox;
    };
    const openings = async (userId = 'musician') => {
      const data = await personal(userId);
      return data?.opportunities;
    };
    const open = { type: 'sheet', ...target, open: true };
    expect(await schedule(open, 'musician')).toBe('unavailable');
    expect(await openings()).toBeUndefined();
    expect(await schedule(open)).toBe('ok');
    const [offer] = (await openings()) ?? [];
    if (!offer) {
      throw new Error('Missing opening');
    }
    const claim = { type: 'signup', ...target, version: offer.version, offerId: offer.offerId };
    const qualify = async () => {
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
    };
    return { ...fixture, open, personal, openings, inbox, claim, qualify };
  }

  async function confirmed() {
    const fixture = await sheet();
    const { qualify, claim, schedule, personal, scope } = fixture;
    await qualify();
    expect(await schedule(claim, 'musician')).toBe('ok');
    const owner = { ...scope, userId: 'musician' };
    const confirmation = await personal();
    const request = { id: draft.id, requestId: confirmation?.duties[0]?.requestId ?? '' };
    const choices = async (userId = 'musician') =>
      await readSubstitutes({ ...owner, userId, request });
    const candidates = await choices();
    expect(candidates?.people).toEqual([{ name: 'Kim', key: expect.any(String) }]);
    const ask = {
      ...request,
      type: 'askSubstitute',
      version: candidates?.version,
      key: candidates?.people[0]?.key,
    };
    return { ...fixture, owner, request, choices, ask };
  }

  async function expectOneServiceDay(store: PlannerStore, userId: string) {
    const next = {
      ...draft,
      id: crypto.randomUUID(),
      date: new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10),
    };
    expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
    const input = { type: 'review', plans: [{ id: next.id, version: 1 }], choices: [] };
    const review = await automaticSchedule({ ...north, db: store.db, input });
    if (typeof review === 'string' || !('seats' in review)) {
      throw new Error('Missing proposal');
    }
    const volunteer = review.seats
      .flatMap((seat) => seat.candidates)
      .find((person) => person.userId === userId);
    expect(volunteer?.workload).toBe(1);
    expect(volunteer?.lastScheduled).toBeUndefined();
  }

  test.describe('Partly elapsed plans', () => {
    const userId = 'musician';
    const date = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const yesterday = {
      id: crypto.randomUUID(),
      kind: 'service' as const,
      time: '10:00',
      dayOffset: 0,
      label: '',
    };
    const tomorrow = { ...yesterday, id: crypto.randomUUID(), dayOffset: 2 };
    const edit = { ...draft, version: 1, timezone: 'UTC', date, times: [yesterday, tomorrow] };

    async function partlyServed(times: PlanEdit['times'] = edit.times) {
      const fixture = await confirmed();
      const { scope, request } = fixture;
      // Move the first service into the past after the volunteer has accepted the duty.
      await scope.db.$client.query('UPDATE planner_plan SET date=$1, times=$2, timezone=$3', [
        date,
        JSON.stringify(times),
        edit.timezone,
      ]);
      return { ...fixture, withdraw: { type: 'withdraw', ...request } };
    }

    const rehearsal = {
      ...tomorrow,
      id: crypto.randomUUID(),
      kind: 'rehearsal' as const,
      time: '09:00',
    };

    async function pendingInvitation(times: PlanEdit['times'] = edit.times) {
      const fixture = await setup();
      const { scope, schedule, target } = fixture;
      expect(await schedule({ ...target, type: 'assign', userId })).toBe('ok');
      expect(await schedule({ ...target, type: 'request', version: 2 })).toBe('ok');
      await scope.db.$client.query('UPDATE planner_plan SET date=$1, times=$2, timezone=$3', [
        date,
        JSON.stringify(times),
        edit.timezone,
      ]);
      const personal = async () => await readPersonalSchedule({ ...scope, userId });
      const pending = await personal();
      const requestId = pending?.duties[0]?.requestId;
      const accept = { type: 'respond', id: target.id, requestId, response: 'accepted' };
      return { ...fixture, pending, personal, accept };
    }

    for (const remaining of [tomorrow, rehearsal]) {
      test(`accepts only the remaining ${remaining.kind} on a late reply`, async () => {
        const { schedule, board, candidates, pending, personal, accept } = await pendingInvitation([
          yesterday,
          remaining,
        ]);
        const times = [{ id: remaining.id }];
        expect(pending?.duties).toMatchObject([{ status: 'pending', times }]);
        expect(await schedule(accept, userId)).toBe('ok');
        const current = await personal();
        expect(current?.duties).toMatchObject([
          { status: 'accepted', requestId: accept.requestId, times },
        ]);
        const positionId = board.find((row) => row.seat === 2)?.id;
        const pool = await candidates({ id: draft.id, version: 4, positionId });
        const volunteer = pool?.find((person) => person.userId === userId);
        expect(volunteer).toBeDefined();
        expect(volunteer?.lastScheduled).toBeUndefined();
      });
    }

    test('rejects a late acceptance that would detach a past leader', async () => {
      const { store, target, schedule, accept, personal } = await pendingInvitation();
      const item = { ...baptism(yesterday.id), positionId: target.positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id: target.id, version: 3, order })).toBe('ok');
      expect(await schedule(accept, userId)).toBe('position_in_use');
      expect(await personal()).toMatchObject({
        duties: [{ status: 'pending', requestId: accept.requestId }],
      });
    });

    test('lists ended services while a rehearsal remains', async () => {
      const { scope } = await partlyServed([yesterday, rehearsal, tomorrow]);
      const snapshot = await readPlanner({
        ...north,
        db: scope.db,
        coordinatorId: 'editor',
        view: { ...upcoming, plan: draft.id },
      });
      expect(snapshot?.team?.endedServiceIds).toEqual([yesterday.id]);
    });

    async function partialSheet() {
      const fixture = await setup();
      const { store, scope, target } = fixture;
      expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
      const item = { ...baptism(yesterday.id), positionId: target.positionId };
      const order = { items: [item], targetMinutes: null };
      const link = async (version: number) =>
        await store.save({ type: 'order', id: draft.id, version, order });
      const open = { ...target, version: 2, type: 'sheet', open: true };
      const offers = async () => {
        const profile = await readPersonalSchedule({ ...scope, userId });
        return profile?.opportunities;
      };
      return { ...fixture, open, link, offers };
    }

    test('rejects opening a signup linked to a past service', async () => {
      const { link, open, schedule, offers, detail } = await partialSheet();
      expect(await link(2)).toBe('ok');
      expect(await schedule({ ...open, version: 3 })).toBe('position_in_use');
      expect(await offers()).toBeUndefined();
      const rows = await detail(draft.id);
      expect(rows.find((row) => row.id === open.positionId)?.signup).toBeUndefined();
      expect(rows.find((row) => row.seat === 2)?.signup).toBe(false);
    });

    test('hides an existing signup after a past service links to the seat', async () => {
      const { link, open, schedule, offers, target } = await partialSheet();
      expect(await schedule(open)).toBe('ok');
      const [offer] = (await offers()) ?? [];
      expect(offer?.times).toMatchObject([{ id: tomorrow.id }]);
      expect(await link(3)).toBe('ok');
      expect(await offers()).toBeUndefined();
      const claim = { ...target, type: 'signup', version: 4, offerId: offer?.offerId };
      expect(await schedule(claim, userId)).toBe('position_in_use');
      expect(await schedule({ ...open, version: 4, open: false })).toBe('ok');
    });

    test('hides a signup that would duplicate the remaining ministry seat', async () => {
      const { open, schedule, offers, keys } = await partialSheet();
      expect(await schedule(open)).toBe('ok');
      const add = {
        type: 'ministry',
        id: draft.id,
        version: 3,
        teamId,
        teamVersion: 5,
        teamPositionId: keys.teamPositionId,
        serviceId: tomorrow.id,
      };
      expect(await schedule(add, 'editor')).toBe('ok');
      expect(await offers()).toBeUndefined();
      expect(await schedule({ ...open, version: 4, open: false })).toBe('ok');
      expect(await schedule({ ...open, version: 5 })).toBe('duplicate_ministry');
    });

    async function fullPlan() {
      const fixture = await partlyServed();
      const { scope, board } = fixture;
      await scope.db.$client.query(
        `INSERT INTO planner_position (church_id, plan_id, id, name)
         SELECT 'north', $1, gen_random_uuid(), 'Role ' || n FROM generate_series(1, $2::int) n`,
        [draft.id, 100 - board.length],
      );
      return fixture;
    }

    test('blocks substitute selection and sending at the position limit', async () => {
      const { schedule, personal, choices, ask, openings } = await fullPlan();
      const profile = await personal();
      expect(profile?.duties[0]).not.toHaveProperty('canFindSubstitute');
      expect(await choices()).toMatchObject({ people: [] });
      expect(await schedule(ask, userId)).toBe('conflict');
      expect(await openings('leader')).toBeUndefined();
    });

    async function expectEarlierAcceptance(
      fixture: Awaited<ReturnType<typeof partlyServed>>,
      version = 4,
    ) {
      const positionId = fixture.board.find((row) => row.seat === 2)?.id;
      const pool = await fixture.candidates({ id: draft.id, version, positionId });
      expect(pool?.find((person) => person.userId === userId)?.lastScheduled).toBe(date);
    }

    for (const replacement of ['leader', null]) {
      const action = replacement ? 'replaces' : 'clears';
      test(`retains the earlier accepted day when an editor ${action} the assignment`, async () => {
        const fixture = await partlyServed();
        const { target, schedule, detail } = fixture;
        const change = { ...target, type: 'assign', userId: replacement, version: 3 };
        expect(await schedule(change, 'editor')).toBe('ok');
        await expectEarlierAcceptance(fixture);
        const rows = await detail(draft.id);
        expect(rows.find((row) => row.id === target.positionId)).toMatchObject({
          serviceId: tomorrow.id,
          status: replacement ? 'assigned' : 'open',
          volunteer: replacement ? { userId: replacement } : undefined,
        });
      });
    }

    async function moveTomorrow(store: PlannerStore, version: number) {
      const moved = { ...edit, version, times: [yesterday, { ...tomorrow, time: '11:00' }] };
      const move = await reviewMove(store, moved);
      expect(move.positions).toMatchObject([{ before: [tomorrow.id], after: [tomorrow.id] }]);
      const review = { token: move.token, reconfirm: true };
      return await store.save({ type: 'plan', plan: moved, review });
    }

    test('keeps a withdrawn volunteer off a new rehearsal after serving yesterday', async () => {
      const { store, schedule, withdraw, detail, personal } = await partlyServed();
      expect(await schedule(withdraw, userId)).toBe('ok');
      const next = { ...edit, version: 4, times: [yesterday, rehearsal, tomorrow] };
      expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
      const rows = await detail(draft.id);
      expect(rows.find((row) => row.serviceId === yesterday.id)).toMatchObject({
        status: 'accepted',
        calls: { [rehearsal.id]: false },
      });
      expect(await personal()).toMatchObject({ duties: [] });
    });

    test('blocks shifting an accepted past service with the remaining plan', async () => {
      const fixture = await partlyServed();
      const { store, personal, request } = fixture;
      const next = { ...edit, version: 3, date: draft.date };
      const move = await reviewMove(store, next);
      expect(move.positions).toMatchObject([
        {
          blocked: true,
          changesPastService: true,
          before: [yesterday.id, tomorrow.id],
          after: [yesterday.id, tomorrow.id],
        },
      ]);
      const review = { token: move.token, reconfirm: true };
      expect(await store.save({ type: 'plan', plan: next, review })).toBe('reschedule_blocked');
      expect(await personal()).toMatchObject({
        duties: [
          { status: 'accepted', requestId: request.requestId, times: [{ id: tomorrow.id }] },
        ],
      });
      await expectEarlierAcceptance(fixture, 3);
    });

    test('blocks editing only the elapsed start of a confirmed position', async () => {
      const { store } = await partlyServed();
      const next = { ...edit, version: 3, times: [{ ...yesterday, time: '09:00' }, tomorrow] };
      const move = await reviewMove(store, next);
      expect(move.positions).toMatchObject([{ blocked: true }]);
      const review = { token: move.token, reconfirm: false };
      expect(await store.save({ type: 'plan', plan: next, review })).toBe('reschedule_blocked');
    });

    test('blocks backdating a confirmed start while another duty remains', async () => {
      const later = { ...tomorrow, id: crypto.randomUUID(), dayOffset: 3 };
      const { store } = await partlyServed([yesterday, tomorrow, later]);
      const earlier = { ...later, dayOffset: -1 };
      const next = { ...edit, version: 3, times: [yesterday, tomorrow, earlier] };
      const move = await reviewMove(store, next);
      expect(move.positions).toMatchObject([{ blocked: true, changesPastService: true }]);
    });

    test('counts earlier accepted dates in monthly limits when moving a later service', async () => {
      const { store, schedule, personal } = await confirmed();
      const times = [yesterday, { ...tomorrow, dayOffset: 31 }];
      await store.db.$client.query('UPDATE planner_plan SET times=$1', [JSON.stringify(times)]);
      const profile = await personal();
      const version = profile?.availability?.version;
      const preferences = { monthly: 1, times: [], weeks: [], limits: [{ teamId, monthly: 1 }] };
      const settings = { type: 'settings', version, edit: { kind: 'preferences', preferences } };
      expect(await schedule(settings, userId)).toBe('ok');
      // Move the April service into March after the volunteer has served on March 1.
      mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-02T12:00:00Z') });
      try {
        const next = { ...draft, version: 3, times: [yesterday, tomorrow] };
        const move = await reviewMove(store, next);
        const flags = ['frequency_limit', 'team_limit'];
        expect(move.positions[0]?.existing.preferences).toBeUndefined();
        expect(move.positions[0]?.proposed.preferences).toEqual(flags);
        const review = { token: move.token, reconfirm: true };
        expect(await store.save({ type: 'plan', plan: next, review })).toBe('ok');
        const updated = await personal();
        expect(updated?.duties[0]?.preferences).toEqual(flags);
        const later = { ...next, version: 4, times: [yesterday, { ...tomorrow, time: '11:00' }] };
        const again = await reviewMove(store, later);
        expect(again.positions[0]?.existing.preferences).toEqual(flags);
        expect(again.positions[0]?.proposed.preferences).toEqual(flags);
      } finally {
        mock.timers.reset();
      }
    });

    test('changes the venue for remaining duties while protecting the past start', async () => {
      const { store, personal } = await partlyServed();
      expect(await moveTomorrow(store, 3)).toBe('ok');
      const later = { ...tomorrow, time: '11:00' };
      const next = { ...edit, version: 4, venue: 'Chapel', times: [yesterday, later] };
      const move = await reviewMove(store, next);
      expect(move).toMatchObject({
        unchanged: [{ status: 'accepted', after: [yesterday.id] }],
        positions: [{ status: 'pending', after: [tomorrow.id], blocked: false }],
      });
      const review = { token: move.token, reconfirm: true };
      expect(await store.save({ type: 'plan', plan: next, review })).toBe('ok');
      expect(await personal()).toMatchObject({ duties: [{ venue: 'Chapel', status: 'pending' }] });
      const pastEdit = { ...next, version: 5, times: [{ ...yesterday, time: '09:00' }, later] };
      expect(await reviewMove(store, pastEdit)).toMatchObject({
        positions: [{ before: [yesterday.id], blocked: true }],
      });
    });

    test('retains the earlier accepted day when reconfirming a moved service', async () => {
      const fixture = await partlyServed();
      const { store, inbox, personal, schedule } = fixture;
      expect(await moveTomorrow(store, 3)).toBe('ok');
      await expectEarlierAcceptance(fixture);
      const notices = await inbox(userId);
      const reconfirm = notices?.filter((notice) => notice.kind === 'reconfirm');
      expect(reconfirm).toMatchObject([{ duties: [{ id: tomorrow.id }] }]);
      const current = await personal();
      expect(current?.duties).toMatchObject([
        { status: 'pending', times: [{ id: tomorrow.id, time: '11:00' }] },
      ]);
      const requestId = current?.duties[0]?.requestId;
      const reply = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
      expect(await schedule(reply, userId)).toBe('ok');
      const again = await previewReschedule({
        db: store.db,
        ...north,
        plan: { ...edit, version: 5 },
      });
      expect(again).toMatchObject({
        unchanged: [{ status: 'accepted', after: [yesterday.id] }],
        positions: [{ status: 'accepted', after: [tomorrow.id] }],
      });
    });

    test('keeps a past leader linked and sends reconfirmation to the new position', async () => {
      const { store, target, detail, inbox, personal } = await partlyServed();
      const { id, positionId } = target;
      const order = { items: [{ ...baptism(yesterday.id), positionId }], targetMinutes: null };
      expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
      expect(await moveTomorrow(store, 4)).toBe('ok');
      const rows = await detail(id);
      expect(rows.find((row) => row.id === positionId)).toMatchObject({
        status: 'accepted',
        serviceId: yesterday.id,
      });
      const notices = await inbox(userId);
      expect(notices?.filter((notice) => notice.kind === 'reconfirm')).toMatchObject([
        { duties: [{ id: tomorrow.id }] },
      ]);
      const current = await personal();
      expect(current?.duties).toMatchObject([{ status: 'pending', serviceId: tomorrow.id }]);
    });

    for (const audience of ['past service', 'upcoming service', 'whole plan']) {
      test(`keeps a restricted file for the ${audience} when reconfirmation splits a seat`, async () => {
        const { store, scope, target, personal, schedule, detail } = await partlyServed();
        const { id, positionId } = target;
        const pastOnly = audience === 'past service';
        const item = baptism(pastOnly ? yesterday.id : tomorrow.id);
        const leader = { ...baptism(pastOnly ? tomorrow.id : yesterday.id), positionId };
        const order = { items: [leader, item], targetMinutes: null };
        expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
        const storage = createFileStorage({ directory: test.info().outputPath('team') });
        const actor = { ...scope, storage };
        const input = { filename: 'Keys.key', size: 5 };
        const body = Readable.from([Buffer.from('stage')]);
        expect(await uploadMedia({ ...actor, input, body })).toBe('ok');
        const libraryPage = await searchMedia({ ...scope, input: { query: '', page: 0 } });
        const fileId = libraryPage?.results[0]?.id;
        if (!fileId) {
          throw new Error('Missing keyboard file');
        }
        const itemId = audience === 'whole plan' ? undefined : item.id;
        const destination = { type: 'plan', id, version: 4, itemId };
        const change = { type: 'attach', target: destination, positionId, fileId };
        expect(await changeMedia({ ...actor, change })).toBe('ok');
        const approve = async (version: number) =>
          await changePlanner({
            ...scope,
            rights: admin,
            publisher: { id: 'editor', name: 'Sam' },
            change: {
              type: 'publish',
              id,
              version,
              serviceTypeVersion: 1,
              reviewedLeaders: ['Max'],
            },
          });
        const view = { ...upcoming, plan: id, published: true };
        const published = async () => await store.read(view, reader);
        const expected = { attachments: [{ id: fileId, itemId }] };
        expect(await approve(5)).toBe('ok');
        expect(await published()).toMatchObject(expected);
        expect(await moveTomorrow(store, 6)).toBe('ok');
        expect(await published()).toMatchObject(expected);
        const current = await personal();
        const requestId = current?.duties[0]?.requestId;
        const reply = { type: 'respond', id, requestId, response: 'accepted' };
        expect(await schedule(reply, userId)).toBe('ok');
        expect(await approve(8)).toBe('ok');
        expect(await published()).toMatchObject(expected);
        const file = { ...reader, db: store.db, id: fileId, organizationId: 'org' };
        expect(await readMediaObject(file)).toMatchObject({ id: fileId });
        expect(await readMediaObject({ ...file, userId: 'leader' })).toBeNull();

        const rows = await detail(id);
        const remaining = rows.find((row) => row.serviceId === tomorrow.id);
        const seat = { id, positionId: remaining?.id };
        const replace = { ...seat, type: 'assign', version: 9, userId: 'leader' };
        expect(await schedule(replace, 'editor')).toBe('ok');
        expect(await schedule({ ...seat, type: 'request', version: 10 })).toBe('ok');
        expect(Boolean(await readMediaObject(file))).toBe(pastOnly);
        expect(Boolean(await readMediaObject({ ...file, userId: 'leader' }))).toBe(!pastOnly);
      });
    }

    test('leaves the plan and acceptance intact when reconfirmation exceeds the position limit', async () => {
      const { store, personal, inbox } = await fullPlan();
      const before = await personal();
      expect(await moveTomorrow(store, 3)).toBe('position_limit');
      expect(await personal()).toEqual(before);
      const notices = await inbox(userId);
      expect(notices?.some((notice) => notice.kind === 'reconfirm')).toBe(false);
    });

    test('retains the earlier accepted day when a volunteer withdraws', async () => {
      const { scope, board, schedule, withdraw, candidates, personal } = await partlyServed();
      const positionId = board.find((row) => row.seat === 2)?.id;
      const last = async (version: number) => {
        const pool = await candidates({ id: draft.id, version, positionId });
        return pool?.find((person) => person.userId === userId)?.lastScheduled;
      };
      const acceptance = async () => {
        const result = await scope.db.$client.query<{ request_id: string; responded_at: Date }>(
          `SELECT request_id, responded_at FROM planner_position
           WHERE plan_id=$1 AND user_id=$2 AND status='accepted'`,
          [draft.id, userId],
        );
        return result.rows;
      };
      const original = await acceptance();
      expect(await last(3)).toBe(date);
      expect(await schedule(withdraw, userId)).toBe('ok');
      expect(await acceptance()).toEqual(original);
      expect(await last(4)).toBe(date);
      const history = await readOverview({
        ...north,
        db: scope.db,
        coordinatorId: 'editor',
        view: { from: date, to: date },
      });
      expect(history?.team?.people.find((person) => person.userId === userId)).toMatchObject({
        accepted: 1,
        dates: [date],
      });
      const current = await personal();
      expect(current?.duties).toMatchObject([{ status: 'declined', times: [{ id: tomorrow.id }] }]);
      expect(current?.duties[0]?.requestId).not.toBe(withdraw.requestId);
    });

    test('preserves accepted services on withdrawal from a personal teardown call', async () => {
      const call = { ...tomorrow, kind: 'teardown' as const, optIn: true };
      const { scope, target, schedule, personal, withdraw, detail } = await partlyServed([
        yesterday,
        call,
      ]);
      await scope.db.$client.query('UPDATE planner_position SET attendance=$1 WHERE id=$2', [
        JSON.stringify({ [call.id]: true }),
        target.positionId,
      ]);
      expect(await schedule(withdraw, userId)).toBe('ok');
      const current = await personal();
      expect(current?.duties).toMatchObject([{ status: 'declined', times: [{ id: call.id }] }]);
      const rows = await detail(draft.id);
      expect(rows.find((row) => row.status === 'accepted')).toMatchObject({
        serviceId: yesterday.id,
        ended: true,
      });
      expect(rows.find((row) => row.id === target.positionId)).toMatchObject({ serviceIds: [] });
    });

    test('rejects a withdrawal that would exceed the position limit', async () => {
      const { schedule, withdraw, detail } = await fullPlan();
      const before = await detail(draft.id);
      expect(await schedule(withdraw, userId)).toBe('position_limit');
      expect(await detail(draft.id)).toEqual(before);
    });

    test('rejects a withdrawal that would duplicate a ministry seat', async () => {
      const { keys, schedule, withdraw, detail } = await partlyServed();
      const add = {
        type: 'ministry',
        id: draft.id,
        version: 3,
        teamId,
        teamVersion: 6,
        teamPositionId: keys.teamPositionId,
        serviceId: tomorrow.id,
      };
      expect(await schedule(add, 'editor')).toBe('ok');
      const before = await detail(draft.id);
      expect(await schedule(withdraw, userId)).toBe('duplicate_ministry');
      expect(await detail(draft.id)).toEqual(before);
    });

    test('rejects a withdrawal when the same leader is linked across both days', async () => {
      const { store, target, schedule, withdraw, detail } = await partlyServed();
      const { id, positionId } = target;
      const item = { ...baptism(yesterday.id), serviceIds: null, positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
      const before = await detail(id);
      expect(await schedule(withdraw, userId)).toBe('position_in_use');
      expect(await detail(id)).toEqual(before);
    });

    for (const mode of ['manual assignment', 'rotation']) {
      const prepare = async () => {
        const fixture = await setup();
        const { store, scope, keys, target, schedule } = fixture;
        expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
        const assign = async (version: number) => {
          if (mode === 'manual assignment') {
            return await schedule({ ...target, version, type: 'assign', userId });
          }
          const coordinator = {
            ...north,
            db: scope.db,
            coordinatorId: 'editor',
            upcomingServicesOnly: true,
          };
          const view = { from: date, to: date, serviceTypeId: serviceType.id };
          const matrix = await readOverview({ ...coordinator, view });
          const role = matrix?.team?.roles.find(
            (row) => row.teamPositionId === keys.teamPositionId && row.seat === 1 && !row.starts,
          );
          const input = {
            ...role,
            ...view,
            type: 'rotate',
            plans: [{ id: draft.id, version }],
            every: 1,
            users: [userId],
          };
          const review = await planBatch({ ...coordinator, input });
          if (typeof review === 'string') {
            throw new TypeError(review);
          }
          expect(review.dates[0]?.plan?.times).toHaveLength(1);
          return await planBatch({ ...coordinator, input, fingerprint: review.fingerprint });
        };
        return { ...fixture, assign };
      };

      test(`counts only invited service days after a ${mode}`, async () => {
        const { store, scope, target, schedule, assign } = await prepare();
        expect(await assign(2)).toBe('ok');
        expect(await schedule({ ...target, version: 3, type: 'request' })).toBe('ok');
        const personal = await readPersonalSchedule({ ...scope, userId });
        const duty = personal?.duties[0];
        expect(duty?.times).toMatchObject([{ id: tomorrow.id }]);
        const reply = {
          type: 'respond',
          id: draft.id,
          requestId: duty?.requestId,
          response: 'accepted',
        };
        expect(await schedule(reply, userId)).toBe('ok');
        await expectOneServiceDay(store, userId);
      });

      test(`rejects a ${mode} that would detach a past leader`, async () => {
        const { store, target, assign, detail } = await prepare();
        const item = { ...baptism(yesterday.id), positionId: target.positionId };
        const order = { items: [item], targetMinutes: null };
        expect(await store.save({ type: 'order', id: draft.id, version: 2, order })).toBe('ok');
        const before = await detail(draft.id);
        expect(await assign(3)).toBe('position_in_use');
        expect(await detail(draft.id)).toEqual(before);
      });

      test(`rejects a ${mode} that would duplicate a ministry seat`, async () => {
        const { keys, schedule, assign, detail } = await prepare();
        const add = {
          type: 'ministry',
          id: draft.id,
          version: 2,
          teamId,
          teamVersion: 5,
          teamPositionId: keys.teamPositionId,
          serviceId: tomorrow.id,
        };
        expect(await schedule(add, 'editor')).toBe('ok');
        const before = await detail(draft.id);
        expect(await assign(3)).toBe('duplicate_ministry');
        expect(await detail(draft.id)).toEqual(before);
      });
    }
  });

  test.describe('Automatic scheduling', () => {
    const source = { id: draft.id, version: 1 };
    const selection = { type: 'review', plans: [source], choices: [] };
    const policy = {
      type: 'rule',
      rule: {
        teamId,
        version: 0,
        service: 0,
        rehearsal: 0,
        gap: 0,
        requestText: 'Please help',
        reminderText: '',
        messageText: '',
        declines: 'refill',
      },
    };

    async function prepare() {
      const fixture = await setup();
      const { scope } = fixture;
      const run = async (input: unknown, userId = 'leader') =>
        await automaticSchedule({ ...scope, userId, input });
      const review = async (input: unknown = selection) => {
        const result = await run(input);
        if (typeof result === 'string' || !('seats' in result)) {
          throw new Error('Missing proposal');
        }
        return result;
      };
      const matrix = async (input: unknown) => {
        const preview = await staffMatrix({ ...scope, input });
        if (typeof preview === 'string') {
          throw new TypeError(preview);
        }
        return preview;
      };
      return { ...fixture, run, review, matrix };
    }

    function multiDayPlan() {
      const start = new Date(Date.now() - 10 * 60_000).toISOString();
      const service = (dayOffset: number) => ({
        id: crypto.randomUUID(),
        kind: 'service' as const,
        time: start.slice(11, 16),
        dayOffset,
        label: '',
      });
      const yesterday = service(-1);
      const current = service(0);
      const tomorrow = service(1);
      const times = [yesterday, current, tomorrow];
      const edit = { ...draft, version: 1, timezone: 'UTC', date: start.slice(0, 10), times };
      return { edit, yesterday, tomorrow };
    }

    for (const mode of ['automatic', 'matrix']) {
      test(`limits ${mode} assignments to reviewed starts in warnings and history`, async () => {
        const { store, scope, target, board, schedule, candidates, detail, review, run, matrix } =
          await prepare();
        const { edit, tomorrow } = multiDayPlan();
        expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
        const userId = 'musician';
        const { id, positionId } = target;
        const plans = [{ id, version: 2 }];
        const block = { type: 'availability', date: edit.date, unavailable: true };
        expect(await schedule(block, userId)).toBe('ok');
        if (mode === 'automatic') {
          const input = { ...selection, plans, choices: [{ positionId, userId }] };
          const { seats, fingerprint } = await review(input);
          expect(seats[0]?.times).toMatchObject([{ dayOffset: 1 }]);
          expect(await run({ ...input, type: 'apply', fingerprint })).toHaveProperty('runId');
        } else {
          const input = { type: 'cell', plans, positionId };
          const { seats, fingerprint } = await matrix(input);
          expect(seats[0]?.times).toMatchObject([{ dayOffset: 1 }]);
          const approval = { fingerprint, userId };
          expect(await staffMatrix({ ...scope, input, approval })).toBe('ok');
        }
        const positions = await detail(id);
        const assigned = positions.find((row) => row.id === positionId);
        expect(assigned).toMatchObject({ serviceId: tomorrow.id, unavailable: false });
        expect(await schedule({ type: 'request', ...target, version: 3 })).toBe('ok');
        const personal = await readPersonalSchedule({ ...scope, userId });
        const duty = personal?.duties[0];
        expect(duty?.times).toMatchObject([{ id: tomorrow.id }]);
        const reply = { type: 'respond', id, requestId: duty?.requestId, response: 'accepted' };
        expect(await schedule(reply, userId)).toBe('ok');
        const other = board.find((row) => row.seat === 2);
        const pool = await candidates({ id, version: 5, positionId: other?.id });
        const volunteer = pool?.find((person) => person.userId === userId);
        expect(volunteer).toBeDefined();
        expect(volunteer?.lastScheduled).toBeUndefined();
        await expectOneServiceDay(store, userId);
      });
    }

    test('restores all starts and explicit subsets after undoing partial assignments', async () => {
      const { store, target, board, keys, schedule, manage, member, detail, review, run } =
        await prepare();
      const { edit, yesterday, tomorrow } = multiDayPlan();
      const later = { ...tomorrow, id: crypto.randomUUID(), dayOffset: 2 };
      const call = { ...later, id: crypto.randomUUID(), kind: 'rehearsal' as const, dayOffset: 3 };
      const times = [...edit.times, later, call];
      expect(await store.save({ type: 'plan', plan: { ...edit, times } })).toBe('ok');
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      const { id, positionId } = target;
      const other = board.find((row) => row.seat === 2);
      const serviceIds = [tomorrow.id, yesterday.id];
      const calls = { [call.id]: false };
      const duties = { type: 'duties', ...target, version: 2, serviceId: null, serviceIds, calls };
      expect(await schedule(duties, 'editor')).toBe('ok');
      const item = { ...baptism(tomorrow.id), positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
      const choices = [
        { positionId, userId: 'musician' },
        { positionId: other?.id, userId: 'leader' },
      ];
      const input = { ...selection, plans: [{ id, version: 4 }], choices };
      const { fingerprint } = await review(input);
      const saved = await run({ ...input, type: 'apply', fingerprint });
      if (typeof saved === 'string' || !('runId' in saved)) {
        throw new Error('Missing undo');
      }
      const assigned = await detail(id);
      expect(assigned.find((row) => row.id === positionId)).toMatchObject({
        serviceId: tomorrow.id,
        calls,
      });
      expect(assigned.find((row) => row.id === other?.id)?.serviceIds).toEqual([
        tomorrow.id,
        later.id,
      ]);
      expect(await run({ type: 'undo', ...saved })).toBe('ok');
      const restored = await detail(id);
      expect(restored.find((row) => row.id === positionId)).toMatchObject({
        serviceId: null,
        serviceIds,
        calls,
      });
      expect(restored.find((row) => row.id === other?.id)).toEqual(other);
      // JSON null would look identical in the board but exclude every service in SQL.
      const all = await store.db.$client.query(
        'SELECT service_ids IS NULL AS unrestricted FROM planner_position WHERE id = $1',
        [other?.id],
      );
      expect(all.rows).toEqual([{ unrestricted: true }]);
    });

    test('applies a lineup to the only upcoming start of a split seat', async () => {
      const { scope, keys, board, manage, member, schedule, target, matrix, detail } =
        await prepare();
      const keyboard = keys.teamPositionId;
      const drums = board.find((row) => row.name === 'Drums')?.teamPositionId;
      expect(await manage({ ...member('leader', 5), positionIds: [keyboard] })).toBe('ok');
      expect(await manage({ ...member('editor', 6), positionIds: [drums] })).toBe('ok');
      const lineup = {
        type: 'lineup',
        name: 'Band A',
        teamId,
        serviceTypeId: serviceType.id,
        seats: [
          { positionId: keyboard, seat: 1, userId: 'musician' },
          { positionId: keyboard, seat: 2, userId: 'leader' },
          { positionId: drums, seat: 1, userId: 'editor' },
        ],
      };
      expect(await changePreset({ ...scope, input: lineup })).toBe('ok');
      const [later, earlier] = draft.times;
      const duties = { ...target, type: 'duties', serviceId: later?.id, calls: {} };
      expect(await schedule(duties, 'editor')).toBe('ok');
      const add = {
        type: 'ministry',
        id: draft.id,
        version: 2,
        teamId,
        teamVersion: 7,
        teamPositionId: keyboard,
        serviceId: earlier?.id,
      };
      expect(await schedule(add, 'editor')).toBe('ok');
      const overview = await readOverview({
        ...scope,
        coordinatorId: scope.userId,
        rights: admin,
        view: { from: draft.date, to: draft.date },
      });
      const lineupId = overview?.team?.lineups?.[0]?.id;
      const input = { type: 'lineup', lineupId, plans: [{ id: draft.id, version: 3 }] };
      const before = await matrix(input);
      expect(before.seats.some((seat) => seat.gap === 'matrix_missing')).toBe(true);

      mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-01T15:15:00Z') });
      try {
        const { seats, fingerprint } = await matrix(input);
        const seat = seats.find((row) => row.candidates[0]?.userId === 'musician');
        expect(seat?.times).toMatchObject([{ time: '11:00' }]);
        expect(await staffMatrix({ ...scope, input, approval: { fingerprint } })).toBe('ok');
        const positions = await detail(draft.id);
        expect(positions.find((row) => row.id === keys.id)?.volunteer?.userId).toBe('musician');
        expect(positions.find((row) => row.serviceId === earlier?.id)?.status).toBe('open');
      } finally {
        mock.timers.reset();
      }
    });

    test('rejects a run when two positions narrow to the same ministry seat', async () => {
      const { store, target, keys, schedule, manage, member, detail, review, run } =
        await prepare();
      const { edit, yesterday, tomorrow } = multiDayPlan();
      expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      const { id, positionId } = target;
      const add = {
        type: 'ministry',
        id,
        version: 2,
        teamId,
        teamVersion: 6,
        teamPositionId: keys.teamPositionId,
        serviceId: null,
        serviceIds: [yesterday.id, tomorrow.id],
      };
      expect(await schedule(add, 'editor')).toBe('ok');
      const before = await detail(id);
      const extra = before.find((row) => row.serviceIds);
      const choices = [
        { positionId, userId: 'musician' },
        { positionId: extra?.id, userId: 'leader' },
      ];
      const input = { ...selection, plans: [{ id, version: 3 }], choices };
      const { fingerprint } = await review(input);
      expect(await run({ ...input, type: 'apply', fingerprint })).toBe('duplicate_ministry');
      expect(await detail(id)).toEqual(before);
    });

    test('preserves the source when a matrix move would detach an earlier leader', async () => {
      const { store, scope, target, schedule, detail, matrix } = await prepare();
      const { edit, yesterday } = multiDayPlan();
      expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
      const { id, positionId } = target;
      const item = { ...baptism(yesterday.id), positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id, version: 2, order })).toBe('ok');
      const origin = { ...draft, id: crypto.randomUUID() };
      expect(await store.save({ type: 'plan', plan: origin })).toBe('ok');
      const positions = await detail(origin.id);
      const sourceId = positions[0]?.id;
      const from = { id: origin.id, version: 1, positionId: sourceId };
      expect(await schedule({ ...from, type: 'assign', userId: 'musician' })).toBe('ok');
      const before = await detail(origin.id);
      // The earlier leader link already makes the destination ineligible for signup.
      const destination = await detail(id);
      const plans = [
        { id, version: 3 },
        { id: origin.id, version: 2 },
      ];
      const input = { type: 'cell', plans, sourceId, positionId };
      const { fingerprint } = await matrix(input);
      const approval = { fingerprint };
      expect(await staffMatrix({ ...scope, input, approval })).toBe('position_in_use');
      expect(await detail(origin.id)).toEqual(before);
      expect(await detail(id)).toEqual(destination);
    });

    async function partialRefill() {
      const fixture = await confirmed();
      const { scope } = fixture;
      expect(await changeCommunications({ ...scope, change: policy })).toBe('ok');
      const { edit, yesterday, tomorrow } = multiDayPlan();
      await scope.db.$client.query('UPDATE planner_plan SET date=$1, times=$2, timezone=$3', [
        edit.date,
        JSON.stringify(edit.times),
        edit.timezone,
      ]);
      return { ...fixture, date: edit.date, yesterday, tomorrow };
    }

    test('limits a refill invitation to the remaining services after a withdrawal', async () => {
      const { store, schedule, request, personal, date, yesterday, tomorrow, detail } =
        await partialRefill();
      expect(await schedule({ type: 'availability', date, unavailable: true })).toBe('ok');
      expect(await schedule({ type: 'withdraw', ...request }, 'musician')).toBe('ok');
      const replacement = await personal('leader');
      expect(replacement?.duties).toMatchObject([
        {
          status: 'pending',
          unavailable: false,
          serviceId: tomorrow.id,
          times: [{ id: tomorrow.id }],
        },
      ]);
      const requestId = replacement?.duties[0]?.requestId;
      const reply = { type: 'respond', id: request.id, requestId, response: 'accepted' };
      expect(await schedule(reply, 'leader')).toBe('ok');
      const positions = await detail(request.id);
      expect(positions.find((row) => row.serviceId === yesterday.id)).toMatchObject({
        status: 'accepted',
        volunteer: { userId: 'musician' },
      });
      await expectOneServiceDay(store, 'leader');
    });

    test('keeps explicit starts when undoing a run without stored service selections', async () => {
      const { target, schedule, detail, review, run, scope } = await prepare();
      const { id, positionId } = target;
      const serviceId = draft.times[0]?.id;
      expect(await schedule({ ...target, type: 'duties', serviceId, calls: {} }, 'editor')).toBe(
        'ok',
      );
      const choices = [{ positionId, userId: 'musician' }];
      const input = { ...selection, plans: [{ id, version: 2 }], choices };
      const { fingerprint } = await review(input);
      const saved = await run({ ...input, type: 'apply', fingerprint });
      if (typeof saved === 'string' || !('runId' in saved)) {
        throw new Error('Missing undo');
      }
      await scope.db.$client.query(
        "UPDATE planner_position SET automatic = automatic #- '{previous,services}' WHERE id = $1",
        [positionId],
      );
      expect(await run({ type: 'undo', ...saved })).toBe('ok');
      const restored = await detail(id);
      expect(restored.find((row) => row.id === positionId)).toMatchObject({
        status: 'open',
        serviceId,
      });
    });

    test('keeps a withdrawn position closed when linked to an earlier start', async () => {
      const { store, target, yesterday, schedule, request, personal, detail, inbox } =
        await partialRefill();
      const { id, positionId } = target;
      const item = { ...baptism(yesterday.id), positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id, version: 3, order })).toBe('ok');
      expect(await schedule({ type: 'withdraw', ...request }, 'musician')).toBe('ok');
      const positions = await detail(id);
      expect(positions.find((row) => row.id === positionId)).toMatchObject({
        status: 'accepted',
        serviceId: yesterday.id,
        volunteer: { userId: 'musician' },
      });
      expect(positions.find((row) => row.status === 'declined')?.signup).toBe(false);
      const current = await personal();
      expect(current?.duties).toMatchObject([{ status: 'declined' }]);
      expect(current?.duties[0]?.requestId).not.toBe(request.requestId);
      expect(await personal('leader')).toMatchObject({ duties: [] });
      expect(await inbox('editor')).toMatchObject([{ kind: 'declined', name: 'Max' }]);
    });

    test('reserves scarce skills, reviews alternatives and undoes only the unsent run', async () => {
      const { manage, member, keys, board, review, run, detail, scope } = await prepare();
      const roles = [
        ...new Set(board.flatMap((row) => (row.teamPositionId ? [row.teamPositionId] : []))),
      ];
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      expect(await manage({ ...member('editor', 6), positionIds: roles })).toBe('ok');
      const initial = await review();
      expect(initial.seats.map((row) => row.name)).toEqual(['Drums', 'Keys', 'Keys']);
      expect(new Set(initial.seats.map((row) => row.selected))).toEqual(
        new Set(['leader', 'editor', 'musician']),
      );
      expect(initial.seats[0]?.times.map((row) => row.kind)).toEqual([
        'rehearsal',
        'arrival',
        'service',
        'service',
      ]);
      expect(JSON.stringify(initial)).not.toMatch(
        /membership|notes|email|blocks|expires|scripture|Choir/u,
      );
      const input = { ...selection, choices: [{ positionId: keys.id, userId: 'musician' }] };
      const reviewed = await review(input);
      expect(reviewed.seats[0]).toMatchObject({ positionId: keys.id, selected: 'musician' });
      expect(reviewed.seats[0]?.candidates).toHaveLength(3);
      expect(await run({ ...input, type: 'apply', fingerprint: initial.fingerprint })).toBe(
        'conflict',
      );
      const apply = { ...input, type: 'apply', fingerprint: reviewed.fingerprint };
      const saved = await run(apply);
      if (typeof saved === 'string' || !('runId' in saved)) {
        throw new Error('Missing undo');
      }
      expect(await run(apply)).toBe('conflict');
      const assigned = await detail(draft.id);
      expect(assigned.map((row) => row.status)).toEqual(['assigned', 'assigned', 'assigned']);
      expect(assigned.every((row) => row.serviceId === null && !row.serviceIds)).toBe(true);
      const personal = await readPersonalSchedule({ ...scope, userId: 'musician' });
      expect(personal?.duties).toEqual([]);
      const notices = await scope.db.$client.query('SELECT * FROM planner_notice');
      expect(notices.rows).toEqual([]);
      const undo = { type: 'undo', ...saved };
      expect(await run(undo, 'editor')).toBe('unavailable');
      expect(await run(undo)).toBe('ok');
      const restored = await detail(draft.id);
      expect(restored.map((row) => row.status)).toEqual(['open', 'open', 'open']);
      expect(await run(undo)).not.toBe('ok');
    });

    test('prioritizes two simultaneous openings over a single role with equally many candidates', async () => {
      const { manage, member, keys, board, review } = await prepare();
      const drums = board.find((row) => row.name === 'Drums');
      expect(await manage({ ...member('musician', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      expect(await manage({ ...member('leader', 6), positionIds: [drums?.teamPositionId] })).toBe(
        'ok',
      );
      expect(
        await manage({
          ...member('editor', 7),
          positionIds: [keys.teamPositionId, drums?.teamPositionId],
        }),
      ).toBe('ok');
      const result = await review();
      expect(result.seats.map((row) => row.name)).toEqual(['Keys', 'Keys', 'Drums']);
      expect(result.seats.map((row) => row.selected)).toEqual(['editor', 'musician', 'leader']);
      expect(result.seats.map((row) => row.reason)).toEqual([
        'auto_tied',
        'auto_only',
        'auto_only',
      ]);
    });

    test('rechecks authority, qualifications, rehearsal conflicts and plan state at apply', async () => {
      const { review, run, manage, member, schedule, scope, keys } = await prepare();
      expect(await run(selection, 'musician')).toBe('unavailable');
      expect(await run({ ...selection, teamId: crypto.randomUUID() })).toBe('unavailable');
      expect(await run({ ...selection, plans: [source, source] })).toBe('invalid');
      expect(
        await run({ ...selection, choices: [{ positionId: keys.id, userId: 'leader' }] }),
      ).toBe('conflict');
      const initial = await review();
      const apply = { ...selection, type: 'apply', fingerprint: initial.fingerprint };
      const block = { type: 'availability', date: '2099-02-25', unavailable: true };
      expect(await schedule(block, 'musician')).toBe('ok');
      expect(await run(apply)).toBe('conflict');
      const blocked = await review();
      expect(blocked.seats.every((row) => row.gap === 'auto_busy')).toBe(true);
      expect(await schedule({ ...block, unavailable: false }, 'musician')).toBe('ok');
      expect(await manage({ ...member('musician', 5), active: false, leader: false })).toBe('ok');
      expect(await run(apply)).toBe('conflict');
      const inactive = await review();
      expect(inactive.seats.every((row) => row.gap === 'auto_unqualified')).toBe(true);
      expect(await manage({ ...member('leader', 6), leader: false })).toBe('ok');
      expect(await run(apply)).toBe('unavailable');
      await scope.db.$client.query('UPDATE planner_plan SET cancelled=true');
      expect(await run(selection, 'editor')).toBe('conflict');
      await scope.db.$client.query('UPDATE planner_plan SET cancelled=false, archived=true');
      expect(await run(selection, 'editor')).toBe('conflict');
    });

    test('balances recent service days against past acceptances and undoes both dates atomically', async () => {
      const { review, run, scope, manage, member, store, board, keys, detail } = await prepare();
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      const other = { id: crypto.randomUUID(), version: 1 };
      expect(
        await store.save({ type: 'copy', ...source, newId: other.id, date: '2099-03-08' }),
      ).toBe('ok');
      const secondBoard = await detail(other.id);
      const choices = [...board, ...secondBoard].flatMap((row) =>
        row.name === 'Keys' && row.seat === 1 ? [] : [{ positionId: row.id, userId: null }],
      );
      const input = { ...selection, choices, plans: [source, other] };
      await scope.db.$client.query(`
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          SELECT church_id, 'past', service_type_id, '2020-03-01', timezone, '', '', '', '', '', times FROM planner_plan LIMIT 1;
        INSERT INTO planner_position (church_id, plan_id, id, name, user_id, membership, status)
          VALUES ('north','past','previous','Piano','leader','["c","l"]','accepted');
      `);
      const suggestion = await review(input);
      const seats = suggestion.seats.filter((row) => row.selected);
      expect(seats.map((row) => row.selected)).toEqual(['musician', 'leader']);
      expect(seats.map((row) => row.reason)).toEqual(['auto_history', 'auto_lighter']);
      expect(seats[0]?.candidates[1]).toMatchObject({ name: 'Kim', lastScheduled: '2020-03-01' });
      expect(seats[1]?.candidates[1]).toMatchObject({ name: 'Max', workload: 1 });
      const saved = await run({ ...input, type: 'apply', fingerprint: suggestion.fingerprint });
      if (typeof saved === 'string' || !('runId' in saved)) {
        throw new Error('Missing undo');
      }
      expect(await run({ type: 'undo', ...saved, planIds: [other.id] })).toBe('conflict');
      const assigned = await detail(other.id);
      expect(assigned.filter((row) => row.status === 'assigned')).toHaveLength(1);
      expect(await run({ type: 'undo', ...saved })).toBe('ok');
      const counts = await scope.db.$client.query(
        'SELECT status FROM planner_position WHERE status IS NOT NULL',
      );
      expect(counts.rows).toEqual([{ status: 'accepted' }]);
    });

    test('ranks confirmed household matches at each proposed start without disclosing the link', async () => {
      const { scope, manage, member, keys, review, board } = await prepare();
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      expect(await manage({ ...member('editor', 6), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      const spare = board.find((row) => row.seat === 2);
      const input = { ...selection, choices: [{ positionId: spare?.id, userId: null }] };
      await scope.db.$client.query(`
        INSERT INTO planner_household (church_id,id,owner,membership,partner,partner_membership,mode,confirmed,expires)
        VALUES ('north','private-link','leader','["c","l"]','musician','["b","m"]','together',true,now());
      `);
      const paired = await review(input);
      const keysSeat = paired.seats.find((row) => row.positionId === keys.id);
      expect(keysSeat?.selected).toBe('leader');
      expect(keysSeat?.reason).toBe('auto_preferred');
      const drums = paired.seats.find((row) => row.name === 'Drums');
      expect(drums?.candidates[0]?.preferences).toBeUndefined();
      expect(JSON.stringify(paired)).not.toMatch(/private-link|partner|together|membership/u);
      await scope.db.$client.query("UPDATE planner_household SET mode='separate'");
      const separate = await review(input);
      expect(separate.seats.find((row) => row.positionId === keys.id)?.selected).toBe('editor');
    });

    test('keeps a decline closed after its policy author loses the team', async () => {
      const { scope, member, manage, schedule, request, detail, claim } = await confirmed();
      expect(await changeCommunications({ ...scope, userId: 'leader', change: policy })).toBe('ok');
      expect(await manage({ ...member('leader', 6), leader: false })).toBe('ok');
      expect(await schedule({ type: 'withdraw', ...request }, 'musician')).toBe('ok');
      const current = await detail(draft.id);
      expect(current.find((row) => row.id === claim.positionId)).toMatchObject({
        status: 'declined',
        signup: false,
      });
    });

    test('balances workload and blocks personal and team caps across proposed dates', async () => {
      const { store, scope, manage, member, board, review, run, schedule, detail } =
        await prepare();
      const other = { id: crypto.randomUUID(), version: 1 };
      const next = { id: crypto.randomUUID(), version: 1 };
      expect(
        await store.save({ type: 'copy', ...source, newId: other.id, date: '2099-03-08' }),
      ).toBe('ok');
      expect(
        await store.save({ type: 'copy', ...source, newId: next.id, date: '2099-03-15' }),
      ).toBe('ok');
      const roles = [
        ...new Set(board.flatMap((row) => (row.teamPositionId ? [row.teamPositionId] : []))),
      ];
      expect(await manage({ ...member('leader', 5), positionIds: roles })).toBe('ok');
      const input = { ...selection, plans: [source, other, next] };
      const before = await review(input);
      expect(before.seats.filter((row) => row.selected)).toHaveLength(6);
      const limit = async (userId: string, monthly: number | null) => {
        const profile = await readPersonalSchedule({ ...scope, userId });
        expect(
          await schedule(
            {
              type: 'settings',
              version: profile?.availability?.version,
              edit: {
                kind: 'preferences',
                preferences: {
                  monthly,
                  times: ['09:00'],
                  weeks: [1],
                  limits: monthly ? [] : [{ teamId, monthly: 1 }],
                },
              },
            },
            userId,
          ),
        ).toBe('ok');
      };
      await limit('leader', 1);
      await limit('musician', null);
      expect(await run({ ...input, type: 'apply', fingerprint: before.fingerprint })).toBe(
        'conflict',
      );
      const proposed = await review(input);
      const people = proposed.seats.filter((row) => row.selected);
      expect(people).toHaveLength(2);
      expect(people.every((row) => row.planId === draft.id)).toBe(true);
      expect(people[0]?.candidates[0]?.preferences).toEqual(['time_preference']);
      expect(proposed.seats.filter((row) => row.gap === 'auto_limit')).toHaveLength(6);
      const saved = await run({ ...input, type: 'apply', fingerprint: proposed.fingerprint });
      expect(saved).toMatchObject({ planIds: [draft.id] });
      const later = await review({ ...selection, plans: [other] });
      expect(later.seats.every((row) => row.gap === 'auto_limit')).toBe(true);
      const positionId = people[0]?.positionId;
      expect(await schedule({ type: 'request', id: draft.id, version: 2, positionId })).toBe('ok');
      expect(typeof saved !== 'string' && (await run({ type: 'undo', ...saved }))).toBe('conflict');
      const pending = await detail(draft.id);
      expect(pending.find((row) => row.id === positionId)?.status).toBe('pending');
    });

    test('keeps accepted duties and resolves conflicts between overlapping plans', async () => {
      const { scope, review, store, run, detail, schedule, keys } = await prepare();
      const other = { id: crypto.randomUUID(), version: 1 };
      expect(
        await store.save({
          type: 'plan',
          plan: { ...draft, id: other.id, serviceTypeId: second.id },
        }),
      ).toBe('ok');
      const input = { ...selection, plans: [source, other] };
      const proposed = await review(input);
      expect(proposed.seats.filter((row) => row.selected)).toHaveLength(1);
      const target = { ...source, positionId: keys.id };
      expect(await schedule({ type: 'assign', ...target, userId: 'musician' })).toBe('ok');
      expect(await schedule({ type: 'request', ...target, version: 2 })).toBe('ok');
      const personal = await readPersonalSchedule({ ...scope, userId: 'musician' });
      expect(
        await schedule(
          {
            type: 'respond',
            id: draft.id,
            requestId: personal?.duties[0]?.requestId,
            response: 'accepted',
          },
          'musician',
        ),
      ).toBe('ok');
      expect(await run(input)).toBe('conflict');
      const fresh = await review({ ...input, plans: [{ ...source, version: 4 }, other] });
      expect(fresh.seats).toHaveLength(5);
      expect(fresh.seats.every((row) => row.gap === 'auto_busy')).toBe(true);
      const accepted = await detail(draft.id);
      expect(accepted.find((row) => row.id === keys.id)?.status).toBe('accepted');
    });

    test('notifies the coordinator when a withdrawal triggers a replacement request', async () => {
      const { scope, schedule, request, personal, inbox } = await confirmed();
      expect(await changeCommunications({ ...scope, userId: 'leader', change: policy })).toBe('ok');
      expect(await schedule({ type: 'withdraw', ...request }, 'musician')).toBe('ok');
      const replacement = await personal('leader');
      expect(replacement?.duties).toMatchObject([{ status: 'pending' }]);
      expect(await inbox('editor')).toMatchObject([{ kind: 'declined', name: 'Max' }]);
      await scope.db.$client.query(`
        DELETE FROM church_member WHERE id = 'm';
        INSERT INTO church_member (id,church_id,user_id,role) VALUES ('rejoined','north','musician','member');
      `);
      expect(await inbox('editor')).toEqual([]);
      expect(await inbox('leader')).toMatchObject([{ kind: 'request' }]);
    });

    test('invites a single replacement and stops when both volunteers decline', async () => {
      const { scope, schedule, request, personal, inbox, detail, claim, openings } =
        await confirmed();
      expect(await changeCommunications({ ...scope, userId: 'musician', change: policy })).toBe(
        'unavailable',
      );
      expect(await changeCommunications({ ...scope, userId: 'leader', change: policy })).toBe('ok');
      const withdraw = { type: 'withdraw', ...request, reason: 'Private appointment' };
      expect(await schedule(withdraw, 'musician')).toBe('ok');
      expect(await schedule(withdraw, 'musician')).toBe('conflict');
      const replacement = await personal('leader');
      expect(replacement?.duties).toMatchObject([{ status: 'pending', name: 'Keys' }]);
      const notices = await inbox('leader');
      expect(notices?.map((row) => row.kind).toSorted()).toEqual(['declined', 'request']);
      expect(notices?.find((row) => row.kind === 'request')?.body).toBe('Please help');
      expect(JSON.stringify([notices, replacement])).not.toContain('Private appointment');
      const position = async () => {
        const rows = await detail(draft.id);
        return rows.find((row) => row.id === claim.positionId);
      };
      expect(await position()).toMatchObject({
        status: 'pending',
        delivery: 'queued',
        volunteer: { userId: 'leader' },
      });
      const decline = {
        type: 'respond',
        id: draft.id,
        requestId: replacement?.duties[0]?.requestId,
        response: 'declined',
      };
      expect(await schedule(decline)).toBe('ok');
      expect(await position()).toMatchObject({ status: 'declined', signup: true });
      const replies = await inbox('editor');
      expect(replies?.map((row) => row.name).toSorted()).toEqual(['Kim', 'Max']);
      expect(replies?.map((row) => row.kind)).toEqual(['declined', 'declined']);
      expect(await inbox('leader')).toMatchObject([{ kind: 'declined', name: 'Max' }]);
      expect(await openings('musician')).toBeUndefined();
      const previous = await personal();
      expect(previous?.duties).toEqual([]);
      const deliveries = await scope.db.$client.query('SELECT * FROM planner_delivery');
      expect(deliveries.rows).toHaveLength(1);
    });

    test('falls back to signup on conflicts and restores the private decline on undo', async () => {
      const { scope, schedule, request, claim, detail } = await confirmed();
      expect(await changeCommunications({ ...scope, change: policy })).toBe('ok');
      const block = { type: 'availability', date: draft.date, unavailable: true };
      expect(await schedule(block)).toBe('ok');
      expect(await schedule({ type: 'withdraw', ...request, reason: 'Private' }, 'musician')).toBe(
        'ok',
      );
      const position = async () => {
        const rows = await detail(draft.id);
        return rows.find((row) => row.id === claim.positionId);
      };
      expect(await position()).toMatchObject({ status: 'declined', signup: true });
      expect(await schedule({ ...block, unavailable: false })).toBe('ok');
      const input = {
        ...selection,
        plans: [{ ...source, version: 4 }],
        choices: [{ positionId: claim.positionId, userId: 'leader' }],
      };
      const review = await automaticSchedule({ ...scope, input });
      if (typeof review === 'string' || !('seats' in review)) {
        throw new Error('Missing proposal');
      }
      expect(JSON.stringify(review)).not.toContain('Private');
      const saved = await automaticSchedule({
        ...scope,
        input: { ...input, type: 'apply', fingerprint: review.fingerprint },
      });
      expect(await position()).toMatchObject({ status: 'assigned', signup: false });
      expect(
        typeof saved !== 'string' &&
          (await automaticSchedule({ ...scope, input: { type: 'undo', ...saved } })),
      ).toBe('ok');
      expect(await position()).toMatchObject({
        status: 'declined',
        declineReason: 'Private',
        signup: true,
      });
    });
  });

  test.describe('Signup sheets', () => {
    const date = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const splitTimes = draft.times.map((time, index) =>
      index === 0 ? { ...time, dayOffset: 4 } : time,
    );
    const remainingDates = [4, 5].map((offset) =>
      new Date(Date.parse(date) + offset * 86_400_000).toISOString().slice(0, 10),
    );

    test('excludes past services from the history of a new signup', async () => {
      const { store, scope, target, schedule, candidates, board } = await setup();
      const split = { ...draft, version: 1, date, times: splitTimes };
      expect(await store.save({ type: 'plan', plan: split })).toBe('ok');
      expect(await schedule({ type: 'sheet', ...target, version: 2, open: true })).toBe('ok');
      const profile = await readPersonalSchedule({ ...scope, userId: 'musician' });
      const offer = profile?.opportunities?.[0];
      const claim = { type: 'signup', ...target, version: offer?.version, offerId: offer?.offerId };
      expect(await schedule(claim, 'musician')).toBe('ok');
      const other = board.find((position) => position.id !== target.positionId);
      const pool = await candidates({ id: draft.id, version: 4, positionId: other?.id });
      const volunteer = pool?.find((person) => person.userId === 'musician');
      expect(volunteer).toBeDefined();
      expect(volunteer?.lastScheduled).toBeUndefined();
      await expectOneServiceDay(store, 'musician');
    });

    async function partialCover() {
      const fixture = await confirmed();
      const { scope, schedule, openings, ask, claim } = fixture;
      // The first service has passed. Only two of the three remaining starts belong to this seat.
      const [first, earlier] = draft.times;
      if (!earlier || !first) {
        throw new Error('Missing services');
      }
      const later = { ...first, id: crypto.randomUUID(), dayOffset: 5 };
      const other = { ...earlier, id: crypto.randomUUID(), dayOffset: 6 };
      const calls = draft.times.filter((slot) => slot.kind === 'rehearsal');
      const times = [
        earlier,
        other,
        { ...first, dayOffset: 4 },
        ...calls.map((slot) => ({ ...slot, dayOffset: 4 })),
        later,
      ];
      await scope.db.$client.query('UPDATE planner_plan SET date=$1, times=$2', [
        date,
        JSON.stringify(times),
      ]);
      await scope.db.$client.query('UPDATE planner_position SET service_ids=$1 WHERE id=$2', [
        JSON.stringify([earlier.id, first.id, later.id]),
        claim.positionId,
      ]);
      expect(await schedule(ask, 'musician')).toBe('ok');
      const [offer] = (await openings('leader')) ?? [];
      expect(offer?.times.map((slot) => slot.kind)).toEqual(['service', 'rehearsal', 'service']);
      const answer = {
        ...claim,
        type: 'answerSubstitute',
        version: offer?.version,
        offerId: offer?.offerId,
        response: 'accepted',
      };
      return { ...fixture, offer, answer, pastId: earlier.id };
    }

    test('keeps past services with the original volunteer when a substitute accepts', async () => {
      const { scope, schedule, personal, candidates, board, offer, answer, inbox } =
        await partialCover();
      expect(await schedule(answer)).toBe('ok');
      expect(await inbox('musician')).toMatchObject([{ kind: 'covered', dates: remainingDates }]);
      expect(await inbox('editor')).toMatchObject([{ kind: 'replaced', dates: remainingDates }]);
      const other = board.find((position) => position.seat === 2);
      const pool = await candidates({ id: draft.id, version: 5, positionId: other?.id });
      expect(pool?.find((person) => person.userId === 'musician')?.lastScheduled).toBe(date);
      expect(pool?.find((person) => person.userId === 'leader')?.lastScheduled).toBeUndefined();
      expect(await personal()).toMatchObject({ duties: [] });
      const replacement = await personal('leader');
      expect(replacement?.duties[0]?.times).toEqual(offer?.times);
      const events = async (userId: string) => {
        const token = await changeCalendar({
          ...scope,
          userId,
          locale: 'en',
          operation: 'generate',
        });
        const feed = await readCalendar(scope.db, token ?? '');
        return feed?.events.map((event) => event.start);
      };
      expect(await events('musician')).toEqual([]);
      expect(await events('leader')).toEqual(offer?.times.map((slot) => slot.start));
    });

    test('drops started services from an outstanding substitute invitation', async () => {
      const { inbox, offer, openings } = await partialCover();
      const first = offer?.times[0];
      if (!first) {
        throw new Error('Missing first service');
      }
      const invitation = async () => {
        const notices = await inbox('leader');
        return notices?.find((entry) => entry.kind === 'substitute');
      };
      expect(await invitation()).toMatchObject({ dates: remainingDates });
      mock.timers.enable({ apis: ['Date'], now: first.start });
      try {
        const [current] = (await openings('leader')) ?? [];
        expect(current?.times.filter((slot) => slot.kind === 'service')).toEqual([offer.times[2]]);
        expect(await invitation()).toMatchObject({ dates: remainingDates.slice(1) });
      } finally {
        mock.timers.reset();
      }
    });

    test('shows only offered service dates when a substitute passes', async () => {
      const { inbox, schedule, answer } = await partialCover();
      expect(await inbox('leader')).toContainEqual(
        expect.objectContaining({ kind: 'substitute', dates: remainingDates }),
      );
      expect(await schedule({ ...answer, response: 'declined' })).toBe('ok');
      expect(await inbox('musician')).toMatchObject([{ kind: 'passed', dates: remainingDates }]);
    });

    test('keeps the original leader when a past service links to the position', async () => {
      const { store, schedule, answer, pastId, personal, inbox, choices, ask } =
        await partialCover();
      const item = { ...baptism(pastId), positionId: answer.positionId };
      const order = { items: [item], targetMinutes: null };
      expect(await store.save({ type: 'order', id: draft.id, version: 4, order })).toBe('ok');
      expect(await schedule({ ...answer, version: 5 })).toBe('position_in_use');
      const original = await personal();
      expect(original?.duties[0]).toMatchObject({
        status: 'accepted',
        pendingSubstitute: answer.offerId,
      });
      expect(await personal('leader')).toMatchObject({
        duties: [],
        opportunities: [{ offerId: answer.offerId, substitute: true, blocked: true }],
      });
      expect(await inbox('leader')).not.toContainEqual(
        expect.objectContaining({ kind: 'substitute' }),
      );
      expect(await schedule({ ...answer, version: 5, response: 'declined' })).toBe('ok');
      expect(await choices()).toMatchObject({ people: [] });
      expect(await schedule({ ...ask, version: 6 }, 'musician')).toBe('conflict');
      const replacement = await personal('leader');
      expect(replacement?.opportunities).toBeUndefined();
    });

    test('limits signup to eligible volunteers and rechecks the sheet, time and availability', async () => {
      const { schedule, openings, claim, open, scope, detail } = await sheet();
      const offers = await openings();
      expect(offers).toMatchObject([
        { name: 'Keys', seat: 1, date: draft.date, substitute: false },
      ]);
      expect(JSON.stringify(offers)).not.toMatch(
        /Palm Sunday|Private notes|Choir|John 12|membership/u,
      );
      expect(await openings('leader')).toBeUndefined();
      expect(await schedule(claim)).toBe('conflict');
      expect(await schedule(claim, 'editor')).toBe('conflict');
      const block = { type: 'availability', date: '2099-02-25', unavailable: true };
      expect(await schedule(block, 'musician')).toBe('ok');
      expect(await openings()).toBeUndefined();
      expect(await schedule(claim, 'musician')).toBe('conflict');
      expect(await schedule({ ...block, unavailable: false }, 'musician')).toBe('ok');
      expect(await schedule({ ...open, open: false, version: 2 })).toBe('ok');
      expect(await openings()).toBeUndefined();
      expect(await schedule({ ...open, version: 3 })).toBe('ok');
      expect(await schedule({ ...claim, version: 4 }, 'musician')).toBe('conflict');
      const [fresh] = (await openings()) ?? [];
      await scope.db.$client.query("UPDATE planner_plan SET date = '2000-01-01'");
      expect(await schedule({ ...claim, version: 4, offerId: fresh?.offerId }, 'musician')).toBe(
        'conflict',
      );
      expect(await openings()).toBeUndefined();
      const positions = await detail(draft.id);
      expect(positions.find((row) => row.id === claim.positionId)?.status).toBe('open');
    });

    test('pages a later cover request before commitments without repeating it', async () => {
      const { scope, schedule, ask } = await confirmed();
      expect(await schedule(ask, 'musician')).toBe('ok');
      await scope.db.$client.query(`
        INSERT INTO planner_plan
          (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          SELECT 'north', n, '${serviceType.id}', CURRENT_DATE + n, 'UTC', '', '', '', '', '',
            '[{"id":"service","kind":"service","dayOffset":0,"time":"09:00"}]'
          FROM generate_series(1, 20) n;
        INSERT INTO planner_position
          (church_id, plan_id, id, name, user_id, membership, status, request_id)
          SELECT 'north', n, n, 'Role', 'leader', substitute->>'membership', 'accepted', gen_random_uuid()
          FROM planner_position CROSS JOIN generate_series(1, 20) n WHERE substitute IS NOT NULL;
      `);
      const read = async (page: number) =>
        await readPersonalSchedule({ ...scope, userId: 'leader', page });
      const first = await read(0);
      expect(first?.opportunities).toMatchObject([{ substitute: true }]);
      expect(first?.duties).toHaveLength(19);
      expect(first?.hasNext).toBe(true);
      const next = await read(1);
      expect(next?.opportunities).toBeUndefined();
      expect(next?.duties).toMatchObject([{ id: '20' }]);
    });

    test('retires old signup links on rescheduling and substitute offers on cancellation', async () => {
      const { store, schedule, openings, open, claim, qualify, personal, scope } = await sheet();
      const edit = { ...draft, version: 2, venue: 'Other hall' };
      expect(await store.save({ type: 'plan', plan: edit })).toBe('ok');
      expect(await openings()).toBeUndefined();
      expect(await schedule({ ...claim, version: 3 }, 'musician')).toBe('conflict');
      expect(await schedule({ ...open, version: 3 })).toBe('ok');
      await qualify();
      const [offer] = (await openings()) ?? [];
      expect(await schedule({ ...claim, version: 4, offerId: offer?.offerId }, 'musician')).toBe(
        'ok',
      );
      const original = await personal();
      const request = { id: draft.id, requestId: original?.duties[0]?.requestId };
      const choices = await readSubstitutes({ ...scope, userId: 'musician', request });
      expect(
        await schedule(
          {
            type: 'askSubstitute',
            ...request,
            version: 5,
            key: choices?.people[0]?.key,
          },
          'musician',
        ),
      ).toBe('ok');
      const [invitation] = (await openings('leader')) ?? [];
      expect(invitation?.substitute).toBe(true);
      const cancel = { type: 'cancel', id: draft.id, version: 6, cancelled: true } as const;
      expect(await store.save(cancel)).toBe('ok');
      expect(await store.save({ ...cancel, version: 7, cancelled: false })).toBe('ok');
      expect(await openings('leader')).toBeUndefined();
      expect(
        await schedule({
          ...claim,
          type: 'answerSubstitute',
          response: 'accepted',
          version: 8,
          offerId: invitation?.offerId,
        }),
      ).toBe('conflict');
      expect(await personal()).toMatchObject({
        duties: [{ status: 'accepted', canFindSubstitute: true }],
      });
    });

    test('retires a substitute offer and rejects a stale qualification review', async () => {
      const { schedule, scope, personal, openings, ask, claim, manage, member, store } =
        await confirmed();
      expect(await schedule(ask, 'musician')).toBe('ok');
      const [invitation] = (await openings('leader')) ?? [];
      expect(invitation?.substitute).toBe(true);
      const edit = { ...draft, version: 4, venue: 'Hall' };
      const review = async () => {
        const result = await previewReschedule({ ...scope, rights: admin, plan: edit });
        if (typeof result === 'string') {
          throw new TypeError(result);
        }
        return result;
      };
      const initial = await review();
      expect(initial.positions).toMatchObject([{ substitute: true, blocked: false }]);
      const move = {
        type: 'plan',
        plan: edit,
        review: { token: initial.token, reconfirm: false },
      } as const;
      expect(await manage({ ...member('musician', 6), active: false })).toBe('ok');
      expect(await store.save(move)).toBe('conflict');
      const blocked = await review();
      expect(blocked.positions).toMatchObject([{ blocked: true }]);
      expect(await store.save({ ...move, review: { ...move.review, token: blocked.token } })).toBe(
        'reschedule_blocked',
      );
      expect(await manage(member('musician', 7))).toBe('ok');
      const fresh = await review();
      expect(await store.save({ ...move, review: { ...move.review, token: fresh.token } })).toBe(
        'ok',
      );
      expect(await openings('leader')).toBeUndefined();
      expect(
        await schedule({
          ...claim,
          type: 'answerSubstitute',
          response: 'accepted',
          version: 5,
          offerId: invitation?.offerId,
        }),
      ).toBe('conflict');
      expect(await personal()).toMatchObject({
        duties: [{ status: 'accepted', venue: 'Hall', canFindSubstitute: true }],
      });
    });

    test('transfers calendar coverage only when the invited substitute confirms', async () => {
      const { schedule, scope, personal, openings, choices, inbox, ask, request, claim } =
        await confirmed();
      const token = async (userId: string) =>
        (await changeCalendar({ ...scope, userId, locale: 'en', operation: 'generate' })) ?? '';
      const original = await token('musician');
      const next = await token('leader');
      const events = async (key: string) => {
        const feed = await readCalendar(scope.db, key);
        return feed?.events ?? [];
      };
      expect(await choices('leader')).toBeNull();
      expect(await schedule(ask)).toBe('conflict');
      expect(await schedule(ask, 'musician')).toBe('ok');
      expect(await schedule(ask, 'musician')).toBe('conflict');
      expect(await inbox('leader')).toContainEqual(expect.objectContaining({ kind: 'substitute' }));
      expect(await events(original)).toHaveLength(3);
      expect(await events(next)).toHaveLength(0);
      const [offer] = (await openings('leader')) ?? [];
      expect(offer?.substitute).toBe(true);
      const answer = {
        ...claim,
        type: 'answerSubstitute',
        version: offer?.version,
        offerId: offer?.offerId,
        response: 'accepted',
      };
      expect(await schedule(answer, 'musician')).toBe('conflict');
      const block = { type: 'availability', date: draft.date, unavailable: true };
      expect(await schedule(block)).toBe('ok');
      expect(await schedule(answer)).toBe('conflict');
      expect(await openings('leader')).toMatchObject([{ blocked: true }]);
      expect(await schedule({ ...block, unavailable: false })).toBe('ok');
      expect(await schedule(answer)).toBe('ok');
      expect(await schedule(answer)).toBe('conflict');
      expect(await schedule({ ...request, type: 'withdraw' }, 'musician')).toBe('conflict');
      expect(await events(original)).toHaveLength(0);
      expect(await events(next)).toHaveLength(3);
      expect(await personal()).toMatchObject({ duties: [] });
      const confirmedSchedule = await personal('leader');
      const replacement = confirmedSchedule?.duties[0];
      expect(replacement?.status).toBe('accepted');
      expect(replacement?.requestId).not.toBe(request.requestId);
      expect(await inbox('editor')).toMatchObject([{ kind: 'replaced', name: 'Kim' }]);
      expect(await inbox('musician')).toMatchObject([{ kind: 'covered' }]);
    });

    test('retires refused and cancelled offers without removing the original acceptance', async () => {
      const { schedule, personal, openings, inbox, ask, claim, request, choices, member, manage } =
        await confirmed();
      expect(await schedule(ask, 'musician')).toBe('ok');
      const [offer] = (await openings('leader')) ?? [];
      const answer = {
        ...claim,
        type: 'answerSubstitute',
        version: offer?.version,
        offerId: offer?.offerId,
      };
      expect(await schedule({ ...answer, response: 'declined' })).toBe('ok');
      expect(await inbox('musician')).toMatchObject([{ kind: 'passed' }]);
      const updated = await choices();
      expect(await schedule({ ...ask, version: updated?.version }, 'musician')).toBe('ok');
      const [fresh] = (await openings('leader')) ?? [];
      expect(await schedule({ ...answer, version: fresh?.version, response: 'accepted' })).toBe(
        'conflict',
      );
      expect(await manage({ ...member('leader', 6), active: false })).toBe('ok');
      expect(await openings('leader')).toBeUndefined();
      expect(
        await schedule({
          ...answer,
          version: fresh?.version,
          offerId: fresh?.offerId,
          response: 'accepted',
        }),
      ).toBe('conflict');
      expect(
        await schedule(
          { type: 'cancelSubstitute', ...request, offerId: fresh?.offerId },
          'musician',
        ),
      ).toBe('ok');
      expect(await personal()).toMatchObject({ duties: [{ status: 'accepted' }] });
      expect(await choices()).toMatchObject({ people: [] });
    });

    test('reopens a withdrawal by policy and keeps the reason private through a new claim', async () => {
      const { schedule, personal, openings, inbox, scope, detail, request, claim, ask } =
        await confirmed();
      const rule = {
        teamId,
        version: 0,
        service: 0,
        rehearsal: 0,
        gap: 0,
        requestText: '',
        reminderText: '',
        messageText: '',
        declines: 'notify',
      };
      const policy = async (userId: string) =>
        await changeCommunications({ ...scope, userId, change: { type: 'rule', rule } });
      expect(await policy('musician')).toBe('unavailable');
      expect(await policy('leader')).toBe('ok');
      expect(await schedule(ask, 'musician')).toBe('ok');
      await scope.db.$client.query('UPDATE planner_plan SET date=$1, times=$2', [
        date,
        JSON.stringify(splitTimes),
      ]);
      const reason = 'Family appointment';
      const withdraw = { type: 'withdraw', ...request, reason };
      expect(await schedule(withdraw)).toBe('conflict');
      expect(await schedule(withdraw, 'musician')).toBe('ok');
      expect(await schedule(withdraw, 'musician')).toBe('conflict');
      expect(await openings()).toBeUndefined();
      expect(await personal()).toMatchObject({ duties: [{ status: 'declined' }] });
      const position = async () => {
        const positions = await detail(draft.id);
        return positions.find((row) => row.id === claim.positionId);
      };
      expect(await position()).toMatchObject({
        status: 'declined',
        signup: true,
        declineReason: reason,
      });
      const notices = await inbox('leader');
      const dates = [remainingDates[0]];
      expect(notices?.map((row) => row.kind).toSorted()).toEqual(['declined', 'signup']);
      expect(notices?.map((row) => row.dates)).toEqual([dates, dates]);
      expect(JSON.stringify(notices)).not.toContain(reason);
      expect(await inbox('editor')).toMatchObject([{ kind: 'declined' }]);
      const [offer] = (await openings('leader')) ?? [];
      expect(offer?.substitute).toBe(false);
      expect(await schedule({ ...claim, version: offer?.version, offerId: offer?.offerId })).toBe(
        'ok',
      );
      expect(await position()).not.toHaveProperty('declineReason');
      expect(await inbox('editor')).toMatchObject([{ kind: 'accepted', dates }]);
      expect(await inbox('leader')).toEqual([]);
    });

    test('keeps declines closed by default and rejects a stale pending response after acceptance', async () => {
      const { schedule, openings, request, inbox } = await confirmed();
      const decline = { type: 'respond', ...request, response: 'declined', reason: 'Busy' };
      expect(await schedule(decline, 'musician')).toBe('conflict');
      expect(await schedule({ type: 'withdraw', ...request }, 'musician')).toBe('ok');
      expect(await openings('leader')).toBeUndefined();
      expect(await inbox('leader')).toMatchObject([{ kind: 'declined' }]);
    });
  });

  test.describe('Planner communications', () => {
    const rule = {
      teamId,
      version: 0,
      service: 60,
      rehearsal: 90,
      gap: 180,
      requestText: 'Join us',
      reminderText: 'Bring music',
      messageText: 'Hello',
    };
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/testing',
      keys: { auth: 'a'.repeat(22), p256dh: `B${'p'.repeat(86)}` },
    };

    async function arrange() {
      const fixture = await setup();
      const { scope, schedule, target } = fixture;
      const lead = { ...scope, userId: 'leader', locale: 'en' };
      const person = { ...lead, userId: 'musician' };
      const { db } = scope;
      const input = { plans: [{ id: draft.id, version: 2 }], teamId, audience: 'request' };
      const inbox = async (userId = 'musician') => await readCommunications({ ...person, userId });
      const save = async (change: unknown, userId = 'leader') =>
        await changeCommunications({ ...scope, userId, change });
      const recent = async (userId = 'musician') => {
        const feed = await inbox(userId);
        return feed?.inbox ?? [];
      };
      const messages: Parameters<Dispatch>[0][] = [];
      const transport: Parameters<typeof deliverNotifications>[0] = {
        db,
        defaultLocale: 'en',
        render: async ({ entry }) =>
          await Promise.resolve({
            email: { subject: entry.kind, text: JSON.stringify(entry) },
            title: 'Planner',
            link: 'https://example.org',
          }),
        dispatch: async (message) => {
          messages.push(message);
          return await Promise.resolve('sent' as const);
        },
        push: async () => await Promise.resolve('gone' as const),
      };
      const send = async (mailing: unknown = input) => {
        const review = await previewMailing({ ...lead, input: mailing });
        if (!review || !mailing || typeof mailing !== 'object') {
          throw new Error('Missing mailing review');
        }
        const payload = {
          ...mailing,
          fingerprint: review.fingerprint,
          nonce: crypto.randomUUID(),
          body: 'Hello',
        };
        return await sendMailing({ ...lead, input: payload });
      };
      expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
      return {
        ...fixture,
        db,
        lead,
        person,
        input,
        recent,
        inbox,
        save,
        send,
        transport,
        messages,
      };
    }

    async function multiDayPlan() {
      const fixture = await arrange();
      const { db, store } = fixture;
      const services = ['11:00', '09:00', '14:00'].map((time, index) => ({
        id: crypto.randomUUID(),
        kind: 'service' as const,
        dayOffset: index === 0 ? -1 : 1,
        time,
        label: '',
      }));
      const times = [...draft.times, ...services];
      const moved = { ...draft, version: 2, times };
      const impact = await previewReschedule({ db, ...north, plan: moved });
      if (typeof impact === 'string') {
        throw new TypeError(impact);
      }
      const review = { token: impact.token, reconfirm: false };
      expect(await store.save({ type: 'plan', plan: moved, review })).toBe('ok');
      return { ...fixture, serviceIds: services.map((time) => time.id) };
    }

    test('counts workload by selected service dates across plan boundaries', async () => {
      const { db, schedule, target, serviceIds } = await multiDayPlan();
      const duties = {
        type: 'duties',
        ...target,
        version: 3,
        serviceId: null,
        serviceIds,
        calls: {},
      };
      expect(await schedule(duties, 'editor')).toBe('ok');
      const overview = async (date: string, compare = false) => {
        const view = { from: date, to: date, compare };
        const result = await readOverview({ db, ...north, coordinatorId: 'editor', view });
        const person = result?.team?.people.find((row) => row.userId === 'musician');
        return {
          person,
          plans: result?.plans.map((row) => row.id),
          roles: result?.team?.roles,
          messageTeams: result?.team?.messageTeams,
        };
      };
      expect(await overview('2099-02-28')).toMatchObject({
        person: { assigned: 1, dates: ['2099-02-28'] },
        plans: [],
        roles: [],
        messageTeams: [],
      });
      expect(await overview(draft.date)).toMatchObject({
        person: { assigned: 0, dates: [] },
        plans: [draft.id],
      });
      const person = { assigned: 1, dates: ['2099-03-02'] };
      expect(await overview('2099-03-02')).toMatchObject({ person, plans: [], roles: [] });
      expect(await overview('2099-03-02', true)).toMatchObject({ person, plans: [draft.id] });
    });

    test('keeps a linked signup closed on decline without queuing a notification', async () => {
      const { db, save, store, schedule, target, person, serviceIds, keys, member, manage } =
        await multiDayPlan();
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      expect(await save({ type: 'rule', rule: { ...rule, declines: 'notify' } })).toBe('ok');
      expect(await schedule({ type: 'request', ...target, version: 3 })).toBe('ok');
      const profile = await readPersonalSchedule(person);
      const requestId = profile?.duties[0]?.requestId;
      const item = { ...baptism(serviceIds[0] ?? ''), positionId: target.positionId };
      const order = { items: [item], targetMinutes: null };
      const { id } = draft;
      expect(await store.save({ type: 'order', id, version: 4, order })).toBe('ok');
      mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-02T03:00:00Z') });
      try {
        const reply = { type: 'respond', id, requestId, response: 'declined' };
        expect(await schedule(reply, 'musician')).toBe('ok');
        const result = await db.$client.query(
          `SELECT status, signup_id, EXISTS (
             SELECT 1 FROM planner_notice WHERE content->>'kind' = 'signup'
           ) AS notified FROM planner_position WHERE id = $1`,
          [target.positionId],
        );
        expect(result.rows).toEqual([{ status: 'declined', signup_id: null, notified: false }]);
      } finally {
        mock.timers.reset();
      }
    });

    for (const kind of ['reconfirm', 'rescheduled']) {
      test(`removes elapsed duties from a queued ${kind} notice and email`, async () => {
        const { db, schedule, target, person, store, recent, transport, messages } =
          await arrange();
        await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
        expect(await schedule({ ...target, type: 'request', version: 2 })).toBe('ok');
        const pending = await readPersonalSchedule(person);
        const requestId = pending?.duties[0]?.requestId;
        const reply = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
        expect(await schedule(reply, 'musician')).toBe('ok');
        const later = {
          id: crypto.randomUUID(),
          kind: 'service' as const,
          time: '09:00',
          dayOffset: 1,
          label: '',
        };
        const next = { ...draft, version: 4, times: [...draft.times, later] };
        mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-01T15:00:00Z') });
        try {
          const move = await reviewMove(store, next);
          const review = { token: move.token, reconfirm: kind === 'reconfirm' };
          expect(await store.save({ type: 'plan', plan: next, review })).toBe('ok');
          expect(await recent()).toMatchObject([
            { kind, duties: [{ start: '2099-03-01 · 11:00 America/New_York' }, { id: later.id }] },
          ]);
          mock.timers.tick(3 * 3_600_000);
          const inbox = await recent();
          expect(inbox).toMatchObject([{ kind, duties: [{ id: later.id }] }]);
          await deliverNotifications(transport);
          const sent = messages.find((message) => message.email?.subject === kind);
          expect(sent?.email?.text).toBe(JSON.stringify(inbox[0]));
          mock.timers.tick(24 * 3_600_000);
          expect(await recent()).toEqual([]);
        } finally {
          mock.timers.reset();
        }
      });
    }

    test('removes elapsed dates from an individual request and its reminder in the inbox', async () => {
      const { schedule, recent, target } = await multiDayPlan();
      expect(await schedule({ type: 'request', ...target, version: 3 })).toBe('ok');
      expect(await schedule({ type: 'remind', ...target, version: 4 })).toBe('ok');
      mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-02T03:00:00Z') });
      try {
        const dates = ['2099-03-02'];
        expect(await recent()).toMatchObject([
          { kind: 'reminder', dates },
          { kind: 'request', dates },
        ]);
      } finally {
        mock.timers.reset();
      }
    });

    test('emails only remaining dates for a queued individual request', async () => {
      const { db, send, input, recent, transport, messages } = await multiDayPlan();
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      // Queue an hour before the last service of the day and deliver after it ends.
      mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-03-01T15:00:00Z') });
      try {
        expect(await send({ ...input, plans: [{ id: draft.id, version: 3 }] })).toBe('ok');
        const [request] = await recent();
        expect(request).toMatchObject({ kind: 'request', dates: [draft.date, '2099-03-02'] });
        mock.timers.tick(3 * 3_600_000);
        expect(await deliverNotifications(transport)).toEqual({ sent: 1 });
        const text = JSON.stringify({ ...request, dates: ['2099-03-02'] });
        expect(messages).toMatchObject([{ email: { subject: 'request', text } }]);
      } finally {
        mock.timers.reset();
      }
    });

    test('shows the assigned service date in an individual request on a multi-day plan', async () => {
      const { schedule, recent, target, person, serviceIds } = await multiDayPlan();
      const duties = { type: 'duties', ...target, version: 3, serviceId: serviceIds[0], calls: {} };
      expect(await schedule(duties, 'editor')).toBe('ok');
      expect(await schedule({ type: 'request', ...target, version: 4 })).toBe('ok');
      const dates = ['2099-02-28'];
      expect(await recent()).toMatchObject([{ kind: 'request', dates }]);
      expect(await schedule({ type: 'remind', ...target, version: 5 })).toBe('ok');
      expect(await recent()).toContainEqual(expect.objectContaining({ kind: 'reminder', dates }));
      const personal = await readPersonalSchedule(person);
      const requestId = personal?.duties[0]?.requestId;
      const reply = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
      expect(await schedule(reply, 'musician')).toBe('ok');
      expect(await recent('leader')).toMatchObject([{ kind: 'accepted', dates }]);
    });

    test('lists each assigned service date once on publication and cancellation', async () => {
      const { db, schedule, recent, target, serviceIds } = await multiDayPlan();
      const duties = {
        type: 'duties',
        ...target,
        version: 3,
        serviceId: null,
        serviceIds,
        calls: {},
      };
      expect(await schedule(duties, 'editor')).toBe('ok');
      expect(await schedule({ type: 'request', ...target, version: 4 })).toBe('ok');
      const dates = ['2099-02-28', '2099-03-02'];
      expect(await recent()).toMatchObject([{ kind: 'request', dates }]);
      const scope = { ...north, db, publisher: { id: 'editor', name: 'Sam' } };
      const save = async (change: PlannerChange) => await changePlanner({ ...scope, change });
      const { id } = draft;
      expect(
        await save({ type: 'publish', id, version: 5, serviceTypeVersion: 1, notify: true }),
      ).toBe('ok');
      expect(await recent()).toContainEqual(
        expect.objectContaining({ kind: 'publication', dates }),
      );
      expect(await save({ type: 'cancel', id, version: 6, cancelled: true, notify: true })).toBe(
        'ok',
      );
      expect(await recent()).toMatchObject([{ kind: 'cancellation', dates }]);
    });

    async function scheduledServices(status: 'pending' | 'accepted') {
      const { db, board, target, schedule, send, input, person, recent, transport, messages } =
        await arrange();
      const { id } = draft;
      const services = draft.times
        .filter((slot) => slot.kind === 'service')
        .map((slot, index) => ({ ...slot, dayOffset: index * 4 }));
      await db.$client.query('UPDATE planner_plan SET times=$1', [JSON.stringify(services)]);
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      const positionId = board.find((row) => row.seat === 2)?.id;
      const duties = { type: 'duties', ...target, calls: {} };
      const first = { ...duties, version: 2, serviceId: services[0]?.id };
      const last = { ...duties, positionId, version: 3, serviceId: services[1]?.id };
      expect(await schedule(first, 'editor')).toBe('ok');
      expect(await schedule(last, 'editor')).toBe('ok');
      const assign = { type: 'assign', id, version: 4, positionId, userId: 'musician' };
      expect(await schedule(assign)).toBe('ok');
      expect(await send({ ...input, plans: [{ id, version: 5 }] })).toBe('ok');
      const personal = await readPersonalSchedule(person);
      expect(personal?.duties).toHaveLength(2);
      if (status === 'accepted') {
        const reply = { type: 'respond', id, response: 'accepted' };
        const accept = async (requestId?: string) =>
          await schedule({ ...reply, requestId }, 'musician');
        expect(await accept(personal?.duties[0]?.requestId)).toBe('ok');
        expect(await accept(personal?.duties[1]?.requestId)).toBe('ok');
      }
      await deliverNotifications(transport);

      const scope = { ...north, db, publisher: { id: 'editor', name: 'Sam' } };
      const save = async (change: PlannerChange) => await changePlanner({ ...scope, change });
      const version = status === 'accepted' ? 8 : 6;
      const publishPlan = async () =>
        await save({ type: 'publish', id, version, serviceTypeVersion: 1, notify: true });
      const cancel = async (cancelVersion = version + 1) =>
        await save({ type: 'cancel', id, version: cancelVersion, cancelled: true, notify: true });
      const expectDelivery = async (kind: 'publication' | 'cancellation', date: string) => {
        const notices = await recent();
        const duty = { planId: id, dates: [date] };
        const pending = status === 'pending' && kind === 'publication';
        expect(notices).toMatchObject([
          { kind, ...duty },
          ...(pending ? [{ kind: 'request', ...duty }] : []),
        ]);
        expect(await deliverNotifications(transport)).toEqual({ sent: 1 });
        expect(messages.at(-1)).toMatchObject({
          to: 'max@example.com',
          email: { subject: kind, text: JSON.stringify(notices[0]) },
        });
      };
      return { db, save, publishPlan, cancel, expectDelivery, recent, transport, schedule, target };
    }

    for (const status of ['accepted', 'pending'] as const) {
      test(`delivers publication and cancellation for the remaining ${status} duty`, async () => {
        const { db, publishPlan, cancel, expectDelivery, recent } = await scheduledServices(status);
        const now = Date.now();
        const pastDate = new Date(now - 2 * 86_400_000).toISOString().slice(0, 10);
        const futureDate = new Date(now + 2 * 86_400_000).toISOString().slice(0, 10);
        await db.$client.query('UPDATE planner_plan SET date=$1', [pastDate]);
        expect(await publishPlan()).toBe('ok');
        await expectDelivery('publication', futureDate);
        expect(await cancel()).toBe('ok');
        await expectDelivery('cancellation', futureDate);
        await db.$client.query("UPDATE planner_plan SET date='2021-03-07'");
        expect(await recent()).toEqual([]);
      });
    }

    test('drops a queued cancellation after reinstatement and a silent cancellation', async () => {
      const { save, publishPlan, cancel, recent, transport } = await scheduledServices('accepted');
      expect(await publishPlan()).toBe('ok');
      expect(await cancel()).toBe('ok');
      expect(await recent()).toMatchObject([{ kind: 'cancellation' }]);
      const change = { type: 'cancel' as const, id: draft.id, notify: false };
      expect(await save({ ...change, version: 10, cancelled: false })).toBe('ok');
      expect(await recent()).toEqual([]);
      expect(await save({ ...change, version: 11, cancelled: true })).toBe('ok');
      expect(await recent()).toEqual([]);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 2 });
    });

    test('delivers a queued cancellation after edits to an unpublished plan', async () => {
      const { save, cancel, schedule, target, expectDelivery } =
        await scheduledServices('accepted');
      expect(await cancel(8)).toBe('ok');
      const order = { items: [], targetMinutes: 45 };
      expect(await save({ type: 'order', id: draft.id, version: 9, order })).toBe('ok');
      expect(await schedule({ ...target, type: 'assign', version: 10, userId: null })).toBe('ok');
      await expectDelivery('cancellation', '2099-03-05');
    });

    test('drops a queued publication when all pending duties have ended', async () => {
      const { db, publishPlan, recent, transport } = await scheduledServices('pending');
      expect(await publishPlan()).toBe('ok');
      await db.$client.query("UPDATE planner_plan SET date='2021-03-07'");
      expect(await recent()).toEqual([]);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 1 });
    });

    test('omits withdrawn and expired duties from queued plan notices', async () => {
      const { db, publishPlan, cancel, expectDelivery, recent, transport, schedule, target } =
        await scheduledServices('accepted');
      expect(await publishPlan()).toBe('ok');
      const dates = [draft.date, '2099-03-05'];
      expect(await recent()).toMatchObject([{ kind: 'publication', dates }]);
      expect(await schedule({ ...target, type: 'assign', version: 9, userId: null })).toBe('ok');
      await expectDelivery('publication', '2099-03-05');
      expect(await cancel(10)).toBe('ok');
      await db.$client.query("UPDATE planner_plan SET date='2021-03-07'");
      expect(await recent()).toEqual([]);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 1 });
    });

    async function grouped() {
      const fixture = await arrange();
      const { store, input, detail, schedule } = fixture;
      const next = { ...draft, id: crypto.randomUUID(), date: '2099-03-08' };
      expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
      const [slot] = await detail(next.id);
      const assign = { type: 'assign', id: next.id, version: 1, positionId: slot?.id };
      expect(await schedule({ ...assign, userId: 'musician' })).toBe('ok');
      input.plans.push({ id: next.id, version: 2 });
      return { ...fixture, next, slot };
    }

    async function groupedRequest() {
      const fixture = await grouped();
      const { db, send, person, schedule } = fixture;
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      expect(await send()).toBe('ok');
      const personal = await readPersonalSchedule(person);
      expect(personal?.duties).toHaveLength(2);
      const requestId = personal?.duties.find((row) => row.id === draft.id)?.requestId;
      const reply = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
      return { ...fixture, acceptFirst: async () => await schedule(reply, 'musician') };
    }

    test('delivers the outstanding invitation after one reply to a grouped request', async () => {
      const { acceptFirst, schedule, detail, recent, transport, messages, keys, next, slot } =
        await groupedRequest();
      expect(await acceptFirst()).toBe('ok');
      expect(
        await schedule({ type: 'availability', date: draft.date, unavailable: true }, 'musician'),
      ).toBe('ok');
      expect(await recent()).toMatchObject([
        { kind: 'request', planId: next.id, dates: [next.date] },
      ]);
      await deliverNotifications(transport);
      const invitations = messages.filter((item) => item.to === 'max@example.com');
      expect(invitations).toHaveLength(1);
      expect(invitations[0]?.email?.text).toContain(next.date);
      expect(invitations[0]?.email?.text).not.toContain(draft.date);
      const answered = await detail(draft.id);
      const pending = await detail(next.id);
      expect(answered.find((row) => row.id === keys.id)?.delivery).toBe('superseded');
      expect(pending.find((row) => row.id === slot?.id)?.delivery).toBe('sent');
    });

    test('keeps a grouped follow-up for dates still awaiting a reply', async () => {
      const { input, send, acceptFirst, recent, next, transport, messages } =
        await groupedRequest();
      const plans = input.plans.map(({ id }) => ({ id, version: 3 }));
      expect(await send({ ...input, plans, audience: 'pending' })).toBe('ok');
      expect(await acceptFirst()).toBe('ok');
      const inbox = await recent();
      const followUp = inbox.find((entry) => entry.kind === 'message');
      expect(followUp).toMatchObject({ body: 'Hello', planId: next.id, dates: [next.date] });
      await deliverNotifications(transport);
      expect(messages.filter((entry) => entry.email?.subject === 'message')).toMatchObject([
        { to: 'max@example.com', email: { text: JSON.stringify(followUp) } },
      ]);
    });

    test('blocks a grouped invitation when warnings change for the outstanding request', async () => {
      const { acceptFirst, schedule, transport, messages, next } = await groupedRequest();
      expect(await acceptFirst()).toBe('ok');
      expect(
        await schedule({ type: 'availability', date: next.date, unavailable: true }, 'musician'),
      ).toBe('ok');
      await deliverNotifications(transport);
      expect(messages.some((item) => item.to === 'max@example.com')).toBe(false);
    });

    test('stops retrying a grouped email after a reply changes its dates', async () => {
      const { acceptFirst, transport, messages, recent, next } = await groupedRequest();
      const first = await deliverNotifications({
        ...transport,
        dispatch: async () => await Promise.resolve('failed' as const),
      });
      expect(first).toEqual({ retry: 1 });
      expect(await acceptFirst()).toBe('ok');
      await deliverNotifications({ ...transport, now: Date.now() + 120_000 });
      expect(messages.some((item) => item.to === 'max@example.com')).toBe(false);
      expect(await recent()).toMatchObject([{ kind: 'request', dates: [next.date] }]);
    });

    test('replaces a queued invitation for a moved call and dispatches the latest request once', async () => {
      const { db, lead, recent, send, input, detail, keys, messages, transport } = await arrange();
      expect(await send()).toBe('ok');
      const broadcast = { ...input, plans: [{ id: draft.id, version: 3 }], audience: 'all' };
      expect(await send(broadcast)).toBe('ok');
      const planEdit = {
        ...draft,
        version: 3,
        times: draft.times.map((time) =>
          time.kind === 'arrival' ? { ...time, dayOffset: -1, time: '18:25', minutes: 30 } : time,
        ),
      };
      const scope = { ...lead, rights: admin, plan: planEdit };
      expect(await previewReschedule(scope)).toBe('unavailable');
      await db.$client.query(`UPDATE church_role SET permission =
        (permission::jsonb || '{"planner.drafts":["read","write"]}')::text WHERE id = 'delegate';
        UPDATE "user" SET email_verified=true WHERE id='musician'`);
      const result = await previewReschedule(scope);
      if (typeof result === 'string') {
        throw new TypeError(result);
      }
      const change = {
        type: 'plan',
        plan: planEdit,
        review: { token: result.token, reconfirm: false },
      };
      expect(await changePlanner({ ...scope, change })).toBe('ok');
      expect(await recent()).toMatchObject([{ kind: 'reconfirm', team: 'Keys' }]);
      expect(await recent('leader')).toEqual([]);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 2, sent: 1 });
      expect(await deliverNotifications(transport)).toEqual({});
      expect(messages).toMatchObject([{ to: 'max@example.com', email: { subject: 'reconfirm' } }]);
      expect(messages[0]?.email?.text).toContain('2099-02-28 · 18:25 America/New_York');
      expect(messages[0]?.email?.text).not.toMatch(/Palm Sunday|Private notes|Choir|membership/u);
      const positions = await detail(draft.id);
      expect(positions.find((row) => row.id === keys.id)).toMatchObject({
        delivery: 'sent',
        status: 'pending',
      });
    });

    test('preserves signup policy across reminder edits and rechecks recipients before dispatch', async () => {
      const {
        db,
        save,
        send,
        schedule,
        person,
        detail,
        keys,
        member,
        manage,
        recent,
        inbox,
        transport,
        messages,
      } = await arrange();
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      const policy = { type: 'rule', rule: { ...rule, declines: 'notify' } };
      expect(await save(policy, 'editor')).toBe('ok');
      await db.$client
        .query(`UPDATE church_role SET permission = '{"planner.plans":["read"],"planner.drafts":["read"],"planner.scheduling":["read"],"planner.teamRequests":["write"]}' WHERE id = 'delegate';
        UPDATE "user" SET email_verified = true`);
      expect(await save({ ...policy, rule: { ...rule, version: 1, declines: 'manual' } })).toBe(
        'unavailable',
      );
      expect(await save({ type: 'rule', rule: { ...rule, version: 1, gap: 30 } })).toBe('ok');
      const current = await inbox('editor');
      const settings = current?.teams.find((row) => row.id === teamId);
      expect(settings?.rule).toMatchObject({ version: 2, declines: 'notify', gap: 30 });
      expect(await send()).toBe('ok');
      const pending = await readPersonalSchedule(person);
      const duty = pending?.duties[0];
      expect(
        await schedule(
          {
            type: 'respond',
            id: draft.id,
            requestId: duty?.requestId,
            response: 'declined',
            reason: 'Private reason',
          },
          'musician',
        ),
      ).toBe('ok');
      const slot = async (viewer: string) => {
        const positions = await detail(draft.id, viewer);
        return positions.find((row) => row.id === keys.id);
      };
      expect(await slot('leader')).toMatchObject({ signup: true, declineReason: 'Private reason' });
      expect(await recent('leader')).toContainEqual(expect.objectContaining({ kind: 'signup' }));
      expect(await schedule({ type: 'availability', date: draft.date, unavailable: true })).toBe(
        'ok',
      );
      expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
      await deliverNotifications(transport);
      expect(messages.some((message) => message.email?.subject === 'declined')).toBe(true);
      expect(JSON.stringify(messages)).not.toMatch(/signup|Private reason/u);
      await db.$client.query(
        `UPDATE church_role SET permission = '{"planner.plans":["read"],"planner.drafts":["read"],"planner.scheduling":["read"]}' WHERE id = 'delegate'`,
      );
      expect(await slot('leader')).not.toHaveProperty('declineReason');
    });

    test('consolidates reviewed dates, binds warnings and retries one verified email per person', async () => {
      const {
        next,
        slot,
        db,
        input,
        detail,
        schedule,
        lead,
        person,
        save,
        recent,
        transport,
        messages,
      } = await grouped();
      expect(await save({ type: 'rule', rule })).toBe('ok');
      const preview = await previewMailing({ ...lead, input });
      expect(preview).toMatchObject({
        template: 'Join us',
        recipients: [{ name: 'Max', dates: [draft.date, next.date] }],
      });
      expect(await previewMailing({ ...person, input })).toBeNull();
      expect(await previewMailing({ ...lead, churchId: 'south', input })).toBeNull();
      const payload = {
        ...input,
        body: 'See you',
        nonce: crypto.randomUUID(),
        fingerprint: preview?.fingerprint,
      };
      expect(
        await schedule({ type: 'availability', date: draft.date, unavailable: true }, 'musician'),
      ).toBe('ok');
      expect(await sendMailing({ ...lead, input: payload })).toBe('conflict');
      const updated = await previewMailing({ ...lead, input });
      expect(updated?.recipients).toMatchObject([{ unavailable: true }]);
      const reviewed = { ...payload, fingerprint: updated?.fingerprint };
      expect(await sendMailing({ ...lead, input: reviewed })).toBe('ok');
      expect(await sendMailing({ ...lead, input: reviewed })).toBe('conflict');
      expect(await recent()).toMatchObject([{ kind: 'request', dates: [draft.date, next.date] }]);
      const personal = await readPersonalSchedule(person);
      expect(personal?.duties).toHaveLength(2);
      await db.$client.query(`UPDATE "user" SET email_verified=true WHERE id='musician'`);
      const first = await deliverNotifications({
        ...transport,
        dispatch: async (message) => {
          messages.push(message);
          return await Promise.resolve('failed' as const);
        },
      });
      expect(first).toEqual({ retry: 1 });
      expect(await deliverNotifications(transport)).toEqual({});
      expect(await deliverNotifications({ ...transport, now: Date.now() + 120_000 })).toEqual({
        sent: 1,
      });
      expect(messages).toHaveLength(2);
      expect(messages[1]).toEqual(messages[0]);
      expect(JSON.stringify(messages)).not.toContain(draft.notes);
      const board = await detail(next.id);
      expect(board.find((entry) => entry.id === slot?.id)?.delivery).toBe('sent');
    });

    test('limits chat to active members and broadcasts to authorized leaders with current memberships', async () => {
      const { db, inbox, recent, save, manage, member, transport, scope } = await arrange();
      const post = { type: 'chat', teamId, body: 'Bring charts', nonce: crypto.randomUUID() };
      expect(await save(post, 'editor')).toBe('unavailable');
      expect(await save(post, 'musician')).toBe('ok');
      expect(await save(post, 'musician')).toBe('ok');
      expect(await recent('leader')).toMatchObject([
        { kind: 'chat', name: 'Max', body: 'Bring charts' },
      ]);
      expect(await recent('editor')).toHaveLength(0);
      expect(await save({ ...post, type: 'broadcast' }, 'musician')).toBe('unavailable');
      expect(await save({ ...post, type: 'broadcast' })).toBe('ok');
      expect(await save({ type: 'rule', rule }, 'musician')).toBe('unavailable');
      expect(await save({ type: 'rule', rule: { ...rule, teamId: '' } })).toBe('unavailable');
      expect(await save({ type: 'rule', rule })).toBe('ok');
      expect(await save({ type: 'rule', rule })).toBe('conflict');
      const feed = await inbox();
      expect(feed?.teams[0]?.rule).toBeUndefined();
      expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
      expect(
        await readCommunications({ ...scope, userId: 'musician', locale: 'en', teamId }),
      ).toBeNull();
      expect(await recent()).toEqual([]);
      expect(await save({ ...post, nonce: crypto.randomUUID() }, 'musician')).toBe('unavailable');
      await db.$client.query(`UPDATE "user" SET email_verified=true`);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 1 });
    });

    async function declineWithRefill(declines: 'refill' | 'notify' = 'refill') {
      const fixture = await arrange();
      const { db, save, send, schedule, person, member, manage, keys } = fixture;
      expect(await manage({ ...member('leader', 5), positionIds: [keys.teamPositionId] })).toBe(
        'ok',
      );
      expect(await save({ type: 'rule', rule: { ...rule, declines } })).toBe('ok');
      await db.$client.query('UPDATE "user" SET email_verified = true');
      expect(await send()).toBe('ok');
      const pending = await readPersonalSchedule(person);
      const decline = {
        type: 'respond',
        id: draft.id,
        requestId: pending?.duties[0]?.requestId,
        response: 'declined',
        reason: 'Private appointment',
      };
      expect(await schedule(decline, 'musician')).toBe('ok');
      const subjects = (to: string) =>
        fixture.messages
          .flatMap((row) => (row.to === to && row.email ? [row.email.subject] : []))
          .toSorted();
      return { ...fixture, decline, subjects };
    }

    for (const declines of ['refill', 'notify'] as const) {
      const kind = declines === 'refill' ? 'request' : 'signup';

      test(`keeps the decline-triggered ${kind} when another coordinator edits reminder text`, async () => {
        const { save, recent, transport, subjects, messages } = await declineWithRefill(declines);
        const initial = await recent('leader');
        const notice = initial.find((entry) => entry.kind === kind);
        expect(notice).toBeDefined();
        const edited = { ...rule, declines, version: 1, reminderText: 'Bring scores' };
        expect(await save({ type: 'rule', rule: edited })).toBe('ok');
        expect(await recent('leader')).toContainEqual(notice);
        const updated = { ...edited, version: 2, reminderText: 'Bring charts' };
        expect(await save({ type: 'rule', rule: updated }, 'editor')).toBe('ok');
        expect(await recent('leader')).toContainEqual(notice);
        await deliverNotifications(transport);
        expect(subjects('kim@example.com')).toEqual(['declined', kind]);
        const sent = messages.find((message) => message.email?.subject === kind);
        expect(sent?.email?.text).toBe(JSON.stringify(notice));
      });

      test(`supersedes the decline-triggered ${kind} when the policy changes`, async () => {
        const { save, recent, transport, subjects } = await declineWithRefill(declines);
        const next = declines === 'refill' ? 'notify' : 'manual';
        expect(await save({ type: 'rule', rule: { ...rule, version: 1, declines: next } })).toBe(
          'ok',
        );
        expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
        expect(await save({ type: 'rule', rule: { ...rule, version: 2, declines } })).toBe('ok');
        expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
        await deliverNotifications(transport);
        expect(subjects('kim@example.com')).toEqual(['declined']);
      });
    }

    test('replaces a revoked policy author without reviving the pending invitation', async () => {
      const { db, save, recent, transport, subjects } = await declineWithRefill();
      await db.$client.query(`UPDATE church_role SET permission =
        (permission::jsonb - 'planner.teamAssignments')::text WHERE id = 'delegate'`);
      expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
      const edited = { ...rule, version: 1, declines: 'refill' };
      expect(await save({ type: 'rule', rule: edited }, 'editor')).toBe('ok');
      const policy = await db.$client.query(
        "SELECT decline_policy->>'userId' AS author FROM planner_communication_rule",
      );
      expect(policy.rows).toEqual([{ author: 'editor' }]);
      expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
      await deliverNotifications(transport);
      expect(subjects('kim@example.com')).toEqual(['declined']);
    });

    test('requires the original rule version for a legacy signup notice', async () => {
      const { db, save, recent, transport, subjects } = await declineWithRefill('notify');
      await db.$client.query(`UPDATE planner_notice SET scope = scope - 'actor' - 'declineVersion'
        WHERE content->>'kind' = 'signup'`);
      expect(await recent('leader')).toContainEqual(expect.objectContaining({ kind: 'signup' }));
      const edited = { ...rule, version: 1, reminderText: 'Bring scores' };
      expect(await save({ type: 'rule', rule: edited })).toBe('ok');
      expect(await recent('leader')).toMatchObject([{ kind: 'declined' }]);
      await deliverNotifications(transport);
      expect(subjects('kim@example.com')).toEqual(['declined']);
    });

    test('delivers the decline and the automatic invitation without sharing the reason', async () => {
      const { transport, messages, decline, subjects } = await declineWithRefill();
      await deliverNotifications(transport);
      expect(messages).toHaveLength(3);
      expect(subjects('kim@example.com')).toEqual(['declined', 'request']);
      expect(subjects('sam@example.com')).toEqual(['declined']);
      expect(JSON.stringify(messages)).not.toContain(decline.reason);
    });

    test('delivers the original decline when the replacement accepts before dispatch', async () => {
      const { schedule, lead, recent, transport, messages, subjects } = await declineWithRefill();
      const replacement = await readPersonalSchedule(lead);
      const requestId = replacement?.duties[0]?.requestId;
      const accept = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
      expect(await schedule(accept)).toBe('ok');
      const replies = await recent('editor');
      expect(replies.map((row) => row.kind).toSorted()).toEqual(['accepted', 'declined']);
      await deliverNotifications(transport);
      expect(messages).toHaveLength(3);
      expect(subjects('kim@example.com')).toEqual(['declined']);
      expect(subjects('sam@example.com')).toEqual(['accepted', 'declined']);
    });

    test('keeps only the broadcast when a pending volunteer accepts', async () => {
      const { db, send, input, recent, person, schedule, transport, messages } = await arrange();
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      expect(await send()).toBe('ok');
      const personal = await readPersonalSchedule(person);
      const requestId = personal?.duties[0]?.requestId;
      const { id } = draft;
      const mailing = { ...input, plans: [{ id, version: 3 }] };
      expect(await send({ ...mailing, audience: 'all' })).toBe('ok');
      const inbox = await recent();
      const broadcast = inbox.find((entry) => entry.kind === 'message');
      expect(broadcast).toMatchObject({ body: 'Hello' });
      expect(await send({ ...mailing, audience: 'pending' })).toBe('ok');
      const beforeReply = await recent();
      expect(beforeReply.filter((entry) => entry.kind === 'message')).toHaveLength(2);

      const reply = { type: 'respond', id, requestId, response: 'accepted' };
      expect(await schedule(reply, 'musician')).toBe('ok');
      expect.soft(await recent()).toEqual([broadcast]);
      await deliverNotifications(transport);
      expect(messages.filter((entry) => entry.to === 'max@example.com')).toMatchObject([
        { email: { subject: 'message', text: JSON.stringify(broadcast) } },
      ]);
    });

    test('notifies current leaders on declines and targets only the reviewed reply status', async () => {
      const { lead, input, send, recent, schedule, person } = await arrange();
      expect(await send()).toBe('ok');
      const personal = await readPersonalSchedule(person);
      const requestId = personal?.duties[0]?.requestId;
      expect(
        await schedule(
          { type: 'respond', id: draft.id, requestId, response: 'declined' },
          'musician',
        ),
      ).toBe('ok');
      expect(await recent('leader')).toMatchObject([{ kind: 'declined', name: 'Max' }]);
      const mailing = { ...input, plans: [{ id: draft.id, version: 4 }], audience: 'declined' };
      const accepted = await previewMailing({
        ...lead,
        input: { ...mailing, audience: 'accepted' },
      });
      expect(accepted?.recipients).toEqual([]);
      expect(await send(mailing)).toBe('ok');
      expect(await recent()).toMatchObject([{ kind: 'message', body: 'Hello' }]);
    });

    async function acceptedRequest() {
      const fixture = await arrange();
      const { schedule, send, person, save } = fixture;
      expect(await save({ type: 'rule', rule })).toBe('ok');
      expect(await send()).toBe('ok');
      const personal = await readPersonalSchedule(person);
      const requestId = personal?.duties[0]?.requestId;
      const reply = { type: 'respond', id: draft.id, requestId, response: 'accepted' };
      expect(await schedule(reply, 'musician')).toBe('ok');
      return fixture;
    }

    test('retires queued reminders and gap alerts after unlinking a service type', async () => {
      const { db, manage, recent, transport, messages } = await acceptedRequest();
      await deliverNotifications(transport);
      await db.$client.query('UPDATE "user" SET email_verified = true');
      await scheduleNotifications({ db, now: Date.parse('2099-02-26T00:00:00Z') });
      await scheduleNotifications({ db, now: Date.parse('2099-03-01T13:15:00Z') });
      const reminders = await recent();
      const alerts = await recent('editor');
      expect(reminders.map((entry) => entry.kind).toSorted()).toEqual(['rehearsal', 'service']);
      expect(alerts.filter((entry) => entry.kind === 'unfilled')).toHaveLength(4);
      expect(await manage({ ...team, version: 5, serviceTypeIds: [second.id] })).toBe('ok');
      expect(await recent()).toEqual([]);
      expect(await recent('editor')).toMatchObject([{ kind: 'accepted' }]);
      expect(await deliverNotifications(transport)).toEqual({ superseded: 10 });
      expect(messages).toEqual([]);
    });

    async function deactivateAfterAcceptance() {
      const fixture = await acceptedRequest();
      const { manage, member } = fixture;
      expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
      return fixture;
    }

    test('counts accepted positions in gap alerts after team deactivation', async () => {
      const { db, recent, detail, keys, person } = await deactivateAfterAcceptance();
      const positions = await detail(draft.id);
      const current = positions.find((position) => position.id === keys.id);
      expect(current?.status).toBe('accepted');
      expect(await readCommunications({ ...person, teamId })).toBeNull();
      await scheduleNotifications({ db, now: Date.parse('2099-03-01T13:15:00Z') });
      const notices = await recent('leader');
      const gaps = notices.filter((item) => item.kind === 'unfilled');
      // Two vacancies remain, each covering two service starts.
      expect(gaps).toHaveLength(4);
      const reminders = await recent();
      expect(reminders.filter((item) => item.kind === 'service')).toHaveLength(1);
    });

    test('notifies a confirmed volunteer of cancellation after team deactivation', async () => {
      const { db, recent } = await deactivateAfterAcceptance();
      const scope = { ...north, db, publisher: { id: 'editor', name: 'Sam' } };
      const save = async (change: PlannerChange) => await changePlanner({ ...scope, change });
      const { id } = draft;
      expect(
        await save({ type: 'publish', id, version: 4, serviceTypeVersion: 1, notify: true }),
      ).toBe('ok');
      expect(await recent()).toMatchObject([{ kind: 'publication' }]);
      expect(await save({ type: 'cancel', id, version: 5, cancelled: true, notify: true })).toBe(
        'ok',
      );
      expect(await recent()).toMatchObject([{ kind: 'cancellation' }]);
      await db.$client.query("DELETE FROM church_member WHERE id = 'm'");
      expect(await recent()).toEqual([]);
    });

    test('schedules local calls once, catches gaps and retires superseded alerts', async () => {
      const { db, save, send, recent, person, schedule } = await arrange();
      expect(await send()).toBe('ok');
      const now = Date.parse('2099-02-26T00:00:00Z');
      await scheduleNotifications({ db, now });
      const initial = await recent();
      expect(initial.map((item) => item.kind)).toEqual(['request']);
      expect(await save({ type: 'rule', rule })).toBe('ok');
      await scheduleNotifications({ db, now });
      await scheduleNotifications({ db, now });
      const reminders = await recent();
      expect(reminders.filter((item) => item.kind === 'rehearsal')).toMatchObject([
        { body: 'Bring music', dates: ['2099-02-25 · 19:30 America/New_York'] },
      ]);
      await scheduleNotifications({ db, now: Date.parse('2099-03-01T13:15:00Z') });
      const notices = await recent('leader');
      expect(notices.filter((item) => item.kind === 'unfilled')).toHaveLength(4);
      expect(notices.filter((item) => item.kind === 'unconfirmed')).toHaveLength(2);
      const services = await recent();
      expect(services.filter((item) => item.kind === 'service')).toHaveLength(1);
      const personal = await readPersonalSchedule(person);
      const requestId = personal?.duties[0]?.requestId;
      expect(
        await schedule(
          { type: 'respond', id: draft.id, requestId, response: 'accepted' },
          'musician',
        ),
      ).toBe('ok');
      const updated = await recent('leader');
      const after = updated.map((item) => item.kind);
      expect(after).toContain('accepted');
      expect(after).not.toContain('unconfirmed');
    });

    test('keeps a broadcast visible after a full inbox of staffing alerts expires', async () => {
      const { db, store, save, recent } = await arrange();
      const post = { type: 'broadcast', teamId, body: 'Bring charts', nonce: crypto.randomUUID() };
      expect(await save(post, 'editor')).toBe('ok');
      expect(await save({ type: 'rule', rule })).toBe('ok');
      // Three vacant positions at each start produce more than one page in a single batch.
      const times = Array.from({ length: 21 }, (_, index) => ({
        id: crypto.randomUUID(),
        kind: 'service' as const,
        dayOffset: 0,
        time: `09:${String(index * 2).padStart(2, '0')}`,
        label: '',
      }));
      const next = { ...draft, id: crypto.randomUUID(), date: '2099-03-02', times };
      expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
      await scheduleNotifications({ db, now: Date.parse('2099-03-02T13:15:00Z') });
      const full = await recent('leader');
      expect(full).toHaveLength(60);
      expect(full.every((entry) => entry.kind === 'unfilled')).toBe(true);
      expect(await store.save({ type: 'cancel', id: next.id, version: 1, cancelled: true })).toBe(
        'ok',
      );
      expect(await recent('leader')).toMatchObject([{ kind: 'message', body: post.body }]);
    });

    test('delivers unsent reminders once after reinstatement under the same rule', async () => {
      const { db, store, save, send, transport, messages } = await arrange();
      const settings = { ...rule, service: 4 * 24 * 60, gap: 0 };
      expect(await save({ type: 'rule', rule: settings })).toBe('ok');
      expect(await send()).toBe('ok');
      await deliverNotifications(transport);
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      const now = Date.parse('2099-02-26T00:00:00Z');
      await scheduleNotifications({ db, now });
      const change = { type: 'cancel' as const, id: draft.id };
      expect(await store.save({ ...change, version: 3, cancelled: true })).toBe('ok');
      expect(await deliverNotifications(transport)).toEqual({ superseded: 3 });
      expect(await store.save({ ...change, version: 4, cancelled: false })).toBe('ok');
      await scheduleNotifications({ db, now });
      expect(await deliverNotifications(transport)).toEqual({ sent: 3 });
      const subjects = messages.map((entry) => entry.email?.subject ?? '').toSorted();
      expect(subjects).toEqual(['rehearsal', 'service', 'service']);
      await scheduleNotifications({ db, now });
      expect(await deliverNotifications(transport)).toEqual({});
    });

    test('keeps a due reminder when only the team message template changes', async () => {
      const { db, save, send, recent, transport, messages } = await arrange();
      expect(await save({ type: 'rule', rule })).toBe('ok');
      expect(await send()).toBe('ok');
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      const now = Date.parse('2099-02-26T00:00:00Z');
      await scheduleNotifications({ db, now });
      const initial = await recent();
      const reminder = initial.find((entry) => entry.kind === 'rehearsal');
      expect(reminder?.body).toBe(rule.reminderText);
      const edited = { ...rule, version: 1, messageText: 'Edited' };
      expect(await save({ type: 'rule', rule: edited })).toBe('ok');
      await scheduleNotifications({ db, now });
      await deliverNotifications(transport);
      expect(messages.filter((entry) => entry.email?.subject === 'rehearsal')).toHaveLength(1);

      const updated = { ...edited, version: 2, reminderText: 'Bring scores' };
      expect(await save({ type: 'rule', rule: updated })).toBe('ok');
      await scheduleNotifications({ db, now });
      expect(await deliverNotifications(transport)).toEqual({});
      const refreshed = await recent();
      expect(refreshed.filter((entry) => entry.kind === 'rehearsal')).toMatchObject([
        { id: reminder?.id, body: updated.reminderText },
      ]);
    });

    test('delivers only the remaining channel when a narrower reminder becomes due', async () => {
      const { db, save, send, recent, transport, messages } = await arrange();
      const early = { ...rule, rehearsal: 2 * 24 * 60 };
      expect(await save({ type: 'rule', rule: early })).toBe('ok');
      expect(await send()).toBe('ok');
      await deliverNotifications(transport);
      await db.$client.query(`UPDATE "user" SET email_verified = true WHERE id = 'musician'`);
      expect(await save({ type: 'subscribe', device: subscription }, 'musician')).toBe('ok');
      const worker = { ...transport, push: async () => await Promise.resolve('sent' as const) };
      const now = Date.parse('2099-02-25T00:00:00Z');
      await scheduleNotifications({ db, now });
      await db.$client.query(`UPDATE planner_outbox SET available_at = now() - interval '1 minute'
        WHERE channel <> 'email'`);
      expect(await deliverNotifications({ ...worker, limit: 1 })).toEqual({ sent: 1 });
      expect(messages).toHaveLength(0);
      const edited = { ...rule, version: 1, rehearsal: 10, reminderText: 'Bring scores' };
      expect(await save({ type: 'rule', rule: edited })).toBe('ok');
      await scheduleNotifications({ db, now });
      const pending = await recent();
      expect(pending.some((entry) => entry.kind === 'rehearsal')).toBe(false);
      expect(await deliverNotifications(worker)).toEqual({ superseded: 1 });

      // The worker's expiry clock is independent of the simulated scheduler clock.
      await db.$client.query(`UPDATE planner_notice SET created_at = now() - interval '1 day'
        WHERE content->>'kind' = 'rehearsal'`);
      const later = Date.parse('2099-02-26T00:20:00Z');
      await scheduleNotifications({ db, now: later });
      await scheduleNotifications({ db, now: later });
      expect(await deliverNotifications(worker)).toEqual({ sent: 1 });
      expect(messages).toMatchObject([{ email: { subject: 'rehearsal' } }]);
      expect(messages[0]?.email?.text).toContain(edited.reminderText);
    });

    test('renews undelivered gap alerts once when a vacancy reopens', async () => {
      const { db, save, recent, target, schedule, transport, messages } = await arrange();
      expect(await save({ type: 'rule', rule })).toBe('ok');
      await db.$client.query('UPDATE "user" SET email_verified = true');
      const now = Date.parse('2099-03-01T13:15:00Z');
      const assign = async (version: number, userId: string | null) =>
        await schedule({ ...target, type: 'assign', version, userId });
      const gaps = async () => {
        const inbox = await recent('leader');
        return inbox.filter((item) => item.kind === 'unfilled');
      };
      const alerts = () =>
        messages.filter(
          (item) => item.to === 'kim@example.com' && item.email?.subject === 'unfilled',
        );
      expect(await assign(2, null)).toBe('ok');
      await scheduleNotifications({ db, now });
      expect(await gaps()).toHaveLength(6);
      expect(await assign(3, 'musician')).toBe('ok');
      await deliverNotifications(transport);
      expect(await gaps()).toHaveLength(4);
      expect(alerts()).toHaveLength(4);

      expect(await assign(4, null)).toBe('ok');
      await scheduleNotifications({ db, now });
      await scheduleNotifications({ db, now });
      expect(await gaps()).toHaveLength(6);
      await deliverNotifications(transport);
      expect(alerts()).toHaveLength(6);
      await scheduleNotifications({ db, now });
      expect(await deliverNotifications(transport)).toEqual({});
    });

    test('leaves superseded alerts retired for an unsubscribed device', async () => {
      const { db, save, transport } = await arrange();
      expect(await save({ type: 'rule', rule })).toBe('ok');
      expect(await save({ type: 'subscribe', device: subscription })).toBe('ok');
      const now = Date.parse('2099-03-01T13:15:00Z');
      await scheduleNotifications({ db, now });
      expect(await save({ type: 'unsubscribe' })).toBe('ok');
      expect(await deliverNotifications(transport)).toMatchObject({ superseded: 6 });
      await scheduleNotifications({ db, now });
      expect(await deliverNotifications(transport)).toEqual({});
    });

    test('keeps due gap alerts when service reminders are disabled', async () => {
      const { db, save, send, recent, transport, messages } = await arrange();
      expect(await save({ type: 'rule', rule })).toBe('ok');
      expect(await send()).toBe('ok');
      await db.$client.query(`UPDATE "user" SET email_verified = true`);
      const now = Date.parse('2099-03-01T13:15:00Z');
      await scheduleNotifications({ db, now });
      const initial = await recent();
      expect(initial.some((entry) => entry.kind === 'service')).toBe(true);
      const edited = { ...rule, version: 1, service: 0 };
      expect(await save({ type: 'rule', rule: edited })).toBe('ok');
      await scheduleNotifications({ db, now });
      await deliverNotifications(transport);
      const refreshed = await recent();
      expect(refreshed.some((entry) => entry.kind === 'service')).toBe(false);
      expect(messages.some((entry) => entry.email?.subject === 'service')).toBe(false);
      const alerts = messages.filter((entry) => entry.to === 'kim@example.com');
      expect(alerts.filter((entry) => entry.email?.subject === 'unfilled')).toHaveLength(4);
      expect(alerts.filter((entry) => entry.email?.subject === 'unconfirmed')).toHaveLength(2);
    });

    test('keeps unverified requests in app, removes expired push subscriptions and honors preferences', async () => {
      const { save, inbox, send, transport, target, schedule, detail } = await arrange();
      expect(
        await save(
          {
            type: 'subscribe',
            device: { ...subscription, endpoint: 'https://example.org/invalid' },
          },
          'musician',
        ),
      ).toBe('invalid');
      expect(await save({ type: 'subscribe', device: subscription }, 'musician')).toBe('ok');
      expect(await send()).toBe('ok');
      expect(await deliverNotifications(transport)).toEqual({ unverified: 1, gone: 1 });
      const current = await inbox();
      expect(current?.deviceCount).toBe(0);
      expect(
        await save(
          { type: 'preferences', preferences: { ...current?.preferences, email: false } },
          'musician',
        ),
      ).toBe('ok');
      expect(await schedule({ ...target, type: 'remind', version: 3 })).toBe('ok');
      const board = await detail(draft.id);
      expect(board.find((entry) => entry.id === target.positionId)?.delivery).toBe('muted');
    });

    test('respects disabled email at booking and a device withdrawn before dispatch', async () => {
      const { db, inbox, save, send, transport, detail, target } = await arrange();
      await db.$client.query(`UPDATE "user" SET email_verified=true`);
      const current = await inbox();
      expect(
        await save(
          { type: 'preferences', preferences: { ...current?.preferences, email: false } },
          'musician',
        ),
      ).toBe('ok');
      expect(await save({ type: 'subscribe', device: subscription }, 'musician')).toBe('ok');
      expect(await send()).toBe('ok');
      expect(await save({ type: 'unsubscribe' }, 'musician')).toBe('ok');
      expect(
        await save({ type: 'preferences', preferences: current?.preferences }, 'musician'),
      ).toBe('ok');
      expect(await deliverNotifications(transport)).toEqual({ superseded: 1 });
      const positions = await detail(draft.id);
      expect(positions.find((row) => row.id === target.positionId)?.delivery).toBe('muted');
    });

    test('retires a queued message if the verified address changes during backoff', async () => {
      const { db, inbox, save, send, transport, messages } = await arrange();
      const current = await inbox();
      expect(
        await save(
          { type: 'preferences', preferences: { ...current?.preferences, locale: 'sv' } },
          'musician',
        ),
      ).toBe('ok');
      await db.$client.query(`UPDATE "user" SET email_verified=true`);
      expect(await send()).toBe('ok');
      const first = await deliverNotifications({
        ...transport,
        dispatch: async (message) => {
          messages.push(message);
          return await Promise.resolve({
            outcome: 'failed' as const,
            retryAt: new Date(Date.now() + 300_000),
          });
        },
      });
      expect(first).toEqual({ retry: 1 });
      expect(messages).toMatchObject([{ locale: 'sv' }]);
      await db.$client.query(`UPDATE "user" SET email='changed@example.org' WHERE id='musician'`);
      expect(await deliverNotifications({ ...transport, now: Date.now() + 120_000 })).toEqual({});
      expect(await deliverNotifications({ ...transport, now: Date.now() + 360_000 })).toEqual({
        superseded: 1,
      });
      expect(messages).toHaveLength(1);
    });

    test('stops provider retries after a leader loses scope', async () => {
      const { db, send, transport, manage, member } = await arrange();
      await db.$client.query(`UPDATE "user" SET email_verified=true`);
      expect(await send()).toBe('ok');
      const results = await deliverNotifications({
        ...transport,
        dispatch: async (_message, retry) => {
          expect(await manage({ ...member('leader', 5), leader: false })).toBe('ok');
          expect(await retry()).toBe(false);
          return 'failed';
        },
      });
      expect(results).toEqual({ superseded: 1 });
    });

    test('flags changed arrivals only after sharing the new schedule and republishing', async () => {
      const { db, input, send, recent } = await arrange();
      const scope = { ...north, db, publisher: { id: 'editor', name: 'Sam' } };
      const save = async (change: PlannerChange) => await changePlanner({ ...scope, change });
      const publication = {
        type: 'publish' as const,
        id: draft.id,
        version: 2,
        serviceTypeVersion: 1,
      };
      expect(await save(publication)).toBe('ok');
      const times = draft.times.map((slot) =>
        slot.kind === 'arrival' ? { ...slot, time: '08:00' } : slot,
      );
      const edit = { ...draft, times, version: 3 };
      const review = await previewReschedule({ ...scope, plan: edit });
      if (typeof review === 'string') {
        throw new TypeError(review);
      }
      expect(review.positions).toMatchObject([{ status: 'assigned', name: 'Keys' }]);
      expect(
        await save({ type: 'plan', plan: edit, review: { token: review.token, reconfirm: false } }),
      ).toBe('ok');
      expect(await recent()).toEqual([]);
      expect(await send({ ...input, plans: [{ id: draft.id, version: 4 }] })).toBe('ok');
      expect(await save({ ...publication, notify: true, version: 5 })).toBe('ok');
      expect(await recent()).toContainEqual(
        expect.objectContaining({ kind: 'publication', changes: ['arrival'] }),
      );
    });

    test('shares only selected publication changes and cancellation, never private drafts', async () => {
      const { db, send, recent } = await arrange();
      expect(await send()).toBe('ok');
      const scope = { ...north, db, publisher: { id: 'editor', name: 'Sam' } };
      const save = async (change: PlannerChange) => await changePlanner({ ...scope, change });
      const { id } = draft;
      const song = { ...baptism(draft.times[0]?.id ?? ''), kind: 'song' as const, key: 'C' };
      const order = { items: [song], targetMinutes: null };
      expect(await save({ type: 'order', id, version: 3, order })).toBe('ok');
      const publishChange = { type: 'publish' as const, id, version: 4, serviceTypeVersion: 1 };
      expect(await save(publishChange)).toBe('ok');
      expect(await recent()).toHaveLength(1);
      expect(
        await save({
          type: 'order',
          id,
          version: 5,
          order: { ...order, items: [{ ...song, key: 'D', cue: 'Private cue' }] },
        }),
      ).toBe('ok');
      expect(await recent()).toHaveLength(1);
      expect(await save({ ...publishChange, version: 6, notify: true })).toBe('ok');
      const notices = await recent();
      expect(notices).toContainEqual(
        expect.objectContaining({ kind: 'publication', changes: ['key', 'cue'] }),
      );
      expect(JSON.stringify(notices)).not.toContain('Private cue');
      expect(await save({ type: 'cancel', id, version: 7, cancelled: true, notify: true })).toBe(
        'ok',
      );
      expect(await recent()).toMatchObject([{ kind: 'cancellation' }]);
    });
  });

  test('inherits private team calls and limits volunteer exceptions to authorized assignments', async () => {
    const { store, target, schedule, detail, candidates } = await setup();
    const rehearsal = draft.times.find((slot) => slot.kind === 'rehearsal')?.id ?? '';
    const change = {
      type: 'teamCalls',
      id: draft.id,
      version: 1,
      teamId,
      calls: { [rehearsal]: false },
    };
    expect(await schedule(change)).toBe('unavailable');
    expect(await schedule({ ...change, teamId: crypto.randomUUID() }, 'editor')).toBe(
      'team_unlinked',
    );
    expect(await schedule({ ...change, calls: { [crypto.randomUUID()]: true } }, 'editor')).toBe(
      'invalid',
    );
    expect(await schedule(change, 'editor')).toBe('ok');
    expect(
      await schedule({ type: 'availability', date: '2099-02-25', unavailable: true }, 'musician'),
    ).toBe('ok');
    expect(await candidates({ ...target, version: 2 })).toMatchObject([{ unavailable: false }]);
    expect(await schedule({ ...target, version: 2, type: 'assign', userId: 'musician' })).toBe(
      'ok',
    );
    const exception = { ...target, version: 3, type: 'attendance', calls: { [rehearsal]: true } };
    expect(await schedule(exception)).toBe('ok');
    const updated = await detail(draft.id);
    expect(updated.find((row) => row.id === target.positionId)?.unavailable).toBe(true);
    expect(await candidates({ ...target, version: 4 })).toMatchObject([{ unavailable: false }]);
    expect(await schedule({ ...target, type: 'request', version: 4 })).toBe('ok');
    expect(await schedule({ ...change, version: 5, calls: {} }, 'editor')).toBe('schedule_locked');
    const newId = crypto.randomUUID();
    expect(
      await store.save({ type: 'copy', id: draft.id, version: 5, newId, date: '2099-03-08' }),
    ).toBe('ok');
    const copy = await readPlanner({
      db: store.db,
      ...north,
      coordinatorId: 'editor',
      view: { ...upcoming, plan: newId },
    });
    const copiedCall = copy?.active?.times.find((slot) => slot.kind === 'rehearsal')?.id ?? '';
    expect(copiedCall).not.toBe(rehearsal);
    expect(copy?.team?.teamCalls).toEqual({ [teamId]: { [copiedCall]: false } });
    expect(copy?.team?.positions.every((row) => row.status === 'open' && !row.attendance)).toBe(
      true,
    );
    expect(JSON.stringify(await store.read({ ...upcoming, plan: newId }, reviewer))).not.toContain(
      teamId,
    );
  });

  test('removes obsolete call rules while protecting any referenced service starts', async () => {
    const { store, target, schedule } = await setup();
    const call = draft.times.find((slot) => slot.kind === 'arrival')?.id ?? '';
    const starts = draft.times.filter((slot) => slot.kind === 'service');
    const calls = { [call]: false };
    expect(
      await schedule({ type: 'teamCalls', id: draft.id, version: 1, teamId, calls }, 'editor'),
    ).toBe('ok');
    expect(
      await schedule(
        {
          ...target,
          version: 2,
          type: 'duties',
          serviceId: null,
          serviceIds: starts.map((slot) => slot.id),
          calls,
        },
        'editor',
      ),
    ).toBe('ok');
    const edit = { ...draft, version: 3 };
    expect(await store.save({ type: 'plan', plan: { ...edit, times: starts.slice(1) } })).toBe(
      'position_in_use',
    );
    expect(await store.save({ type: 'plan', plan: { ...edit, times: starts } })).toBe('ok');
    const snapshot = await readPlanner({
      db: store.db,
      ...north,
      coordinatorId: 'editor',
      view: { ...upcoming, plan: draft.id },
    });
    expect(JSON.stringify(snapshot)).not.toContain(call);
    expect(
      await store.save({ type: 'saveTemplate', name: 'Pruned', version: 4, id: draft.id }),
    ).toBe('ok');
  });

  test('keeps teams inside one church and applies the current defaults to new plans only', async () => {
    const { store, scope, read, manage, board, role, keys, detail, schedule } = await setup();
    const directory = await read();
    expect(directory?.teams[0]?.members.filter((row) => row.leader)).toHaveLength(2);
    expect(await read('leader')).toBeNull();
    expect(await manage({ ...role, version: 5 }, 'leader')).toBe('unavailable');
    expect(await manage({ ...role, version: 5, name: 'keys' })).toBe('duplicate_ministry');
    expect(await manage({ ...role, version: 5, name: 'Sound', needed: 100 })).toBe(
      'position_limit',
    );
    expect(await manage({ ...role, version: 5, name: 'Sound', needed: 0 })).toBe('invalid');
    expect(await manage({ ...team, version: 5, serviceTypeIds: [crypto.randomUUID()] })).toBe(
      'invalid',
    );
    expect(await readMinistries({ ...scope, churchId: 'south' })).toMatchObject({ teams: [] });
    expect(await changeMinistry({ ...scope, churchId: 'south', change: team })).toBe('invalid');
    expect(board).toHaveLength(3);
    expect(board.map((row) => row.seat ?? 0).toSorted((a, b) => a - b)).toEqual([1, 1, 2]);
    const edit = { ...role, version: 5, positionId: keys.teamPositionId, needed: 1, name: 'Piano' };
    expect(await manage(edit)).toBe('ok');
    expect(await manage(edit)).toBe('conflict');
    const next = { ...draft, id: crypto.randomUUID(), serviceTypeId: second.id };
    expect(await store.save({ type: 'plan', plan: next })).toBe('ok');
    const updated = await detail(next.id);
    expect(updated.map((row) => row.name).toSorted()).toEqual(['Drums', 'Piano']);
    expect(await detail(draft.id)).toHaveLength(3);
    const add = {
      type: 'ministry',
      id: draft.id,
      version: 1,
      teamId,
      serviceId: draft.times[0]?.id,
      teamVersion: 6,
    };
    expect(await schedule(add)).toBe('unavailable');
    expect(await schedule({ ...add, teamVersion: 5 }, 'editor')).toBe('conflict');
    expect(await schedule({ ...add, teamPositionId: crypto.randomUUID() }, 'editor')).toBe(
      'invalid',
    );
    expect(await schedule(add, 'editor')).toBe('ok');
    expect(await detail(draft.id)).toHaveLength(5);
    expect(await manage({ ...team, version: 6, serviceTypeIds: [second.id] })).toBe('ok');
    expect(await schedule({ ...add, version: 2, teamVersion: 7 }, 'editor')).toBe('conflict');
    expect(
      await schedule(
        { type: 'assign', id: draft.id, positionId: keys.id, version: 2, userId: 'musician' },
        'editor',
      ),
    ).toBe('invalid');
    expect(
      await store.save({
        type: 'copy',
        id: draft.id,
        version: 2,
        newId: crypto.randomUUID(),
        date: '2099-03-08',
      }),
    ).toBe('team_unlinked');
  });

  test('limits leader writes to linked slots and qualified active members even on direct submissions', async () => {
    const { scope, manage, member, target, detail, candidates, schedule, board } = await setup();
    const delegated = await detail(draft.id, 'leader');
    expect(delegated.every((row) => row.led)).toBe(true);
    expect(await candidates(target)).toMatchObject([{ userId: 'musician' }]);
    const drums = board.find((row) => row.name === 'Drums');
    expect(await candidates({ ...target, positionId: drums?.id })).toMatchObject([
      { userId: 'musician' },
    ]);
    expect(await candidates(target, 'musician')).toBeNull();
    const assign = { ...target, type: 'assign', userId: 'musician' };
    expect(await schedule(assign, 'musician')).toBe('unavailable');
    expect(await schedule({ ...assign, userId: 'editor' }, 'editor')).toBe('invalid');
    expect(await schedule({ ...assign, userId: 'leader' })).toBe('invalid');
    expect(await schedule({ ...target, type: 'regroup', group: 'Other' }, 'editor')).toBe(
      'invalid',
    );
    const legacy = {
      type: 'position',
      name: 'Keys',
      group: 'Band',
      serviceId: null,
      id: draft.id,
      version: 1,
    };
    expect(await schedule({ ...legacy, teamId }, 'editor')).toBe('invalid');
    expect(await schedule(legacy, 'editor')).toBe('ok');
    const mixed = await detail(draft.id);
    const label = mixed.find((row) => !row.teamId);
    const manual = { ...target, positionId: label?.id, version: 2 };
    expect(await candidates(manual)).toBeNull();
    expect(await candidates(manual, 'editor')).toHaveLength(3);
    expect(await schedule({ ...assign, ...manual })).toBe('unavailable');
    expect(await schedule({ ...assign, version: 2 })).toBe('ok');
    const request = { ...target, type: 'request', version: 3 };
    expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
    expect(await candidates({ ...target, version: 3 })).toEqual([]);
    expect(await schedule(request)).toBe('conflict');
    expect(await manage(member('musician', 6))).toBe('ok');
    expect(await manage({ ...member('leader', 7), active: false })).toBe('ok');
    expect(await schedule(request)).toBe('unavailable');
    expect(await schedule({ ...assign, version: 3, userId: null })).toBe('unavailable');
    expect(await manage(member('leader', 8))).toBe('ok');
    expect(await schedule(request)).toBe('ok');
    const personal = await readPersonalSchedule({ ...scope, userId: 'musician' });
    const response = { type: 'respond', id: draft.id, requestId: personal?.duties[0]?.requestId };
    expect(await manage({ ...member('musician', 9), positionIds: [] })).toBe('ok');
    const changed = await readPersonalSchedule({ ...scope, userId: 'musician' });
    expect(changed?.duties).toMatchObject([{ ineligible: true, seat: 1 }]);
    expect(await schedule({ ...response, response: 'accepted' }, 'musician')).toBe('conflict');
    expect(await schedule({ ...response, response: 'declined' }, 'musician')).toBe('ok');
  });

  test('prevents one team from covering another team’s position or exceeding the shared plan limit', async () => {
    const { manage, member, detail, candidates, schedule, role } = await setup();
    const id = crypto.randomUUID();
    const other = { ...team, id, name: 'Choir' };
    expect(await manage(other)).toBe('ok');
    expect(await manage({ ...role, id, needed: 98 })).toBe('position_limit');
    expect(await manage({ ...role, id, needed: 1 })).toBe('ok');
    expect(await manage({ ...member('musician', 2), id })).toBe('invalid');
    const add = {
      type: 'ministry',
      id: draft.id,
      version: 1,
      teamId: id,
      serviceId: null,
      teamVersion: 2,
    };
    expect(await schedule(add, 'editor')).toBe('ok');
    const rows = await detail(draft.id, 'leader');
    expect(rows.some((row) => row.teamId === id)).toBe(false);
    const allPositions = await detail(draft.id);
    const otherPosition = allPositions.find((row) => row.teamId === id);
    const request = { id: draft.id, positionId: otherPosition?.id, version: 2 };
    expect(await candidates(request)).toBeNull();
    expect(await candidates(request, 'editor')).toEqual([]);
    const assign = { ...request, type: 'assign', userId: 'musician' };
    expect(await schedule(assign)).toBe('unavailable');
    expect(await schedule(assign, 'editor')).toBe('invalid');
  });

  test('preserves accepted service coverage after a team member becomes inactive', async () => {
    const { scope, manage, member, target, schedule, detail } = await setup();
    expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
    expect(await schedule({ ...target, type: 'request', version: 2 })).toBe('ok');
    const personal = await readPersonalSchedule({ ...scope, userId: 'musician' });
    const requestId = personal?.duties[0]?.requestId;
    expect(
      await schedule(
        { type: 'respond', id: draft.id, requestId, response: 'accepted' },
        'musician',
      ),
    ).toBe('ok');
    expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
    const positions = await detail(draft.id);
    expect(positions.find((row) => row.id === target.positionId)).toMatchObject({
      status: 'accepted',
      ineligible: true,
      volunteer: { userId: 'musician' },
    });
    const index = await readPlanner({
      ...north,
      db: scope.db,
      coordinatorId: 'editor',
      view: upcoming,
    });
    expect(index?.plans[0]?.coverage).toEqual({ accepted: 1, required: 3 });
  });

  test('does not restore membership, delegation or qualifications after removal and rejoining', async () => {
    const { scope, manage, read, member, target, candidates } = await setup();
    await scope.db.$client.query(`
      DELETE FROM church_member WHERE id = 'm';
      INSERT INTO church_member (id,church_id,user_id) VALUES ('new','north','musician');
      DELETE FROM organization_member WHERE id = 'c';
      INSERT INTO organization_member (id,user_id,organization_id,role) VALUES ('again','leader','org','member');
    `);
    const directory = await read();
    expect(directory?.teams[0]?.members).toEqual([]);
    expect(await manage(member('musician', 5))).toBe('conflict');
    expect(await manage(member('leader', 5))).toBe('conflict');
    expect(await candidates(target, 'editor')).toEqual([]);
    expect(await candidates(target)).toBeNull();
    await scope.db.$client.query(
      "UPDATE church_app SET enabled=false WHERE church_id='north' AND app_id='planner'",
    );
    expect(await read()).toBeNull();
    expect(await manage(team)).toBe('unavailable');
  });

  test('reviews local weeks, times and distinct service days across a team rotation', async () => {
    const { scope, store, target, schedule, candidates, keys, detail } = await setup();
    const { db } = scope;
    const inbox = await readPersonalSchedule({ ...reader, db });
    const data = inbox?.availability;
    expect(data?.teams).toEqual([{ id: teamId, name: 'Band' }]);
    const save = async (id: string) =>
      await schedule(
        {
          type: 'settings',
          version: data?.version,
          edit: {
            kind: 'preferences',
            preferences: {
              monthly: 1,
              weeks: [1],
              times: ['09:00'],
              limits: [{ teamId: id, monthly: 1 }],
            },
          },
        },
        'musician',
      );
    const newId = crypto.randomUUID();
    const rotation = {
      type: 'rotate',
      plans: [
        { id: draft.id, version: 1 },
        { id: newId, version: 1 },
      ],
      from: draft.date,
      to: '2099-03-31',
      serviceTypeId: serviceType.id,
      name: keys.name,
      teamId,
      teamPositionId: keys.teamPositionId,
      seat: keys.seat,
      group: keys.group,
      time: null,
      users: ['musician'],
      every: 1,
    };
    const batch = async (fingerprint?: string) =>
      await planBatch({ ...north, db, coordinatorId: 'editor', input: rotation, fingerprint });
    expect(
      await store.save({ type: 'copy', id: draft.id, version: 1, newId, date: '2099-03-08' }),
    ).toBe('ok');
    const previous = await batch();
    if (typeof previous === 'string') {
      throw new TypeError(previous);
    }
    expect(await save(crypto.randomUUID())).toBe('invalid');
    expect(await save(teamId)).toBe('ok');
    expect(await batch(previous.fingerprint)).toBe('conflict');
    const clear = { overlap: false, unavailable: false };
    const assignment = { type: 'assign', ...target, userId: 'musician' };
    expect(await schedule({ ...assignment, reviewedWarnings: clear })).toBe('conflict');
    expect(await candidates(target)).toEqual([
      { ...clear, userId: 'musician', name: 'Max', preferences: ['time_preference'] },
    ]);
    const review = await batch();
    if (typeof review === 'string') {
      throw new TypeError(review);
    }
    expect(review.dates.map((row) => row.warnings?.preferences)).toEqual([
      ['frequency_limit', 'team_limit', 'time_preference'],
      ['frequency_limit', 'team_limit', 'week_preference', 'time_preference'],
    ]);
    expect(await batch(review.fingerprint)).toBe('ok');
    const board = await detail(newId);
    expect(board.find((row) => row.volunteer)?.preferences).toEqual(
      review.dates[1]?.warnings?.preferences,
    );
  });

  test('limits linked and custom rotation candidates by service type', async () => {
    const { store, scope, keys, target, schedule } = await setup();
    const midweek = {
      ...draft,
      id: crypto.randomUUID(),
      serviceTypeId: second.id,
      date: '2099-03-04',
    };
    expect(await store.save({ type: 'plan', plan: midweek })).toBe('ok');
    const restriction = {
      userId: 'musician',
      serviceTypeIds: [serviceType.id],
      assignedOnly: false,
    };
    expect(
      await changeSettings({ ...scope, change: { type: 'access', version: 0, restriction } }),
    ).toBe('ok');
    expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
    const host = { type: 'position', name: 'Host', serviceId: null };
    expect(await schedule({ ...host, id: draft.id, version: 2 }, 'editor')).toBe('ok');
    expect(await schedule({ ...host, id: midweek.id, version: 1 }, 'editor')).toBe('ok');

    const period = { from: draft.date, to: midweek.date };
    const coordinator = { ...north, db: scope.db, coordinatorId: 'editor' };
    const overview = await readOverview({ ...coordinator, view: period });
    const choices = overview?.team;
    const eligible = (typeId: string) =>
      choices?.lineupTeams
        ?.find((row) => row.teamId === teamId && row.serviceTypeId === typeId)
        ?.roles.find((role) => role.id === keys.teamPositionId)?.eligible;
    expect(eligible(serviceType.id)).toEqual(['musician']);
    expect(eligible(second.id)).toEqual([]);
    expect(choices?.customExclusions).toEqual({ [second.id]: ['musician'] });
    expect(choices?.people.find((person) => person.userId === 'musician')).toMatchObject({
      assigned: 1,
      dates: [draft.date],
    });
    expect(JSON.stringify(choices)).not.toMatch(/restriction|serviceTypeIds|rights/u);

    const preview = async (name: string) =>
      await planBatch({
        ...coordinator,
        input: {
          ...period,
          ...choices?.roles.find((role) => role.serviceTypeId === second.id && role.name === name),
          type: 'rotate',
          plans: [{ id: midweek.id, version: 2 }],
          every: 1,
          users: ['musician'],
        },
      });
    expect(await preview(host.name)).toBe('unavailable');
    expect(await preview(keys.name)).toBe('unavailable');
  });

  test('copies open seats and rotates a single qualified seat across service dates', async () => {
    const { store, scope, manage, member, keys, detail, target, schedule } = await setup();
    const { db } = scope;
    expect(await schedule({ ...target, type: 'assign', userId: 'musician' })).toBe('ok');
    const source = { id: draft.id, version: 2 };
    const newId = crypto.randomUUID();
    expect(await store.save({ ...source, type: 'copy', newId, date: '2099-03-08' })).toBe('ok');
    expect(await store.save({ ...source, type: 'saveTemplate', name: 'Band' })).toBe('ok');
    const templates = await store.read('templates');
    const templateId = templates?.templates?.[0]?.id ?? '';
    const fromTemplate = crypto.randomUUID();
    expect(
      await store.save({
        type: 'useTemplate',
        id: templateId,
        newId: fromTemplate,
        date: '2099-03-15',
      }),
    ).toBe('ok');
    const period = { from: draft.date, to: '2099-04-30', serviceTypeId: serviceType.id };
    const batch = async (input: unknown, fingerprint?: string) =>
      await planBatch({
        ...north,
        db,
        coordinatorId: 'leader',
        rights: plannerRights(grants),
        input,
        fingerprint,
      });
    const repeat = async (input: unknown, fingerprint?: string) =>
      await planBatch({ ...north, db, coordinatorId: 'editor', input, fingerprint });
    const series = {
      type: 'repeat',
      serviceTypeId: serviceType.id,
      first: '2099-03-22',
      weeks: 1,
      end: { count: 2 },
      series: '',
      season: '',
    };
    const repeatSeries = async (rule: typeof series & { templateId?: string }) => {
      const preview = await repeat(rule);
      if (typeof preview === 'string') {
        throw new TypeError(preview);
      }
      expect(await repeat(rule, preview.fingerprint)).toBe('ok');
    };
    await repeatSeries({ ...series, templateId });
    await repeatSeries({ ...series, first: '2099-04-05' });
    const overview = await readOverview({
      ...north,
      db,
      coordinatorId: 'leader',
      rights: plannerRights(grants),
      view: period,
    });
    if (!overview?.team) {
      throw new Error('Missing rotation choices');
    }
    expect(overview.plans).toHaveLength(7);
    expect(overview.plans.every((row) => row.coverage?.required === 3)).toBe(true);
    expect(overview.team.roles).toHaveLength(3);
    const lineup = overview.team.lineupTeams?.[0];
    expect(lineup?.roles.find((row) => row.id === keys.teamPositionId)?.eligible).toEqual([
      'musician',
    ]);
    expect(overview.team.customExclusions).toBeUndefined();
    const role = overview.team.roles.find(
      (row) => row.teamPositionId === keys.teamPositionId && row.seat === 1,
    );
    const plans = selectablePlans(overview).map(planTarget);
    const rotation = { ...period, ...role, plans, type: 'rotate', users: ['musician'], every: 1 };
    expect(await batch({ ...rotation, users: ['leader'] })).toBe('unavailable');
    expect(await batch({ ...rotation, teamId: undefined })).toBe('invalid');
    expect(await batch({ ...rotation, teamId: crypto.randomUUID() })).toBe('unavailable');
    const review = await batch(rotation);
    if (typeof review === 'string') {
      throw new TypeError(review);
    }
    expect(review.dates).toHaveLength(7);
    expect(review.dates[0]?.skip).toBe('occupied');
    expect(await manage({ ...member('musician', 5), active: false })).toBe('ok');
    expect(await batch(rotation, review.fingerprint)).toBe('unavailable');
    const copied = await detail(fromTemplate);
    expect(copied.every((row) => row.status === 'open')).toBe(true);
    expect(await manage(member('musician', 6))).toBe('ok');
    expect(await batch(rotation, review.fingerprint)).toBe('ok');
    const slots = await detail(newId);
    expect(slots.filter((row) => row.status === 'assigned')).toMatchObject([
      { teamId, teamPositionId: keys.teamPositionId, seat: 1, volunteer: { userId: 'musician' } },
    ]);
  });
});
