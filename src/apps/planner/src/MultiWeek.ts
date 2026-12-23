import type {
  OrderItem,
  OverviewService,
  Period,
  PlanTime,
  Position,
  Recurrence,
  ServiceOrder,
} from './contracts';
import { includesService, maxItems, orderedItems } from './Order';
import { dateAtOffset, dayOffset } from './Schedule';
import { positionGroup } from './Volunteers';

export function periodLength(period: Period) {
  return dayOffset(period.from, period.to) + 1;
}

export function movePeriod(period: Period, direction: -1 | 1) {
  const offset = periodLength(period) * direction;
  return {
    ...period,
    from: dateAtOffset(period.from, offset),
    to: dateAtOffset(period.to, offset),
  };
}

export function recurrenceDates(input: Recurrence) {
  const step = input.weeks * 7;
  const count =
    'count' in input.end
      ? input.end.count
      : Math.floor(dayOffset(input.first, input.end.until) / step) + 1;
  if (count < 1 || count > 52 || (count - 1) * step > 365) {
    return [];
  }
  const dates = Array.from({ length: count }, (_, index) =>
    dateAtOffset(input.first, index * step),
  );
  return dates.every((day) => day.length === 10 && !day.startsWith('+')) ? dates : [];
}

export function musicReadiness(service: Pick<OverviewService, 'songs' | 'missing' | 'keyed'>) {
  if (!service.songs || service.missing) {
    return 'incomplete';
  }
  return service.keyed === service.songs ? 'ready' : 'draft';
}

export function serviceSummary(options: {
  slot: PlanTime;
  items: OrderItem[];
  scripture: string;
  music: boolean;
  positions?: { serviceId: string | null; accepted: boolean }[];
}): OverviewService {
  const { slot, items, scripture, music, positions } = options;
  const included = items.filter((item) => includesService(item, slot.id));
  const opening = included.find(
    (item) => item.section === 'during' && (item.kind === 'song' || item.kind === 'placeholder'),
  );
  const songs = included.filter((item) => item.kind === 'song');
  const required = positions?.filter((row) => !row.serviceId || row.serviceId === slot.id);
  return {
    serviceId: slot.id,
    time: slot.time,
    opening: opening?.kind === 'song' ? opening.title : '',
    reading:
      included
        .filter((item) => item.kind === 'reading')
        .map((item) => item.title)
        .join(' · ') || scripture,
    songs: songs.length,
    keyed: songs.filter((song) => song.key).length,
    missing: included.filter((item) => item.kind === 'placeholder').length,
    pinned: music ? songs.filter((song) => song.revisionId).length : undefined,
    coverage: required && {
      required: required.length,
      accepted: required.filter((row) => row.accepted).length,
    },
  };
}

type Schedule = { times: PlanTime[]; timezone: string; positions: Position[]; order: ServiceOrder };

function matchService(source: Schedule, destination: Schedule, id: string): string | undefined {
  const slot = source.times.find((time) => time.id === id && time.kind === 'service');
  if (!slot || source.timezone !== destination.timezone) {
    return undefined;
  }
  return destination.times.find((time) => time.kind === 'service' && time.time === slot.time)?.id;
}

function matchPosition(source: Schedule, destination: Schedule, id: string): string | undefined {
  const row = source.positions.find((entry) => entry.id === id);
  if (!row) {
    return undefined;
  }
  const serviceId = row.serviceId ? matchService(source, destination, row.serviceId) : null;
  const group = positionGroup(row.group);
  const matches = destination.positions.filter(
    (entry) =>
      entry.name === row.name &&
      positionGroup(entry.group) === group &&
      entry.serviceId === serviceId,
  );
  return matches.length === 1 ? matches[0]?.id : undefined;
}

// Append within sections. Any unmappable reference fails the entire selection.
export function appendSelection(source: Schedule, destination: Schedule) {
  const items = [...destination.order.items];
  if (items.length + source.order.items.length > maxItems) {
    return null;
  }
  for (const item of source.order.items) {
    const positionId = item.positionId && matchPosition(source, destination, item.positionId);
    if (item.positionId && !positionId) {
      return null;
    }
    const serviceIds: string[] = [];
    for (const id of item.serviceIds ?? []) {
      const replacement = matchService(source, destination, id);
      if (!replacement) {
        return null;
      }
      serviceIds.push(replacement);
    }
    items.push({
      ...item,
      id: crypto.randomUUID(),
      positionId,
      leader: positionId ? '' : item.leader,
      serviceIds: item.serviceIds ? serviceIds : null,
    });
  }
  return { ...destination.order, items: orderedItems(items) };
}
