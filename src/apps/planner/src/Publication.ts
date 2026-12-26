import type {
  DutyPublication,
  MediaPin,
  OrderItem,
  PlanDifference,
  PlanNote,
  PlanEdit,
  PlannerChange,
  PlannerSnapshot,
  PlanTime,
  ServiceOrder,
} from './contracts';
import { includesService, orderedItems } from './Order';

type Contents = PlanEdit & {
  extraNotes?: PlanNote[];
  media?: MediaPin[];
  order: ServiceOrder;
  serviceName: string;
  leaders?: Record<string, string>;
};

export function publicationReview(snapshot: PlannerSnapshot) {
  const { active, pendingChanges, types } = snapshot;
  if (!active || !pendingChanges || active.archived || active.cancelled) {
    return null;
  }
  const service = types.find((entry) => entry.id === active.serviceTypeId);
  if (!service) {
    return null;
  }
  return {
    type: 'publish' as const,
    id: active.id,
    version: active.version,
    serviceTypeVersion: service.version,
    reviewedLeaders: active.order.items
      .filter((item) => item.positionId ?? item.memberId)
      .map((item) => item.leader),
  };
}

export function matchesReview(
  review: ReturnType<typeof publicationReview>,
  change: Extract<PlannerChange, { type: 'publish' }>,
) {
  const { reviewedLeaders } = change;
  return (
    review !== null &&
    review.id === change.id &&
    review.version === change.version &&
    review.serviceTypeVersion === change.serviceTypeVersion &&
    Array.isArray(reviewedLeaders) &&
    review.reviewedLeaders.length === reviewedLeaders.length &&
    review.reviewedLeaders.every((leader, index) => leader === reviewedLeaders[index])
  );
}

function chartDetailsChanged(item: OrderItem, previous?: OrderItem) {
  return (
    item.sequence?.join(',') !== previous?.sequence?.join(',') ||
    item.recording !== previous?.recording ||
    item.resource !== previous?.resource
  );
}

// Compare unredacted appearances by ID so moving a song keeps its approved details.
export function requiresSongsToPublish(next: ServiceOrder, previous?: ServiceOrder) {
  const remaining = new Map(previous?.items.map((item) => [item.id, item]));
  for (const item of next.items) {
    if (chartDetailsChanged(item, remaining.get(item.id))) {
      return true;
    }
    remaining.delete(item.id);
  }
  return [...remaining.values()].some((item) => chartDetailsChanged(item));
}

function itemChanges(options: {
  item: OrderItem;
  previous?: OrderItem;
  position: number;
  leaderChanged: boolean;
}) {
  const { item, previous, position } = options;
  const ref = { position, title: item.title };
  const changes: PlanDifference[] = [];
  if (!previous) {
    changes.push({ kind: 'added', ...ref });
    return changes;
  }
  if (previous.key !== item.key) {
    changes.push({ kind: 'key_changed', ...ref, from: previous.key, to: item.key });
  }
  if (previous.revisionId !== item.revisionId) {
    changes.push({ kind: 'revised', ...ref });
  }
  const fields = [
    'kind',
    'section',
    'placement',
    'title',
    'leader',
    'duration',
    'cue',
    'notes',
    'music',
    'technical',
    'transition',
    'memberId',
  ] as const;
  if (
    options.leaderChanged ||
    fields.some((key) => previous[key] !== item[key]) ||
    chartDetailsChanged(item, previous) ||
    previous.serviceIds?.toSorted().join(',') !== item.serviceIds?.toSorted().join(',')
  ) {
    changes.push({ kind: 'updated', ...ref });
  }
  return changes;
}

export const publicationFields = [
  'date',
  'timezone',
  'title',
  'theme',
  'series',
  'season',
  'speaker',
  'worshipLeader',
  'venue',
  'scripture',
  'notes',
] as const;

function sharedNotes(source: Contents) {
  return JSON.stringify(source.extraNotes?.filter((note) => note.audience !== 'private') ?? []);
}

// Persist structured differences, so the member can read or share them in their own language.
export function planChanges(next: Contents, previous?: Contents): PlanDifference[] {
  if (!previous) {
    return [{ kind: 'first' }];
  }
  const changes: PlanDifference[] = [];
  const details: Extract<PlanDifference, { kind: 'details' }> = { kind: 'details', fields: [] };
  if (previous.serviceTypeId !== next.serviceTypeId || previous.serviceName !== next.serviceName) {
    details.fields.push('service_type');
  }
  for (const field of publicationFields) {
    if (previous[field] !== next[field]) {
      details.fields.push(field);
    }
  }
  if (JSON.stringify(previous.times) !== JSON.stringify(next.times)) {
    details.fields.push('schedule');
  }
  if (!details.fields.includes('notes') && sharedNotes(next) !== sharedNotes(previous)) {
    details.fields.push('notes');
  }
  if (details.fields.length) {
    changes.push(details);
  }
  if (JSON.stringify(previous.media ?? []) !== JSON.stringify(next.media ?? [])) {
    changes.push({ kind: 'media_changed' });
  }
  if (previous.order.targetMinutes !== next.order.targetMinutes) {
    changes.push({ kind: 'target_changed' });
  }
  const before = orderedItems(previous.order.items);
  const after = orderedItems(next.order.items);
  const old = new Map(before.map((item) => [item.id, item]));
  const kept = new Set(after.map((item) => item.id));
  const remaining = before.filter((item) => kept.has(item.id));
  if (
    after.filter((item) => old.has(item.id)).some((item, index) => remaining[index]?.id !== item.id)
  ) {
    changes.push({ kind: 'reordered' });
  }
  for (const [index, item] of before.entries()) {
    if (!kept.has(item.id)) {
      changes.push({ kind: 'removed', position: index + 1, title: item.title });
    }
  }
  for (const [index, item] of after.entries()) {
    changes.push(
      ...itemChanges({
        item,
        previous: old.get(item.id),
        position: index + 1,
        leaderChanged: next.leaders?.[item.id] !== previous.leaders?.[item.id],
      }),
    );
  }
  return changes;
}

// A changed item position refers to the approved order, except for removals,
// whose positions refer to the previous publication.
export function assignmentPublication(
  times: PlanTime[],
  approved?: { times: PlanTime[]; order: ServiceOrder; changes: PlanDifference[] },
): DutyPublication | undefined {
  if (!approved) {
    return undefined;
  }
  const published = new Set(
    approved.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id),
  );
  const serviceIds = times
    .filter((slot) => slot.kind === 'service' && published.has(slot.id))
    .map((slot) => slot.id);
  if (!serviceIds.length) {
    return undefined;
  }
  const items = orderedItems(approved.order.items);
  const changes = approved.changes.filter((change) => {
    if (change.kind === 'removed' || change.kind === 'reordered') {
      return serviceIds.length === published.size;
    }
    if ('position' in change) {
      const item = items[change.position - 1];
      return item && serviceIds.some((id) => includesService(item, id));
    }
    return change.kind !== 'first';
  });
  return { serviceIds, changes };
}
