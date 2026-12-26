import { describe, expect, it } from 'vitest';
import { newItem } from './Order';
import { assignmentPublication, planChanges, requiresSongsToPublish } from './Publication';

const song = {
  ...newItem(),
  kind: 'song' as const,
  title: 'Light',
  key: 'G',
  revisionId: 'original',
};
const repeat = { ...song, id: 'repeat', key: 'D' };
const welcome = { ...newItem(), title: 'Welcome' };
const previous = {
  id: 'sunday',
  serviceTypeId: 'type',
  serviceName: 'Sunday',
  date: '2030-10-12',
  timezone: 'UTC',
  title: 'Morning',
  scripture: '',
  theme: 'Light',
  notes: '',
  venue: 'Main hall',
  version: 3,
  times: [],
  order: { items: [welcome, song, repeat], targetMinutes: 45 },
};

const selection = (serviceIds: string[] | null) => ({
  ...previous,
  order: { ...previous.order, items: [{ ...song, serviceIds }] },
});

describe(planChanges, () => {
  it('reports adding, changing and clearing a placement on one appearance', () => {
    const placed = (placement: 'response' | 'closing') => ({
      ...previous,
      order: { ...previous.order, items: [welcome, song, { ...repeat, placement }] },
    });
    const updated = [{ kind: 'updated', title: repeat.title, position: 3 }];
    expect(planChanges(placed('response'), previous)).toStrictEqual(updated);
    expect(planChanges(placed('closing'), placed('response'))).toStrictEqual(updated);
    expect(planChanges(previous, placed('closing'))).toStrictEqual(updated);
    expect(requiresSongsToPublish(placed('closing').order, previous.order)).toBeFalsy();
  });

  it('ignores selection order and distinguishes all future services', () => {
    const approved = selection(['early', 'late']);
    expect(planChanges(selection(['late', 'early']), approved)).toStrictEqual([]);
    expect(planChanges(selection(null), approved)).toMatchObject([{ kind: 'updated' }]);
    expect(planChanges(selection(['early']), approved)).toMatchObject([{ kind: 'updated' }]);
  });

  it('distinguishes a first publication from an unchanged draft with a later version', () => {
    expect(planChanges(previous)).toStrictEqual([{ kind: 'first' }]);
    expect(planChanges({ ...previous, version: 5 }, previous)).toStrictEqual([]);
  });

  it('identifies repeated songs by appearance and reports new positions', () => {
    const next = {
      ...previous,
      order: {
        items: [
          { ...repeat, key: 'A', revisionId: 'acoustic' },
          song,
          { ...newItem(), title: 'Welcome back' },
        ],
        targetMinutes: 50,
      },
    };
    expect(planChanges(next, previous)).toStrictEqual([
      { kind: 'target_changed' },
      { kind: 'reordered' },
      { kind: 'removed', position: 1, title: 'Welcome' },
      { kind: 'key_changed', position: 1, title: 'Light', from: 'D', to: 'A' },
      { kind: 'revised', position: 1, title: 'Light' },
      { kind: 'added', position: 3, title: 'Welcome back' },
    ]);
  });

  it('summarizes schedule and cue edits without copying notes into the notification', () => {
    const next = {
      ...previous,
      notes: 'New notes',
      times: [{ id: 'early', kind: 'service' as const, dayOffset: 0, time: '10:00', label: '' }],
      order: {
        ...previous.order,
        items: [{ ...welcome, cue: 'Fade', serviceIds: ['early'] }, song, repeat],
      },
    };
    expect(planChanges(next, previous)).toStrictEqual([
      { kind: 'details', fields: ['notes', 'schedule'] },
      { kind: 'updated', position: 1, title: 'Welcome' },
    ]);
  });
});

describe(requiresSongsToPublish, () => {
  it.each([
    { sequence: [1, 0, 1] },
    { resource: 'https://example.org/parts' },
    { recording: 'https://example.org/reference' },
  ])('detects new, cleared and removed rehearsal details in case %#', (details) => {
    const order = { ...previous.order, items: [welcome, { ...song, ...details }, repeat] };
    expect(requiresSongsToPublish(order)).toBeTruthy();
    expect(requiresSongsToPublish(order, previous.order)).toBeTruthy();
    expect(requiresSongsToPublish(previous.order, order)).toBeTruthy();
    expect(requiresSongsToPublish({ ...order, items: [repeat] }, order)).toBeTruthy();
  });

  it('distinguishes changed sections from reordered appearances of the same chart', () => {
    const order = { targetMinutes: null, items: [{ ...song, sequence: [1, 0] }, repeat] };
    const moved = { ...order, items: [repeat, { ...song, sequence: [1, 0], key: 'A' }] };
    expect(requiresSongsToPublish(previous.order)).toBeFalsy();
    expect(requiresSongsToPublish(moved, order)).toBeFalsy();
    expect(
      requiresSongsToPublish({ ...order, items: [{ ...repeat, sequence: [1, 0] }, song] }, order),
    ).toBeTruthy();
    expect(
      requiresSongsToPublish({ ...order, items: [{ ...song, sequence: [0, 1] }, repeat] }, order),
    ).toBeTruthy();
  });
});

describe('Music publication', () => {
  it('flags a different accepted member with the same display name', () => {
    const next = { ...previous, leaders: { [song.id]: 'other' } };
    expect(planChanges(next, { ...previous, leaders: { [song.id]: 'first' } })).toStrictEqual([
      { kind: 'updated', title: song.title, position: 2 },
    ]);
  });

  it.each([
    { sequence: [1, 0, 1] },
    { resource: 'https://example.org/parts' },
    { recording: 'https://example.org/reference' },
    { transition: 'Sustain' },
  ])('reports a changed appearance without including private content in case %#', (music) => {
    const order = { ...previous.order, items: [welcome, { ...song, ...music }, repeat] };
    expect(planChanges({ ...previous, order }, previous)).toStrictEqual([
      { kind: 'updated', title: song.title, position: 2 },
    ]);
  });
});

describe(assignmentPublication, () => {
  const early = {
    id: 'early',
    kind: 'service' as const,
    dayOffset: 0,
    time: '09:00',
    label: '',
  };
  const late = { ...early, id: 'late', time: '11:00' };
  const setup = { ...early, id: 'setup', kind: 'setup' as const };
  const other = { ...song, serviceIds: [early.id] };
  const included = { ...repeat, serviceIds: [late.id] };
  const before = {
    ...previous,
    order: { ...previous.order, items: [other, welcome, included] },
  };
  const order = {
    ...previous.order,
    items: [
      { ...other, key: 'A' },
      { ...included, key: 'E' },
    ],
  };
  const approved = {
    times: [early, late, setup],
    order,
    changes: planChanges({ ...before, order }, before),
  };

  it('selects changes by assigned appearance even for repeated titles', () => {
    expect(assignmentPublication([late, setup], approved)).toStrictEqual({
      serviceIds: ['late'],
      changes: [
        {
          kind: 'key_changed',
          position: 2,
          title: 'Light',
          from: 'D',
          to: 'E',
        },
      ],
    });
  });

  it('omits orders for an unpublished start or a remaining call alone', () => {
    expect(assignmentPublication([{ ...late, id: 'new' }, setup], approved)).toBeUndefined();
    expect(assignmentPublication([setup], approved)).toBeUndefined();
    expect(assignmentPublication([early])).toBeUndefined();
  });
});
