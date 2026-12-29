import { describe, expect, it } from 'vitest';
import type { PlanTime } from './contracts';
import { copySchedule, newItem } from './Order';
import { scheduleChangeSchema } from './validations';
import {
  dutyTimes,
  indexOverlaps,
  validDuties,
  overlaps,
  remainingDuty,
  unavailableDuring,
  validLeaders,
} from './Volunteers';

const service: PlanTime = {
  id: crypto.randomUUID(),
  dayOffset: 0,
  kind: 'service',
  time: '10:00',
  label: '',
};
const second = { ...service, id: crypto.randomUUID(), time: '11:00' };
const rehearsal: PlanTime = {
  ...service,
  id: crypto.randomUUID(),
  kind: 'rehearsal',
  dayOffset: -1,
  time: '19:00',
  minutes: 90,
};
const position = { id: crypto.randomUUID(), serviceId: second.id, name: 'Piano' };
const times = [rehearsal, service, second];
const starts = { [service.id]: 0, [second.id]: 3_600_000, [rehearsal.id]: -54_000_000 };

describe(dutyTimes, () => {
  const setup: PlanTime = { ...rehearsal, id: crypto.randomUUID(), kind: 'setup', optIn: true };
  const later = { ...service, id: crypto.randomUUID(), dayOffset: 1 };
  const schedule = [setup, ...times, later];
  const role = { ...position, serviceId: null, serviceIds: [service.id, later.id], teamId: 'band' };

  it('resolves personal exceptions before position, team and plan defaults', () => {
    const teamCalls = { band: { [setup.id]: true, [rehearsal.id]: false } };

    expect(dutyTimes(schedule, role)).toStrictEqual([rehearsal, service, later]);

    const team = { ...role, teamCalls };

    expect(dutyTimes(schedule, team)).toStrictEqual([setup, service, later]);

    const seat = { ...team, calls: { [setup.id]: false } };

    expect(dutyTimes(schedule, seat)).toStrictEqual([service, later]);

    const assigned = { ...seat, attendance: { [setup.id]: true, [rehearsal.id]: true } };

    expect(dutyTimes(schedule, assigned)).toStrictEqual([setup, rehearsal, service, later]);
  });

  it('rejects removed times and service IDs in call rules', () => {
    const assigned = { ...role, calls: { [setup.id]: true } };

    expect(validDuties(assigned, times)).toBeFalsy();
    expect(validDuties(assigned, schedule)).toBeTruthy();
    expect(validDuties({ ...assigned, calls: { [service.id]: false } }, schedule)).toBeFalsy();
  });

  it('remaps shared defaults and linked subsets without copying personal exceptions', () => {
    const seat = { ...role, calls: { [setup.id]: true }, attendance: { [setup.id]: false } };
    const item = { ...newItem(), positionId: seat.id, serviceIds: [later.id] };
    const order = { items: [item], targetMinutes: null };
    const teamCalls = { band: { [rehearsal.id]: false } };
    const copy = copySchedule({ times: schedule, positions: [seat], order, teamCalls });

    expect(validLeaders(copy.order, copy.positions)).toBeTruthy();
    expect(copy.positions[0]).not.toHaveProperty('attendance');
    expect(copy.positions[0]?.serviceIds).toStrictEqual([copy.times[2]?.id, copy.times[4]?.id]);
    expect(copy.positions[0]?.calls).toStrictEqual({ [copy.times[0]?.id ?? '']: true });
    expect(copy.teamCalls.band).toStrictEqual({ [copy.times[1]?.id ?? '']: false });
  });
});

describe(remainingDuty, () => {
  it('includes the rehearsal and only the assigned service', () => {
    const { intervals: slots } = remainingDuty({
      times,
      starts,
      serviceId: second.id,
      now: -54_000_000,
    });

    expect(slots).toStrictEqual([
      { start: -54_000_000, end: -48_600_000, sharedSlotId: rehearsal.id },
      { start: 3_600_000, end: 7_200_000, sharedSlotId: null },
    ]);
  });

  it('keeps ongoing intervals until their exact end and excludes unrelated services', () => {
    const duty = { times, starts, serviceId: service.id };

    expect(remainingDuty({ ...duty, now: -48_600_000 }).times).toStrictEqual([service]);
    expect(remainingDuty({ ...duty, now: 3_599_999 }).times).toStrictEqual([service]);
    expect(remainingDuty({ ...duty, now: 3_600_000 }).times).toStrictEqual([]);
    expect(remainingDuty({ ...duty, serviceId: null, now: 3_600_000 }).times).toStrictEqual([
      second,
    ]);
  });

  it('uses the service zone and excludes an exact midnight finish', () => {
    const start = Date.parse('2030-03-10T04:30:00Z');
    const end = Date.parse('2030-03-10T05:00:00Z');
    const day = { timezone: 'America/New_York', dates: ['2030-03-10'] };

    expect(unavailableDuring({ ...day, intervals: [{ start, end }] })).toBeFalsy();
    expect(unavailableDuring({ ...day, intervals: [{ start, end: end + 1 }] })).toBeTruthy();
  });
});

