import type {
  DutyScope,
  OrderItem,
  PlanTime,
  Position,
  TeamCalls,
  TeamPosition,
} from './contracts';
import { localDate } from './Schedule';

export function positionGroup(group: Position['group']) {
  const label = group?.trim() ?? '';
  return label.length ? label : null;
}

export function serviceScope(row: DutyScope) {
  return row.serviceIds ?? (row.serviceId ? [row.serviceId] : null);
}

export function sameServices(a: DutyScope, b: DutyScope) {
  const ids = serviceScope(a);
  const other = serviceScope(b);
  return ids === null
    ? other === null
    : ids.length === other?.length && ids.every((id) => other.includes(id));
}

export function appliesToService(position: DutyScope, serviceId?: string) {
  return !serviceId || (serviceScope(position)?.includes(serviceId) ?? true);
}

export function coversServices(position: DutyScope, ids: string[] | null) {
  return (
    serviceScope(position) === null || Boolean(ids?.every((id) => appliesToService(position, id)))
  );
}

type Duties = DutyScope & Pick<TeamPosition, 'teamId' | 'attendance'> & { teamCalls?: TeamCalls };

export function attendsCall(row: Duties, slot: Pick<PlanTime, 'id' | 'optIn'>) {
  const team = row.teamId ? row.teamCalls?.[row.teamId] : undefined;
  return row.attendance?.[slot.id] ?? row.calls?.[slot.id] ?? team?.[slot.id] ?? !slot.optIn;
}

export function attendsTime(row: Duties, slot?: PlanTime) {
  return (
    !slot || (slot.kind === 'service' ? appliesToService(row, slot.id) : attendsCall(row, slot))
  );
}

export function validDuties(row: Duties, times: PlanTime[]) {
  const services = new Set(times.filter((slot) => slot.kind === 'service').map((slot) => slot.id));
  const calls = new Set(times.filter((slot) => slot.kind !== 'service').map((slot) => slot.id));
  return (
    !(row.serviceId && row.serviceIds) &&
    (serviceScope(row) ?? []).every((id) => services.has(id)) &&
    Object.keys({ ...row.calls, ...row.attendance }).every((id) => calls.has(id))
  );
}

export function slotMinutes(slot: Pick<PlanTime, 'kind' | 'minutes'>) {
  return slot.minutes ?? (slot.kind === 'arrival' ? 15 : 60);
}

export function dutyTimes(times: PlanTime[], row: Duties) {
  return times.filter((slot) => attendsTime(row, slot));
}

type Interval = { start: number; end: number };
type DutyInterval = Interval & { sharedSlotId: string | null };
type ScheduledDuty = { planId: string; intervals: DutyInterval[] };

type Schedule = {
  times: PlanTime[];
  starts: Record<string, number>;
  now: number;
};

export function remainingTimes(options: Schedule) {
  const times: PlanTime[] = [];
  const intervals: DutyInterval[] = [];
  for (const slot of options.times) {
    const start = options.starts[slot.id];
    if (start === undefined) {
      continue;
    }
    const end = start + slotMinutes(slot) * 60_000;
    if (end > options.now) {
      times.push(slot);
      intervals.push({ start, end, sharedSlotId: slot.kind === 'service' ? null : slot.id });
    }
  }
  return { times, intervals };
}

// Only expose assigned clocks. Labels and the rest of the draft stay private.
export function personalTimes(times: PlanTime[], starts: Record<string, number>) {
  return times
    .flatMap(({ id, kind, dayOffset, time, minutes }) => {
      const start = starts[id];
      return start === undefined ? [] : [{ id, kind, dayOffset, time, minutes, start }];
    })
    .toSorted((a, b) => a.start - b.start);
}

export function remainingDuty(options: Duties & Schedule) {
  return remainingTimes({ ...options, times: dutyTimes(options.times, options) });
}

export function overlaps(left: ScheduledDuty, right: ScheduledDuty) {
  const samePlan = left.planId === right.planId;
  return left.intervals.some((a) =>
    right.intervals.some(
      (b) =>
        a.start < b.end &&
        b.start < a.end &&
        (!samePlan || a.sharedSlotId === null || a.sharedSlotId !== b.sharedSlotId),
    ),
  );
}

// Bucket by elapsed UTC days, including every day a rehearsal or service touches.
function dutyDays(duty: ScheduledDuty) {
  const days = new Set<number>();
  for (const { start, end } of duty.intervals) {
    const last = Math.floor((end - 1) / 86_400_000);
    for (let day = Math.floor(start / 86_400_000); day <= last; day += 1) {
      days.add(day);
    }
  }
  return days;
}

export function indexOverlaps(duties: ScheduledDuty[]) {
  const byDay = new Map<number, ScheduledDuty[]>();
  for (const duty of duties) {
    for (const day of dutyDays(duty)) {
      const entries = byDay.get(day) ?? [];
      entries.push(duty);
      byDay.set(day, entries);
    }
  }
  return (duty: ScheduledDuty) => {
    for (const day of dutyDays(duty)) {
      if (byDay.get(day)?.some((other) => other !== duty && overlaps(duty, other))) {
        return true;
      }
    }
    return false;
  };
}

// An event ending at midnight leaves the next local day free.
export function unavailableDuring(options: {
  intervals: Interval[];
  dates: string[];
  timezone: string;
}) {
  return (
    options.dates.length > 0 &&
    options.intervals.some(({ start, end }) => {
      const first = localDate(options.timezone, new Date(start));
      const last = localDate(options.timezone, new Date(end - 1));
      return options.dates.some((date) => date >= first && date <= last);
    })
  );
}

export type LeaderOrder = { items: Pick<OrderItem, 'positionId' | 'serviceIds'>[] };

export function validLeaders(order: LeaderOrder, positions: Position[]) {
  return order.items.every((item) => {
    if (!item.positionId) {
      return true;
    }
    const position = positions.find((row) => row.id === item.positionId);
    return position && coversServices(position, item.serviceIds);
  });
}

export function dutyScopeError(options: {
  order: LeaderOrder;
  positions: Position[];
  next: Position;
  past?: DutyScope;
}) {
  const { order, positions, next, past } = options;
  if (past && positions.length >= 100) {
    return 'position_limit' as const;
  }
  if (
    next.teamId &&
    positions.some(
      (row) =>
        row.id !== next.id &&
        row.teamId === next.teamId &&
        row.teamPositionId === next.teamPositionId &&
        row.seat === next.seat &&
        (sameServices(row, next) || (past && sameServices(row, past))),
    )
  ) {
    return 'duplicate_ministry' as const;
  }
  if (
    !validLeaders(
      order,
      positions.map((row) => (row.id === next.id ? next : row)),
    )
  ) {
    return 'position_in_use' as const;
  }
  return null;
}

export function teamLink(row: Pick<Position, 'teamId' | 'teamPositionId' | 'seat'>) {
  const { teamId, teamPositionId, seat } = row;
  return teamId && teamPositionId && seat ? { teamId, teamPositionId, seat } : {};
}
