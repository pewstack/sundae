import type {
  CallRules,
  MediaPin,
  TeamCalls,
  MusicPlacement,
  OrderItem,
  PlanTime,
  Position,
  ServiceOrder,
} from './contracts';
import { positionGroup, teamLink } from './Volunteers';

export const sections = ['before', 'during', 'after'] as const;
export const kinds = ['heading', 'general', 'reading', 'song', 'placeholder'] as const;
export const placements = ['response', 'closing'] as const;
export const maxItems = 200;

export function includesService(item: Pick<OrderItem, 'serviceIds'>, id: string) {
  return item.serviceIds === null || item.serviceIds.includes(id);
}

export function validPlacement(item: OrderItem) {
  return (
    item.placement === undefined ||
    (placements.includes(item.placement) &&
      item.section === 'during' &&
      (item.kind === 'song' || item.kind === 'placeholder'))
  );
}

// Report every affected service for the first placement to collide, in schedule order.
export function placementConflict(
  items: OrderItem[],
  times: PlanTime[],
): { placement: MusicPlacement; serviceIds: string[] } | undefined {
  const services = times.filter((slot) => slot.kind === 'service').map((slot) => slot.id);
  const used = { response: new Set<string>(), closing: new Set<string>() };
  const overlaps = new Set<string>();
  let first: MusicPlacement | undefined;
  for (const item of items) {
    const { placement } = item;
    if (!placement || (first && placement !== first)) {
      continue;
    }
    for (const id of services) {
      if (!includesService(item, id)) {
        continue;
      }
      if (used[placement].has(id)) {
        first = placement;
        overlaps.add(id);
      }
      used[placement].add(id);
    }
  }
  return first && { placement: first, serviceIds: services.filter((id) => overlaps.has(id)) };
}

export function validOrderScope(order: ServiceOrder, times: PlanTime[]) {
  const services = new Set(times.filter((slot) => slot.kind === 'service').map((slot) => slot.id));
  return (
    order.items.every(
      (item) =>
        validPlacement(item) &&
        (item.serviceIds === null ||
          (item.serviceIds.length > 0 && item.serviceIds.every((id) => services.has(id)))),
    ) && !placementConflict(order.items, times)
  );
}

// Keep explicit selections narrow when a service is removed. Never turn a baptism
// with no remaining service into one that runs at every service.
export function reconcileOrder(order: ServiceOrder, times: PlanTime[]) {
  const services = new Set(times.filter((time) => time.kind === 'service').map((time) => time.id));
  const items = order.items.map((item) => ({
    ...item,
    serviceIds: item.serviceIds?.filter((id) => services.has(id)) ?? null,
  }));
  return items.some((item) => item.serviceIds?.length === 0) ? null : { ...order, items };
}

function mediaTarget(ids: Map<string, string | undefined>, id: string) {
  const next = ids.get(id);
  if (!next) {
    throw new Error('Missing media target');
  }
  return next;
}

