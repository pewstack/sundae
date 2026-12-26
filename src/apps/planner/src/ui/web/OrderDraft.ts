import type { LeaderChoice, OrderItem, Plan, Volunteer } from '../../contracts';
import {
  durationLabel,
  maxItems,
  newItem,
  orderedItems,
  parseDuration,
  placementConflict,
  safeResource,
  withoutChartDetails,
} from '../../Order';
import { coversServices, serviceScope } from '../../Volunteers';

export type ItemDraft = {
  type: 'item';
  version: number;
  adding: boolean;
  initial: OrderItem;
  item: OrderItem;
  length: string;
};

export type OrderDraft =
  | ItemDraft
  | { type: 'target'; version: number; initial: number | null; value: string };

export function itemDraft(version: number, existing?: OrderItem): ItemDraft {
  const item = existing ?? newItem();
  return {
    type: 'item',
    version,
    adding: !existing,
    initial: item,
    item,
    length: durationLabel(item.duration),
  };
}

export function dirtyDraft(draft?: OrderDraft) {
  if (!draft) {
    return false;
  }
  return draft.type === 'target'
    ? draft.value !== String(draft.initial ?? '')
    : draft.length !== durationLabel(draft.initial.duration) ||
        JSON.stringify(draft.item) !== JSON.stringify(draft.initial);
}

export function hideCharts(order: Plan['order']): Plan['order'] {
  if (order.chartDetailsHidden || !order.items.some((item) => item.revisionId)) {
    return order;
  }
  return { ...order, chartDetailsHidden: true, items: order.items.map(withoutChartDetails) };
}

export function hideDraftChart(draft: ItemDraft) {
  const item = withoutChartDetails(draft.item);
  if (item.revisionId && item.revisionId !== draft.initial.revisionId) {
    item.revisionId = draft.initial.revisionId;
    if (item.revisionId) {
      item.title = draft.initial.title;
      item.key = draft.initial.key;
    }
  }
  if (item.memberId && item.memberId !== draft.initial.memberId) {
    item.memberId = draft.initial.memberId;
    item.positionId = draft.initial.positionId;
    item.leader = draft.initial.leader;
  }
  return { ...draft, initial: withoutChartDetails(draft.initial), item };
}

export function restoreDraftChart(draft: ItemDraft, plan: Plan) {
  const original = plan.order.items.find((row) => row.id === draft.item.id);
  if (
    !original?.revisionId ||
    draft.item.revisionId !== original.revisionId ||
    draft.version !== plan.version
  ) {
    return draft;
  }
  const { sequence, recording, resource } = original;
  return { ...draft, initial: original, item: { ...draft.item, sequence, recording, resource } };
}

function replaceItem(order: Plan['order'], draft: ItemDraft, item: OrderItem) {
  const index = order.items.findIndex((entry) => entry.id === item.id);
  if (draft.adding) {
    if (index !== -1 || order.items.length >= maxItems) {
      return null;
    }
    return { ...order, items: orderedItems([...order.items, item]) };
  }
  if (index === -1) {
    return null;
  }
  return { ...order, items: orderedItems(order.items.with(index, item)) };
}

export function proposal(plan: Plan, draft: OrderDraft) {
  if (draft.type === 'target') {
    const targetMinutes = draft.value === '' ? null : Number(draft.value);
    const invalidTarget =
      targetMinutes !== null &&
      (!Number.isInteger(targetMinutes) || targetMinutes < 1 || targetMinutes > 1440);
    return {
      invalidTarget,
      order: invalidTarget ? undefined : { ...plan.order, targetMinutes },
    };
  }
  const { item } = draft;
  const duration = item.kind === 'heading' ? 0 : parseDuration(draft.length);
  const title = item.title.trim();
  const invalidTitle = item.kind !== 'placeholder' && !title;
  const invalidScope =
    item.serviceIds?.length === 0 ||
    item.serviceIds?.some(
      (id) => !plan.times.some((slot) => slot.kind === 'service' && slot.id === id),
    );
  const invalidLinks = [item.recording, item.resource].some((link) => link && !safeResource(link));
  const next = replaceItem(plan.order, draft, {
    ...item,
    title,
    duration: duration ?? 0,
    key: item.kind === 'song' ? item.key.trim() : '',
  });
  const overlap = next ? placementConflict(next.items, plan.times) : undefined;
  const valid = duration !== null && !invalidTitle && !invalidScope && !invalidLinks && !overlap;
  return {
    full: !next,
    invalidTitle,
    invalidDuration: duration === null,
    invalidLinks,
    invalidScope,
    overlap,
    order: valid ? next : undefined,
  };
}

export type Proposal = ReturnType<typeof proposal>;

type MergeOptions = { latest: OrderItem; music: boolean };

// Without Songs access an editor can only retain the pin currently saved on this item.
export function keepLatestChart(draft: ItemDraft, options: MergeOptions) {
  const { initial, item } = draft;
  if (options.music || item.revisionId === options.latest.revisionId) {
    return false;
  }
  // Editing a song that was already manual doesn't request an unlink.
  const stayedManual = initial.kind === 'song' && !initial.revisionId && item.kind === 'song';
  return Boolean(item.revisionId) || stayedManual;
}

