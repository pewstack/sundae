import { describe, expect, it } from 'vitest';
import type { OrderItem, OverviewRole, Recurrence, PlanTime } from './contracts';
import {
  musicReadiness,
  movePeriod,
  overviewMusic,
  recurrenceDates,
  roleCoverage,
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
    { songs: 2, missing: 0, keyed: 1, status: 'missing_keys' },
    { songs: 2, missing: 0, keyed: 2, status: 'ready' },
  ])('reports $status for $songs songs with $keyed keys and $missing gaps', (service) => {
    expect(musicReadiness(service)).toBe(service.status);
  });

  it('preserves a missing opener and hides chart counts without Songs', () => {
    const gap = { ...newItem(), kind: 'placeholder' } as const;
    const summary = serviceSummary({
      slot,
      items: [
        { ...song, serviceIds: ['late'] },
        gap,
        song,
        { ...newItem(), kind: 'reading', title: 'Psalm 23' },
      ],
      music: false,
    });

    expect(summary).toMatchObject({
      openingId: gap.id,
      songs: 1,
      keyed: 1,
      missing: 1,
      reading: 'Psalm 23',
    });
    expect(summary.pinned).toBeUndefined();
  });
});

describe(serviceSummary, () => {
  const late = { ...slot, id: 'late', time: '11:00' };
  const vacancy: OrderItem = { ...newItem(), kind: 'placeholder', serviceIds: [late.id] };
  const items: OrderItem[] = [
    { ...song, section: 'before', id: 'prelude' },
    vacancy,
    { ...song, title: 'Closing', memberId: 'private', sequence: [0] },
    { ...song, id: 'second', serviceIds: [late.id], placement: 'response', key: 'D' },
    { ...newItem(), id: 'closing', kind: 'placeholder', placement: 'closing' },
    { ...song, id: 'exit', section: 'after', key: '' },
  ];
  const options = {
    items: items.map((item) => ({ ...item, pinned: Boolean(item.revisionId) })),
    music: true,
  };

  it('projects the ordered music once with explicit scopes and no private details', () => {
    const light = { title: 'Light', kind: 'song', key: 'G', serviceIds: null };

    expect(overviewMusic(options.items)).toStrictEqual([
      { ...light, id: 'prelude', section: 'before' },
      {
        id: vacancy.id,
        title: '',
        section: 'during',
        kind: 'placeholder',
        key: '',
        serviceIds: [late.id],
      },
      { ...light, id: song.id, title: 'Closing', section: 'during' },
      {
        ...light,
        id: 'second',
        section: 'during',
        key: 'D',
        placement: 'response',
        serviceIds: [late.id],
      },
      {
        id: 'closing',
        title: '',
        section: 'during',
        kind: 'placeholder',
        key: '',
        placement: 'closing',
        serviceIds: null,
      },
      { ...light, id: 'exit', section: 'after', key: '' },
    ]);
  });

  it('references the applicable opening without repeating the music or its title', () => {
    const first = serviceSummary({ ...options, slot });

    expect(first).toStrictEqual({
      serviceId: slot.id,
      time: slot.time,
      openingId: song.id,
      songs: 3,
      keyed: 2,
      pinned: 3,
      missing: 1,
      reading: '',
    });
  });

  it('keeps an unfilled opening and an additional response at the later time', () => {
    const second = serviceSummary({ ...options, slot: late });

    expect(second).toMatchObject({ openingId: vacancy.id, songs: 4, missing: 2 });
  });

  it('counts shared roles once per plan and once per applicable service', () => {
    const shared = { name: 'Sound', group: 'Production', serviceId: null };
    const positions: OverviewRole[] = [
      { ...shared, id: 'a', status: 'accepted' },
      { ...shared, id: 'b', status: 'open' },
      { ...shared, id: 'c', serviceId: late.id, status: 'revoked' },
    ];

    expect(roleCoverage(positions)).toStrictEqual({ required: 3, accepted: 1 });
    expect(serviceSummary({ ...options, slot, positions })).toMatchObject({
      roles: positions.slice(0, 2),
      coverage: { required: 2, accepted: 1 },
    });
    expect(serviceSummary({ ...options, slot: late, positions })).toMatchObject({
      roles: positions,
      coverage: { required: 3, accepted: 1 },
    });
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

  it('links only the matching group, role and service in the destination', () => {
    const piano = { ...role, group: 'Worship' };
    const from = { ...source, positions: [piano] };
    const match = { ...piano, id: 'target', serviceId: 'morning' };
    const other = [
      { ...match, id: 'sound', name: 'Sound' },
      { ...match, id: 'production', group: 'Production' },
      { ...match, id: 'all', serviceId: null },
    ];
    const to = {
      ...source,
      times: [{ ...slot, id: 'morning' }],
      positions: other,
      order: { targetMinutes: null, items: [] },
    };

    expect(appendSelection(from, to)).toBeNull();

    const copy = appendSelection(from, { ...to, positions: [...other, match] });

    expect(copy?.items.at(-1)).toMatchObject({ positionId: match.id, serviceIds: ['morning'] });

    const duplicates = [match, { ...match, id: 'duplicate' }];

    expect(appendSelection(from, { ...to, positions: duplicates })).toBeNull();
  });

  it('matches linked seats by identity across renames and keeps labels separate', () => {
    const linked = { ...role, teamId: 'team', teamPositionId: 'keys', seat: 1 };
    const from = { ...source, positions: [linked] };
    const other = { ...linked, seat: 2 };
    const renamed = { ...linked, id: 'new', name: 'Keyboard', group: 'Band' };

    expect(appendSelection(from, source)).toBeNull();
    expect(appendSelection(source, from)).toBeNull();

    const copy = appendSelection(from, { ...source, positions: [other, role, renamed] });

    expect(copy?.items.at(-1)?.positionId).toBe(renamed.id);
  });

  it('rejects a placement collision after remapping matching clocks', () => {
    const closing: OrderItem = { ...song, placement: 'closing', serviceIds: [slot.id] };
    const from = { ...source, order: { ...source.order, items: [closing] } };
    const morning = { ...slot, id: 'morning' };
    const late = { ...slot, id: 'late', time: '11:00' };
    const other = { ...closing, id: 'other', serviceIds: [late.id] };
    const to = {
      ...source,
      times: [morning, late],
      order: { ...source.order, items: [other] },
    };
    const copy = appendSelection(from, to);

    expect(copy?.items.at(-1)).toMatchObject({ placement: 'closing', serviceIds: [morning.id] });

    const items = [{ ...other, serviceIds: [morning.id] }];

    expect(appendSelection(from, { ...to, order: { ...to.order, items } })).toBeNull();
  });

  it('matches a legacy position only to an ungrouped role', () => {
    const grouped = { ...role, id: 'grouped', group: 'Worship' };
    const ungrouped = { ...role, id: 'ungrouped', group: null };

    expect(appendSelection(source, { ...source, positions: [grouped] })).toBeNull();

    const copy = appendSelection(source, { ...source, positions: [grouped, ungrouped] });

    expect(copy?.items.at(-1)?.positionId).toBe(ungrouped.id);
  });

  it('rejects ambiguous positions, missing clocks and different zones', () => {
    expect(
      appendSelection(source, { ...source, positions: [role, { ...role, id: 'other' }] }),
    ).toBeNull();
    expect(appendSelection(source, { ...source, times: [{ ...slot, time: '11:00' }] })).toBeNull();
    expect(appendSelection(source, { ...source, timezone: 'Europe/Paris' })).toBeNull();
  });
});
