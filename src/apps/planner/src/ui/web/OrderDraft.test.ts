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

  function recover(options: {
    original: OrderItem;
    local: OrderItem;
    latest: OrderItem;
    music?: boolean;
  }) {
    const draft = { ...itemDraft(1, options.original), item: options.local };
    const order = { items: [options.latest], targetMinutes: null };
    const plan = { order, version: 2, times: [service, { ...service, id: 'late', time: '11:00' }] };
    const result = reapply(draft, { plan, leaders: [position], music: options.music ?? false });
    if (result.type !== 'item') {
      throw new TypeError('Expected an item draft');
    }

    expect(validLeaders({ ...order, items: [result.item] }, [position])).toBeTruthy();

    return result;
  }

  it('keeps a concurrent title correction when changing an item to a reading', () => {
    const original = { ...newItem(), title: 'Psalm 23' };
    const local: OrderItem = { ...original, kind: 'reading' };
    const latest = { ...original, title: 'Psalm 24' };

    expect(recover({ original, local, latest }).item).toMatchObject({ ...latest, kind: 'reading' });
  });

  it('keeps a concurrent change to a reading when correcting the title', () => {
    const original = { ...newItem(), title: 'Psalm 23' };
    const local = { ...original, title: 'Psalm 24' };
    const latest: OrderItem = { ...original, kind: 'reading' };

    expect(recover({ original, local, latest }).item).toMatchObject({ ...local, kind: 'reading' });
  });

  const pinned: OrderItem = {
    ...newItem(),
    kind: 'song',
    title: 'Light',
    key: 'G',
    revisionId: 'first',
  };
  const changedKey = { ...pinned, key: 'D', cue: 'Start softly' };
  const newChart = { ...pinned, title: 'Morning', key: 'Am', revisionId: 'second' };

  it('keeps a concurrently attached chart when editing a manual song without Songs access', () => {
    const original = { ...pinned, revisionId: undefined };
    const local = { ...original, key: 'D', cue: 'Start softly' };
    const result = recover({ original, local, latest: newChart });

    expect(result.item).toMatchObject({ ...newChart, cue: local.cue });
  });

  it('keeps an intentional unlink when another editor changes the chart', () => {
    const local = { ...changedKey, revisionId: undefined };

    expect(recover({ original: pinned, local, latest: newChart }).item).toMatchObject(local);
  });

  it('keeps the latest chart and key without Songs access when the pin changes', () => {
    const result = recover({ original: pinned, local: changedKey, latest: newChart });

    expect(result.initial).toStrictEqual(newChart);
    expect(result.item).toMatchObject({ ...newChart, cue: changedKey.cue });
  });

  it('keeps the local key without Songs access when the pin stays the same', () => {
    const latest = { ...pinned, notes: 'Repeat' };

    expect(recover({ original: pinned, local: changedKey, latest }).item).toMatchObject({
      ...changedKey,
      notes: latest.notes,
    });
  });

  it('keeps the local key with its original chart when the editor has Songs access', () => {
    const result = recover({ original: pinned, local: changedKey, latest: newChart, music: true });

    expect(result.item).toMatchObject(changedKey);
  });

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
