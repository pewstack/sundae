import { describe, expect, it } from 'vitest';
import type { OrderItem, PlanTime, ServiceOrder } from './contracts';
import {
  copySchedule,
  durationLabel,
  moveItem,
  orderedItems,
  parseDuration,
  reconcileOrder,
  timeOrder,
} from './Order';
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

  it.each(
    [
      [song, song],
      [{ ...song, duration: -1 }],
      [{ ...song, duration: 1.5 }],
      [{ ...song, kind: 'heading', key: '' }],
      [{ ...song, kind: 'reading', key: '', title: '  ' }],
      [{ ...song, serviceIds: [] }],
      [{ ...song, serviceIds: [late.id, late.id] }],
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
