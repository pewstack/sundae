import { describe, expect, it } from 'vitest';
import type { OrderItem, PlanTime } from '../../contracts';
import { newItem } from '../../Order';
import { validLeaders } from '../../Volunteers';
import { dirtyDraft, itemDraft, reapply } from './OrderDraft';

describe(reapply, () => {
  const service: PlanTime = {
    id: 'early',
    kind: 'service',
    time: '09:00',
    dayOffset: 0,
    label: '',
  };
  const position = { id: 'piano', serviceId: service.id, name: 'Piano', leader: 'Jo' };
  const link = { positionId: position.id, leader: position.leader };

  function recover(options: { original: OrderItem; local: OrderItem; latest: OrderItem }) {
    const draft = { ...itemDraft(1, options.original), item: options.local };
    const order = { items: [options.latest], targetMinutes: null };
    const plan = { order, version: 2, times: [service, { ...service, id: 'late', time: '11:00' }] };
    const result = reapply(draft, { plan, leaders: [position], music: false });
    if (result.type !== 'item') {
      throw new TypeError('Expected an item draft');
    }
    expect(validLeaders({ ...order, items: [result.item] }, [position])).toBeTruthy();
    return result;
  }

  it('keeps a concurrently linked leader when filling a placeholder', () => {
    const original: OrderItem = { ...newItem(), kind: 'placeholder', placement: 'closing' };
    const local: OrderItem = { ...original, kind: 'song', title: 'Light', key: 'G' };
    const latest = { ...original, ...link, serviceIds: [service.id] };
    expect(recover({ original, local, latest }).item).toMatchObject({
      ...local,
      ...link,
      serviceIds: [service.id],
    });
  });

  it('keeps a newly selected position scoped to its service after a concurrent expansion', () => {
    const original = { ...newItem(), title: 'Welcome', serviceIds: [service.id] };
    const local = { ...original, ...link };
    const latest = { ...original, serviceIds: null, notes: 'Open the doors' };
    expect(recover({ original, local, latest }).item).toMatchObject({
      ...local,
      notes: latest.notes,
    });
  });

  it('unlinks a concurrent position that conflicts with the locally selected service', () => {
    const original = { ...newItem(), title: 'Welcome' };
    const local = { ...original, serviceIds: ['late'] };
    const latest = { ...original, ...link, serviceIds: [service.id] };
    const result = recover({ original, local, latest });
    expect(result.item).toMatchObject({ serviceIds: ['late'], positionId: undefined, leader: '' });
    expect(dirtyDraft(result)).toBeTruthy();
  });

  it('keeps a concurrent position for the locally selected service', () => {
    const original = { ...newItem(), title: 'Welcome' };
    const local = { ...original, serviceIds: [service.id] };
    const latest = { ...local, ...link };
    expect(recover({ original, local, latest }).item).toMatchObject(latest);
  });
});