describe(overlaps, () => {
  const planId = crypto.randomUUID();
  const schedule = { times, starts, now: -54_000_000 };
  const early = { planId, ...remainingDuty({ ...schedule, serviceId: service.id }) };
  const late = { planId, ...remainingDuty({ ...schedule, serviceId: second.id }) };

  it('ignores a shared rehearsal only within the same plan', () => {
    expect(overlaps(early, late)).toBeFalsy();
    expect(overlaps(early, { ...late, planId: crypto.randomUUID() })).toBeTruthy();
  });

  it('flags the same service and overlapping services despite a shared rehearsal', () => {
    const all = remainingDuty({ ...schedule, serviceId: null });
    const longer = times.map((slot) => (slot.id === service.id ? { ...slot, minutes: 61 } : slot));
    const extended = remainingDuty({ ...schedule, times: longer, serviceId: service.id });

    expect(overlaps(early, { planId, ...all })).toBeTruthy();
    expect(overlaps({ planId, ...extended }, late)).toBeTruthy();
  });

  it('flags distinct overlapping rehearsals on the same plan', () => {
    const other = { ...rehearsal, id: crypto.randomUUID() };
    const both = {
      ...schedule,
      times: [...times, other],
      starts: { ...starts, [other.id]: -49_000_000 },
    };
    const first = remainingDuty({ ...both, serviceId: service.id });
    const last = remainingDuty({ ...both, serviceId: second.id });

    expect(overlaps({ planId, ...first }, { planId, ...last })).toBeTruthy();
  });
});

describe(indexOverlaps, () => {
  const day = 86_400_000;

  it('avoids rescanning unrelated duties across a populated year', () => {
    let reads = 0;
    const duties = Array.from({ length: 365 }, (_, index) => {
      const start = index * day;
      const intervals = [{ start, end: start + 3_600_000, sharedSlotId: null }];
      return {
        planId: String(index),
        get intervals() {
          reads += 1;
          return intervals;
        },
      };
    });
    const hasOverlap = indexOverlaps(duties);

    expect(duties.some(hasOverlap)).toBeFalsy();
    expect(reads).toBeLessThanOrEqual(2 * duties.length);
  });

  it('finds conflicts across UTC midnight and excludes an exact finish', () => {
    const overnight = {
      planId: 'first',
      intervals: [{ start: day - 60_000, end: day + 60_000, sharedSlotId: null }],
    };
    const hasOverlap = indexOverlaps([overnight]);
    const overlapsAt = (start: number) =>
      hasOverlap({
        planId: 'second',
        intervals: [{ start, end: start + 60_000, sharedSlotId: null }],
      });

    expect(overlapsAt(day)).toBeTruthy();
    expect(overlapsAt(day + 60_000)).toBeFalsy();
  });
});

describe(validLeaders, () => {
  const item = { ...newItem(), positionId: position.id, leader: 'Sam', serviceIds: [second.id] };
  const order = { items: [item], targetMinutes: null };

  it('keeps linked positions within their service when copying a plan', () => {
    const copy = copySchedule({ times, order, positions: [position] });

    expect(copy.positions[0]?.serviceId).toBe(copy.times[2]?.id);
    expect(copy.positions[0]?.id).not.toBe(position.id);
    expect(copy.order.items[0]?.leader).toBe('');
    expect(validLeaders(copy.order, copy.positions)).toBeTruthy();
    expect(validLeaders(order, copy.positions)).toBeFalsy();
  });

  it('copies grouped and legacy requirements without assignment or request data', () => {
    const assigned = {
      ...position,
      group: 'Worship',
      userId: 'sam',
      membership: 'member',
      status: 'accepted',
      requestId: 'request',
      respondedAt: new Date(),
    };
    const legacy = { ...position, id: 'legacy', serviceId: null };
    const copy = copySchedule({ times, order, positions: [assigned, legacy] });

    expect(copy.positions).toStrictEqual([
      {
        id: copy.order.items[0]?.positionId,
        name: 'Piano',
        group: 'Worship',
        serviceId: copy.times[2]?.id,
      },
      { id: expect.any(String), name: 'Piano', group: null, serviceId: null },
    ]);
    expect(copy.positions[1]?.id).not.toBe(legacy.id);
  });

  it('rejects leaders who do not cover every chosen time', () => {
    expect(
      validLeaders({ ...order, items: [{ ...item, serviceIds: null }] }, [position]),
    ).toBeFalsy();
  });
});

describe('Schedule changes', () => {
  it('rejects forged identities, transport fields and invalid calendar dates', () => {
    const target = { id: crypto.randomUUID(), version: 1, positionId: position.id };

    expect(
      scheduleChangeSchema.safeParse({ ...target, type: 'request', to: 'someone@example.org' })
        .success,
    ).toBeFalsy();
    expect(
      scheduleChangeSchema.safeParse({
        type: 'respond',
        id: target.id,
        requestId: crypto.randomUUID(),
        userId: 'other',
        response: 'accepted',
      }).success,
    ).toBeFalsy();
    expect(
      scheduleChangeSchema.safeParse({
        type: 'availability',
        date: '2030-02-29',
        unavailable: true,
      }).success,
    ).toBeFalsy();
  });
});
