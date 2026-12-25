import type { PlanTime, Position, ServiceOrder } from './contracts';
import { localDate } from './Schedule';

export function positionGroup(group: Position['group']) {
  const label = group?.trim() ?? '';
  return label.length ? label : null;
}

export function appliesToService(position: Position, serviceId?: string) {
  return !serviceId || position.serviceId === null || position.serviceId === serviceId;
}

export function slotMinutes(slot: Pick<PlanTime, 'kind' | 'minutes'>) {
  return slot.minutes ?? (slot.kind === 'arrival' ? 15 : 60);
}

export function dutyTimes(times: PlanTime[], serviceId: string | null) {
  return times.filter((slot) => !serviceId || slot.kind !== 'service' || slot.id === serviceId);
}

type Interval = { start: number; end: number };
type DutyInterval = Interval & { sharedSlotId: string | null };
type ScheduledDuty = { planId: string; intervals: DutyInterval[] };

export function remainingDuty(options: {
  times: PlanTime[];
  starts: Record<string, number>;
  serviceId: string | null;
  now: number;
}) {
  const times: PlanTime[] = [];
  const intervals: DutyInterval[] = [];
  for (const slot of dutyTimes(options.times, options.serviceId)) {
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

export function validLeaders(order: ServiceOrder, positions: Position[]) {
  return order.items.every((item) => {
    if (!item.positionId) {
      return true;
    }
    const position = positions.find((row) => row.id === item.positionId);
    return (
      position &&
      (!position.serviceId ||
        (item.serviceIds?.length === 1 && item.serviceIds[0] === position.serviceId))
    );
  });
}

export function teamLink(row: Pick<Position, 'teamId' | 'teamPositionId' | 'seat'>) {
  const { teamId, teamPositionId, seat } = row;
  return teamId && teamPositionId && seat ? { teamId, teamPositionId, seat } : {};
}
