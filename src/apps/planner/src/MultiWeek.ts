import type {
  MediaPin,
  OrderItem,
  OverviewRole,
  OverviewService,
  OverviewSong,
  OverviewView,
  Period,
  PlanTime,
  Position,
  Recurrence,
  RotationRole,
  ServiceOrder,
  TeamPosition,
} from './contracts';
import { attachmentLimit } from './contracts/Media';
import { includesService, maxItems, orderedItems, validOrderScope } from './Order';
import { dateAtOffset, dayOffset } from './Schedule';
import { appliesToService, positionGroup, serviceScope } from './Volunteers';

export const overviewPageSize = 12;

export function filteredPlans<T extends { series?: string; season?: string }>(
  plans: T[],
  view?: OverviewView,
) {
  return plans.filter(
    (plan) =>
      (!view?.series || plan.series === view.series) &&
      (!view?.season || plan.season === view.season),
  );
}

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
  return service.keyed === service.songs ? 'ready' : 'missing_keys';
}

// Each defined position counts once, even after its duty ends.
export function roleCoverage(roles: Pick<TeamPosition, 'status'>[]) {
  return {
    required: roles.length,
    accepted: roles.filter((role) => role.status === 'accepted').length,
  };
}

export type SummaryItem = Pick<
  OrderItem,
  'id' | 'title' | 'kind' | 'section' | 'key' | 'serviceIds'
> & {
  placement?: OrderItem['placement'] | null;
  pinned?: boolean;
};

export function overviewMusic(items: SummaryItem[]) {
  return items.flatMap<OverviewSong>(({ id, kind, title, section, key, placement, serviceIds }) =>
    kind === 'song' || kind === 'placeholder'
      ? [{ id, kind, title, section, key, serviceIds, ...(placement && { placement }) }]
      : [],
  );
}

export function serviceSummary(options: {
  slot: Pick<PlanTime, 'id' | 'time'>;
  items: SummaryItem[];
  music: boolean;
  positions?: OverviewRole[];
}): OverviewService {
  const { slot, items, music, positions } = options;
  const included = items.filter((item) => includesService(item, slot.id));
  const opening = included.find(
    (item) => item.section === 'during' && (item.kind === 'song' || item.kind === 'placeholder'),
  );
  const songs = included.filter((item) => item.kind === 'song');
  const roles = positions?.filter((row) => appliesToService(row, slot.id));
  return {
    serviceId: slot.id,
    time: slot.time,
    openingId: opening?.id,
    reading: included
      .filter((item) => item.kind === 'reading')
      .map((item) => item.title)
      .join(' · '),
    songs: songs.length,
    keyed: songs.filter((song) => song.key).length,
    missing: included.filter((item) => item.kind === 'placeholder').length,
    ...(music && { pinned: songs.filter((song) => song.pinned).length }),
    ...(roles && { roles, coverage: roleCoverage(roles) }),
  };
}

export function rotationScope(
  row: Position,
  times: Pick<PlanTime, 'id' | 'time' | 'dayOffset'>[],
): Pick<RotationRole, 'time' | 'starts'> {
  const ids = serviceScope(row);
  if (!ids) {
    return { time: null };
  }
  const starts = times
    .filter((slot) => ids.includes(slot.id))
    .map((slot) => ({ time: slot.time, dayOffset: slot.dayOffset }));
  const [first] = starts;
  return starts.length === 1 && first?.dayOffset === 0
    ? { time: first.time }
    : { time: null, starts };
}

type Schedule = {
  media?: MediaPin[];
  times: PlanTime[];
  timezone: string;
  positions: Position[];
  order: ServiceOrder;
};

function matchService(source: Schedule, destination: Schedule, id: string): string | undefined {
  const slot = source.times.find((time) => time.id === id && time.kind === 'service');
  if (!slot || source.timezone !== destination.timezone) {
    return undefined;
  }
  return destination.times.find(
    (time) =>
      time.kind === 'service' && time.time === slot.time && time.dayOffset === slot.dayOffset,
  )?.id;
}

function matchPosition(source: Schedule, destination: Schedule, id: string): string | undefined {
  const row = source.positions.find((entry) => entry.id === id);
  if (!row) {
    return undefined;
  }
  const ids = serviceScope(row)?.map((start) => matchService(source, destination, start));
  function matchesScope(entry: Position) {
    const target = serviceScope(entry);
    return ids
      ? target?.length === ids.length && ids.every((start) => start && target.includes(start))
      : target === null;
  }
  const group = positionGroup(row.group);
  const matches = destination.positions.filter(
    (entry) =>
      matchesScope(entry) &&
      (row.teamId
        ? entry.teamId === row.teamId &&
          entry.teamPositionId === row.teamPositionId &&
          entry.seat === row.seat
        : !entry.teamId && entry.name === row.name && positionGroup(entry.group) === group),
  );
  return matches.length === 1 ? matches[0]?.id : undefined;
}

// Append within sections. Any unmappable reference fails the entire selection.
export function appendSelection(source: Schedule, destination: Schedule) {
  const items = [...destination.order.items];
  const media = [...(destination.media ?? [])];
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
    const itemId = crypto.randomUUID();
    for (const pin of source.media ?? []) {
      if (pin.itemId !== item.id) {
        continue;
      }
      const audience = pin.positionId && matchPosition(source, destination, pin.positionId);
      if ((pin.positionId && !audience) || media.length >= attachmentLimit) {
        return null;
      }
      media.push({ ...pin, itemId, positionId: audience });
    }
    items.push({
      ...item,
      id: itemId,
      positionId,
      leader: positionId ? '' : item.leader,
      serviceIds: item.serviceIds ? serviceIds : null,
    });
  }
  const order = { ...destination.order, items: orderedItems(items) };
  return validOrderScope(order, destination.times) ? { ...order, media } : null;
}