export function copySchedule(source: {
  media?: MediaPin[];
  times: PlanTime[];
  order: ServiceOrder;
  positions?: Position[];
  teamCalls?: TeamCalls;
}) {
  const ids = new Map<string, string>();
  const times = source.times.map((time) => {
    const id = crypto.randomUUID();
    ids.set(time.id, id);
    return { ...time, id };
  });
  function serviceId(id: string) {
    const replacement = ids.get(id);
    if (!replacement) {
      throw new Error('Missing service in source schedule');
    }
    return replacement;
  }
  function remapCalls(rules: CallRules) {
    return Object.fromEntries(Object.entries(rules).map(([id, value]) => [serviceId(id), value]));
  }
  const teamCalls = Object.fromEntries(
    Object.entries(source.teamCalls ?? {}).map(([teamId, rules]) => [teamId, remapCalls(rules)]),
  );
  const replacements = new Map<string, string>();
  const positions = (source.positions ?? []).map((row) => {
    const id = crypto.randomUUID();
    replacements.set(row.id, id);
    return {
      id,
      ...teamLink(row),
      name: row.name,
      group: positionGroup(row.group),
      ...(row.serviceIds && { serviceIds: row.serviceIds.map(serviceId) }),
      ...(row.calls && { calls: remapCalls(row.calls) }),
      serviceId: row.serviceId ? serviceId(row.serviceId) : null,
    };
  });
  const items = source.order.items.map((item) => ({
    ...item,
    ...(item.positionId ? { positionId: replacements.get(item.positionId), leader: '' } : {}),
    id: crypto.randomUUID(),
    serviceIds: item.serviceIds?.map(serviceId) ?? null,
  }));
  const itemIds = new Map(source.order.items.map((row, index) => [row.id, items[index]?.id]));
  const media = source.media?.map((pin) => ({
    ...pin,
    ...(pin.itemId && { itemId: mediaTarget(itemIds, pin.itemId) }),
    ...(pin.positionId && { positionId: mediaTarget(replacements, pin.positionId) }),
  }));
  return {
    times,
    positions,
    teamCalls,
    order: { ...source.order, items },
    ...(media && { media }),
  };
}

export function timeOrder(order: ServiceOrder, serviceId: string) {
  const included = order.items.filter((item) => includesService(item, serviceId));
  function length(section: OrderItem['section']) {
    return included.reduce((sum, item) => sum + (item.section === section ? item.duration : 0), 0);
  }
  const total = length('during');
  const offsets = new Map<string, number>();
  const cursor = { before: -length('before'), during: 0, after: total };
  for (const item of included) {
    offsets.set(item.id, cursor[item.section]);
    cursor[item.section] += item.duration;
  }
  const overrun = order.targetMinutes === null ? 0 : Math.max(0, total - order.targetMinutes * 60);
  return { offsets, total, overrun };
}

export function durationLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function parseDuration(value: string) {
  if (!/^\d{1,3}(?::[0-5]\d)?$/u.test(value)) {
    return null;
  }
  const [minutes, seconds = '0'] = value.split(':');
  return Number(minutes) * 60 + Number(seconds);
}

export function moveItem(items: OrderItem[], move: { from: string; to: string }) {
  const from = items.findIndex((item) => item.id === move.from);
  const to = items.findIndex((item) => item.id === move.to);
  const item = items[from];
  const target = items[to];
  if (!item || !target || from === to || item.section !== target.section) {
    return items;
  }
  return items.toSpliced(from, 1).toSpliced(to, 0, item);
}

export function newItem(): OrderItem {
  return {
    id: crypto.randomUUID(),
    kind: 'general',
    section: 'during',
    title: '',
    key: '',
    duration: 0,
    serviceIds: null,
    leader: '',
    cue: '',
    notes: '',
    music: '',
    technical: '',
  };
}

export function orderedItems<Item extends Pick<OrderItem, 'section'>>(items: Item[]) {
  return sections.flatMap((section) => items.filter((item) => item.section === section));
}

export function revisionIds(order: ServiceOrder) {
  return order.items.flatMap((item) => (item.revisionId ? [item.revisionId] : []));
}

export function safeResource(value: string) {
  if (
    !/^https:\/\/[^/]/iu.test(value) ||
    /[\s\\\p{Cc}\p{Cf}]/u.test(value) ||
    !URL.canParse(value)
  ) {
    return false;
  }
  const link = new URL(value);
  return (
    !/^https:\/\/[^/?#]*@/iu.test(value) &&
    /\.[a-z][a-z0-9-]*$/iu.test(link.hostname) &&
    !link.hostname.endsWith('.localhost')
  );
}

export function withoutChartDetails(item: OrderItem): OrderItem {
  const { sequence: _sequence, resource: _resource, recording: _recording, ...rest } = item;
  return rest;
}