function chartSource(draft: ItemDraft, options: MergeOptions) {
  const { item, initial } = draft;
  const { latest } = options;
  if (keepLatestChart(draft, options)) {
    return latest;
  }
  if (item.kind !== 'song' && initial.kind !== 'song' && latest.kind !== 'song') {
    return null;
  }
  if (item.kind !== initial.kind || item.revisionId !== initial.revisionId) {
    return item;
  }
  // Never transplant a local sequence or performance key to a different chart.
  const changedSong =
    item.key !== initial.key ||
    item.title !== initial.title ||
    item.recording !== initial.recording ||
    item.resource !== initial.resource ||
    JSON.stringify(item.sequence) !== JSON.stringify(initial.sequence);
  const changedChart = latest.revisionId !== initial.revisionId || latest.kind !== initial.kind;
  return changedSong && changedChart ? item : null;
}

// Merge independent edits field by field, keeping chart and credit fields together.
function mergeItem(draft: ItemDraft, options: MergeOptions) {
  const { item, initial } = draft;
  const { latest } = options;
  function value<K extends keyof OrderItem>(key: K, source: OrderItem | null = null): OrderItem[K] {
    if (source) {
      return source[key];
    }
    return JSON.stringify(item[key]) === JSON.stringify(initial[key]) ? latest[key] : item[key];
  }
  const chart = chartSource(draft, options);
  const changedCredit =
    item.leader !== initial.leader ||
    item.positionId !== initial.positionId ||
    item.memberId !== initial.memberId;
  const credit = changedCredit ? item : null;
  const merged: OrderItem = {
    ...latest,
    title: value('title', chart),
    key: value('key', chart),
    revisionId: value('revisionId', chart),
    recording: value('recording', chart),
    resource: value('resource', chart),
    sequence: value('sequence', chart),
    memberId: value('memberId', credit),
    positionId: value('positionId', credit),
    leader: value('leader', credit),
    kind: value('kind', chart),
    section: value('section'),
    serviceIds: value('serviceIds'),
    cue: value('cue'),
    notes: value('notes'),
    music: value('music'),
    technical: value('technical'),
    transition: value('transition'),
    placement: value('placement'),
  };
  if (merged.section !== 'during' || (merged.kind !== 'song' && merged.kind !== 'placeholder')) {
    merged.placement = undefined;
  }
  if (merged.kind !== 'song') {
    merged.key = '';
    merged.transition = undefined;
    if (merged.memberId) {
      merged.leader = '';
    }
    merged.memberId = undefined;
    merged.revisionId = undefined;
  }
  return merged.revisionId ? merged : withoutChartDetails(merged);
}

type MusicAccess = { music: boolean; members?: Volunteer[] };

// A new item ID needs permission to add both the pin and any direct musician credit.
export function copyItemFields(item: OrderItem, access: MusicAccess) {
  const member = access.music
    ? access.members?.find((person) => person.userId === item.memberId)
    : undefined;
  return {
    ...(access.music ? item : withoutChartDetails(item)),
    revisionId: access.music ? item.revisionId : undefined,
    memberId: member?.userId,
    leader: item.memberId ? (member?.name ?? '') : item.leader,
  };
}

export function reapply(
  draft: OrderDraft,
  options: MusicAccess & {
    plan: Pick<Plan, 'version' | 'times' | 'order'>;
    leaders?: LeaderChoice[];
  },
): OrderDraft {
  const { plan, leaders } = options;
  const { version, order } = plan;
  if (draft.type === 'target') {
    return { ...draft, version, initial: order.targetMinutes };
  }
  const latest = order.items.find((row) => row.id === draft.item.id);
  if (!latest) {
    if (draft.adding) {
      return { ...draft, version };
    }
    const added = itemDraft(version);
    const item = copyItemFields(draft.item, options);
    return { ...added, item: { ...item, id: added.item.id }, length: draft.length };
  }
  const item = mergeItem(draft, { latest, music: options.music });
  const linked = leaders?.find((row) => row.id === item.positionId);
  if (linked && !coversServices(linked, item.serviceIds)) {
    const scopeChanged =
      JSON.stringify(draft.item.serviceIds) !== JSON.stringify(draft.initial.serviceIds);
    if (scopeChanged) {
      item.positionId = undefined;
      item.leader = '';
    } else {
      item.serviceIds = serviceScope(linked);
    }
  }
  if (item.serviceIds) {
    item.serviceIds = item.serviceIds.filter((id) =>
      plan.times.some((slot) => slot.kind === 'service' && slot.id === id),
    );
  }
  return {
    ...draft,
    adding: false,
    initial: latest,
    version,
    item,
    length:
      draft.length === durationLabel(draft.initial.duration)
        ? durationLabel(latest.duration)
        : draft.length,
  };
}
