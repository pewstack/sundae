import { describe, expect, it } from 'vitest';
import type { OrderItem, PlanTime, ServiceOrder } from './contracts';
import {
  copySchedule,
  durationLabel,
  moveItem,
  orderedItems,
  parseDuration,
  placementConflict,
  reconcileOrder,
  timeOrder,
} from './Order';
import { localDate } from './Schedule';
import { plannerChangeSchema } from './validations';

const early: PlanTime = {
  id: crypto.randomUUID(),
  time: '09:00',
  label: '',
  dayOffset: 0,
  kind: 'service',
};
const late = { ...early, id: crypto.randomUUID(), time: '11:00' };
const song: OrderItem = {
  id: crypto.randomUUID(),
  title: 'Amazing Grace',
  kind: 'song',
  section: 'during',
  key: 'G',
  duration: 210,
  serviceIds: null,
  cue: '',
  leader: 'Leader',
  notes: '',
  music: 'Piano intro',
  technical: '',
};
const baptism: OrderItem = {
  ...song,
  id: crypto.randomUUID(),
  kind: 'general',
  title: 'Baptism',
  key: '',
  serviceIds: [late.id],
  duration: 360,
};
const order: ServiceOrder = {
  targetMinutes: 9,
  items: [
    { ...song, id: 'prelude', section: 'before' },
    { ...song, id: 'heading', kind: 'heading', key: '', duration: 0 },
    song,
    baptism,
    { ...song, id: 'postlude', section: 'after' },
  ],
};

describe(timeOrder, () => {
  const zone = 'America/New_York';
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeStyle: 'medium' });

  it('moves only the second closing song and finish for the eight-minute baptism', () => {
    const shared = { ...song, duration: 42 * 60 };
    const closing = { ...song, id: 'closing', duration: 8 * 60 };
    const extra = { ...baptism, duration: 8 * 60 };
    const schedule = { targetMinutes: 50, items: [shared, extra, closing] };
    const without = { ...schedule, items: [shared, closing] };
    const starts = (source: ServiceOrder, service: PlanTime) => {
      const { offsets, total } = timeOrder(source, service.id);
      const start = Date.parse(`2027-05-09T${service.time}:00-04:00`);
      const at = (seconds?: number) =>
        seconds === undefined ? undefined : clock.format(start + seconds * 1000);
      return [
        at(offsets.get(shared.id)),
        at(offsets.get(extra.id)),
        at(offsets.get(closing.id)),
        at(total),
      ];
    };
    const first = ['09:00:00', undefined, '09:42:00', '09:50:00'];

    expect(starts(schedule, early)).toStrictEqual(first);
    expect(starts(schedule, late)).toStrictEqual(['11:00:00', '11:42:00', '11:50:00', '11:58:00']);
    expect(starts(without, early)).toStrictEqual(first);
    expect(starts(without, late)).toStrictEqual(['11:00:00', undefined, '11:42:00', '11:50:00']);
  });

  it.each([
    ['2027-05-09T23:59:00-04:00', '2027-05-10', '00:00:17'],
    ['2027-03-14T01:59:00-05:00', '2027-03-14', '03:00:17'],
    ['2027-11-07T01:59:00-04:00', '2027-11-07', '01:00:17'],
  ])('keeps elapsed seconds across a clock or date change at %s', (start, date, time) => {
    const items: OrderItem[] = [
      { ...song, duration: 77 },
      { ...song, id: 'exit', section: 'after' },
    ];
    const run = timeOrder({ items, targetMinutes: 1 }, early.id);

    expect(run.overrun).toBe(17);
    expect(run.offsets.get('exit')).toBe(run.total);

    const finish = new Date(Date.parse(start) + run.total * 1000);

    expect(localDate(zone, finish)).toBe(date);
    expect(clock.format(finish)).toBe(time);
  });

  it('counts only the selected service and anchors the surrounding sections to its edges', () => {
    const first = timeOrder(order, early.id);

    expect(first.total).toBe(210);
    expect(first.overrun).toBe(0);
    expect(Object.fromEntries(first.offsets)).toStrictEqual({
      prelude: -210,
      heading: 0,
      [song.id]: 0,
      postlude: 210,
    });
  });

  it('adds the baptism and reports the overrun at the second service', () => {
    const second = timeOrder(order, late.id);

    expect(second.total).toBe(570);
    expect(second.overrun).toBe(30);
    expect(second.offsets.get(baptism.id)).toBe(210);
    expect(second.offsets.get('postlude')).toBe(570);
  });

  it('recalculates starts after a move without changing the saved order', () => {
    const items = moveItem(order.items, { from: baptism.id, to: song.id });
    const result = timeOrder({ items, targetMinutes: null }, late.id);

    expect(result.offsets.get(song.id)).toBe(360);
    expect(result.overrun).toBe(0);
    expect(order.items[2]).toBe(song);
    expect(moveItem(items, { from: 'missing', to: song.id })).toBe(items);
    expect(moveItem(items, { from: song.id, to: 'prelude' })).toBe(items);
  });
});

