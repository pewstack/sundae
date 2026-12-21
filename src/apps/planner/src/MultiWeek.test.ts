import { describe, expect, it } from 'vitest';
import type { Recurrence, PlanTime } from './contracts';
import {
  musicReadiness,
  movePeriod,
  recurrenceDates,
  serviceSummary,
  appendSelection,
} from './MultiWeek';
import { newItem } from './Order';

describe(recurrenceDates, () => {
  const rule: Recurrence = {
    type: 'repeat',
    first: '2030-03-03',
    weeks: 2,
    serviceTypeId: 'worship',
    series: '',
    season: '',
    end: { count: 3 },
  };

  it('includes the last local day across a clock change', () => {
    expect(recurrenceDates(rule)).toStrictEqual(['2030-03-03', '2030-03-17', '2030-03-31']);
    expect(recurrenceDates({ ...rule, end: { until: '2030-03-17' } })).toStrictEqual([
      '2030-03-03',
      '2030-03-17',
    ]);
  });

  it('rejects reversed and unbounded periods without truncation', () => {
    expect(recurrenceDates({ ...rule, end: { until: '2030-03-02' } })).toStrictEqual([]);
    expect(recurrenceDates({ ...rule, end: { count: 52 } })).toStrictEqual([]);
  });

  it('moves an inclusive period across leap day', () => {
    expect(movePeriod({ from: '2028-03-01', to: '2028-03-07' }, -1)).toStrictEqual({
      from: '2028-02-23',
      to: '2028-02-29',
    });
  });
});

const slot: PlanTime = { id: 'early', kind: 'service', time: '09:00', dayOffset: 0, label: '' };
const song = { ...newItem(), kind: 'song' as const, title: 'Light', key: 'G', revisionId: 'pin' };

describe(musicReadiness, () => {
  it.each([
    { songs: 0, missing: 0, keyed: 0, status: 'incomplete' },
    { songs: 1, missing: 1, keyed: 1, status: 'incomplete' },
    { songs: 2, missing: 0, keyed: 1, status: 'draft' },
    { songs: 2, missing: 0, keyed: 2, status: 'ready' },
  ])('reports $status for $songs songs with $keyed keys and $missing gaps', (service) => {
    expect(musicReadiness(service)).toBe(service.status);
  });

  it('preserves a missing opener and hides chart counts without Songs', () => {
    const summary = serviceSummary({
      slot,
      items: [
        { ...song, serviceIds: ['late'] },
        { ...newItem(), kind: 'placeholder' },
        song,
        { ...newItem(), kind: 'reading', title: 'Psalm 23' },
      ],
      scripture: 'John 3',
      music: false,
    });
    expect(summary).toMatchObject({
      opening: '',
      songs: 1,
      keyed: 1,
      missing: 1,
      reading: 'Psalm 23',
    });
    expect(summary.pinned).toBeUndefined();
  });
});

describe(appendSelection, () => {
  const role = { id: 'piano', name: 'Piano', serviceId: 'early' };
  const source = {
    timezone: 'UTC',
    times: [slot],
    positions: [role],
    order: {
      targetMinutes: null,
      items: [{ ...song, positionId: role.id, serviceIds: ['early'] }],
    },
  };

  it('rejects ambiguous positions, missing clocks and different zones', () => {
    expect(
      appendSelection(source, { ...source, positions: [role, { ...role, id: 'other' }] }),
    ).toBeNull();
    expect(appendSelection(source, { ...source, times: [{ ...slot, time: '11:00' }] })).toBeNull();
    expect(appendSelection(source, { ...source, timezone: 'Europe/Paris' })).toBeNull();
  });
});
