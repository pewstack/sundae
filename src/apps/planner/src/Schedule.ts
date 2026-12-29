import type { PlanTime } from './contracts';

const day = 86_400_000;

export const maxTimes = 48;
export const maxDayOffset = 366;

// UTC is just a calendar here. Local days can be shorter or longer than 24 hours.
export function dateAtOffset(date: string, offset: number) {
  const instant = Date.parse(date) + offset * day;
  return Number.isFinite(instant) ? new Date(instant).toISOString().slice(0, 10) : '';
}

export function dayOffset(date: string, other: string) {
  return (Date.parse(other) - Date.parse(date)) / day;
}

export function localDate(timezone: string, instant = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(instant);
}

export function chronological(times: PlanTime[]) {
  return times.toSorted((a, b) => a.dayOffset - b.dayOffset || a.time.localeCompare(b.time));
}

export function validTimes(times: PlanTime[]) {
  const services = times.filter((item) => item.kind === 'service');
  return (
    services.some((item) => item.dayOffset === 0) &&
    services.every((item) => item.optIn === undefined) &&
    new Set(services.map((item) => `${item.dayOffset}/${item.time}`)).size === services.length &&
    new Set(times.map((item) => item.id)).size === times.length
  );
}

export function slotClock(slot: Pick<PlanTime, 'time' | 'dayOffset'>, date?: string) {
  if (!slot.dayOffset) {
    return slot.time;
  }
  const label = date
    ? dateAtOffset(date, slot.dayOffset)
    : `${slot.dayOffset > 0 ? '+' : ''}${slot.dayOffset}`;
  return `${label} · ${slot.time}`;
}

export function slotMinutes(slot: Pick<PlanTime, 'kind' | 'minutes'>) {
  return slot.minutes ?? (slot.kind === 'arrival' ? 15 : 60);
}