describe(placementConflict, () => {
  const times = [early, { ...early, id: 'choir', kind: 'rehearsal' as const }, late];
  const response: OrderItem = { ...song, placement: 'response' };
  const closing: OrderItem = { ...song, id: 'last', placement: 'closing' };
  const slot: OrderItem = {
    ...closing,
    id: 'slot',
    kind: 'placeholder',
    title: '',
    key: '',
    serviceIds: [late.id],
  };

  it('allows different placements and disjoint services alongside unmarked songs', () => {
    const items = [song, response, { ...closing, serviceIds: [early.id] }, slot];

    expect(placementConflict(items, times)).toBeUndefined();
  });

  it('reports the first conflict with all overlapping services in schedule order', () => {
    const items = [response, slot, closing, { ...response, id: 'another' }];

    expect(placementConflict(items, times)).toStrictEqual({
      placement: 'closing',
      serviceIds: [late.id],
    });

    const first = { ...slot, id: 'first', serviceIds: [early.id] };

    expect(placementConflict([...items, first], times)).toStrictEqual({
      placement: 'closing',
      serviceIds: [early.id, late.id],
    });
  });

  it('includes future services for all-times placements and ignores rehearsals', () => {
    const extra = { ...late, id: 'future', time: '13:00' };
    const items = [response, { ...response, id: 'repeat' }];

    expect(placementConflict(items, [...times, extra])).toStrictEqual({
      placement: 'response',
      serviceIds: [early.id, late.id, extra.id],
    });
  });
});

describe(orderedItems, () => {
  it('places a repeated chart before the postlude without changing the source order', () => {
    const first = { ...song, revisionId: crypto.randomUUID() };
    const repeat = { ...first, id: crypto.randomUUID(), key: 'D' };
    const postlude: OrderItem = { ...song, id: crypto.randomUUID(), section: 'after' };
    const source = [first, postlude, baptism, repeat];
    const items = orderedItems(source);

    expect(items).toStrictEqual([first, baptism, repeat, postlude]);
    expect(source[1]).toBe(postlude);
    expect(first.key).toBe('G');
    expect(timeOrder({ ...order, items }, early.id).offsets.has(baptism.id)).toBeFalsy();
  });
});

describe(parseDuration, () => {
  it('accepts whole minutes and round trips elapsed seconds', () => {
    expect(parseDuration('4')).toBe(240);
    expect(parseDuration(durationLabel(3899))).toBe(3899);
    expect(parseDuration('2:60')).toBeNull();
    expect(parseDuration('-1')).toBeNull();
    expect(parseDuration('3:5')).toBeNull();
  });
});

describe(reconcileOrder, () => {
  it('removes stale choices without adding new times to restricted items', () => {
    const added = { ...early, id: crypto.randomUUID(), time: '12:00' };
    const source = { ...order, items: [song, { ...baptism, serviceIds: [early.id, late.id] }] };
    const result = reconcileOrder(source, [late, added]);

    expect(result?.items).toStrictEqual([song, baptism]);
    expect(reconcileOrder(order, [early, added])).toBeNull();
  });
});

describe(copySchedule, () => {
  it('remaps item and service identities without mutating the source', () => {
    const copy = copySchedule({ times: [early, late], order });

    expect(copy.order.items[3]?.serviceIds).toStrictEqual([copy.times[1]?.id]);
    expect(copy.times[1]?.id).not.toBe(late.id);
    expect(copy.order.items[3]?.id).not.toBe(baptism.id);
    expect(copy.order.items[2]?.serviceIds).toBeNull();
    expect(baptism.serviceIds).toStrictEqual([late.id]);
  });
});

describe('Order validation', () => {
  const change = { type: 'order', id: crypto.randomUUID(), version: 1 };

  it('accepts an unfilled slot and two appearances in different keys', () => {
    const items = [
      song,
      { ...song, id: crypto.randomUUID(), key: 'D' },
      { ...song, id: crypto.randomUUID(), kind: 'placeholder', title: '', key: '' },
    ];

    expect(
      plannerChangeSchema.safeParse({ ...change, order: { ...order, items } }).success,
    ).toBeTruthy();
  });

  it('round-trips optional placements on during-service songs and empty slots', () => {
    const items = [
      song,
      { ...song, id: crypto.randomUUID(), placement: 'response' },
      {
        ...song,
        id: crypto.randomUUID(),
        kind: 'placeholder',
        title: '',
        key: '',
        placement: 'closing',
      },
    ];
    const input = { ...change, order: { ...order, items } };

    expect(plannerChangeSchema.parse(input)).toStrictEqual(input);
  });

  it.each(
    [
      [song, song],
      [{ ...song, duration: -1 }],
      [{ ...song, duration: 1.5 }],
      [{ ...song, kind: 'heading', key: '' }],
      [{ ...song, kind: 'reading', key: '', title: '  ' }],
      [{ ...song, serviceIds: [] }],
      [{ ...song, serviceIds: [late.id, late.id] }],
      [{ ...song, placement: 'opening' }],
      [{ ...song, placement: null }],
      [{ ...song, placement: 'response', section: 'before' }],
      [{ ...song, placement: 'closing', section: 'after', kind: 'placeholder', key: '' }],
      [{ ...baptism, placement: 'closing' }],
      [{ ...baptism, placement: 'response', kind: 'reading' }],
      [{ ...baptism, placement: 'closing', kind: 'heading', duration: 0 }],
      [{ ...song, churchId: 'other' }],
      [{ ...song, libraryId: crypto.randomUUID() }],
      [{ ...song, revisionId: 'unknown' }],
      [{ ...song, revisionId: crypto.randomUUID(), key: 'H' }],
      [{ ...song, revisionId: crypto.randomUUID(), chart: 'Copied chart' }],
      [{ ...song, revisionId: crypto.randomUUID(), capo: 2 }],
      [{ ...baptism, revisionId: crypto.randomUUID() }],
    ].map((items) => ({ items })),
  )('rejects invalid items in case %#', ({ items }) => {
    expect(
      plannerChangeSchema.safeParse({ ...change, order: { ...order, items } }).success,
    ).toBeFalsy();
  });
});
