import { chartSections } from '@sundae/app-songs/contracts';
import { songRevisionTable } from '@sundae/app-songs/db';
import { readCollectionOrder, readLibraryPins, readPinnedMusic } from '@sundae/app-songs/queries';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { PlanSource, PlannerChange, ReviewedPosition, ServiceOrder } from '../../contracts';
import { maxItems, newItem, orderedItems, revisionIds, withoutChartDetails } from '../../Order';
import type { PlannerRights } from '../../permissions';
import { plannerPlanTable as plan, plannerServiceTypeTable as service } from '../index';
import { currentRights, planFilter } from './Access';
import { warningsChanged } from './ReadSchedule';

export type Scope = {
  db: DbExecutor;
  churchId: string;
  coordinatorId?: string;
  songs?: { userId: string; canEdit: boolean };
};

type Access = Scope & { userId?: string; rights: PlannerRights; target: PlanSource };

export async function planStatus(
  options: Access & { reviewedWarnings?: ReviewedPosition[]; serviceTypeVersion?: number },
) {
  const { db, churchId, rights, target, coordinatorId, reviewedWarnings } = options;
  if (!rights.canRead) {
    return null;
  }
  const access = await currentRights(options);
  const [record] = await db
    .select({
      version: plan.version,
      archived: plan.archived,
      cancelled: plan.cancelled,
      serviceTypeVersion: service.version,
    })
    .from(plan)
    .leftJoin(service, and(eq(service.churchId, plan.churchId), eq(service.id, plan.serviceTypeId)))
    .where(and(eq(plan.churchId, churchId), planFilter(access), eq(plan.id, target.id)));
  if (!record || (record.archived && !access.canViewArchives)) {
    return null;
  }
  // Recurring files can change without an edit to this plan.
  let changed =
    record.version !== target.version ||
    (options.serviceTypeVersion !== undefined &&
      options.serviceTypeVersion !== record.serviceTypeVersion);
  if (!changed && coordinatorId && reviewedWarnings) {
    changed = await warningsChanged(
      { db, churchId, userId: coordinatorId, planId: target.id },
      reviewedWarnings,
    );
  }
  return {
    changed,
    music: Boolean(options.songs) && !record.archived && !record.cancelled,
    ...(record.archived && options.songs && { musicSuspended: true }),
  };
}

/**
 * Limits archived charts to the exact pins in the server-bound source and version.
 * @param options - Verified church permissions and the plan shown on screen.
 * @returns Pinned charts and personal settings, or null when the version is unavailable.
 */
export async function readPlannerMusic(options: Access & { previewId?: string }) {
  const { db, churchId, songs, target } = options;
  if (!options.rights.canRead || !songs) {
    return null;
  }
  const [record] = await db
    .select({ order: plan.order })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        planFilter(await currentRights(options)),
        eq(plan.id, target.id),
        eq(plan.version, target.version),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
      ),
    );
  if (!record) {
    return null;
  }
  const ids = revisionIds(record.order);
  const { previewId } = options;
  if (previewId !== undefined && !ids.includes(previewId)) {
    return null;
  }
  return await readPinnedMusic({
    db,
    churchId,
    userId: songs.userId,
    revisionIds: previewId === undefined ? ids : [previewId],
  });
}

async function libraryPins(scope: Scope, ids: string[]) {
  if (!scope.songs) {
    return [];
  }
  return await readLibraryPins({
    db: scope.db,
    churchId: scope.churchId,
    canEdit: scope.songs.canEdit,
    ids,
  });
}

// A known pin can survive archival. Without Songs only the original appearance
// can retain it. Never authorize another revision of the same arrangement by association.
export async function validPins(
  scope: Scope,
  orders: { current: ServiceOrder; next: ServiceOrder },
) {
  const saved = new Map(orders.current.items.map((item) => [item.id, item]));
  const pinned = new Map(orders.current.items.map((item) => [item.revisionId, item]));
  const candidates = revisionIds(orders.next).filter((id) => !pinned.has(id));
  const library = await libraryPins(scope, candidates);
  const revisions = new Map(library.map((row) => [row.revisionId, row]));
  if (!scope.songs) {
    // An editor without Songs cannot discard details they could not review.
    const retained = new Map(orders.next.items.map((item) => [item.id, item.revisionId]));
    if (
      orders.current.items.some(
        (item) =>
          (item.sequence ?? item.recording ?? item.resource) &&
          retained.get(item.id) !== item.revisionId,
      )
    ) {
      return false;
    }
    for (const item of orders.next.items) {
      if (item.sequence || item.recording || item.resource) {
        return false;
      }
      const original = saved.get(item.id);
      if (item.revisionId && original?.revisionId === item.revisionId) {
        const { sequence, recording, resource } = original;
        Object.assign(item, { sequence, recording, resource });
      }
    }
  }
  const valid = orders.next.items.every((item) => {
    if (!item.revisionId) {
      return true;
    }
    const source = scope.songs
      ? (pinned.get(item.revisionId) ?? revisions.get(item.revisionId))
      : saved.get(item.id);
    return (
      source?.revisionId === item.revisionId &&
      source.title === item.title &&
      source.key.endsWith('m') === item.key.endsWith('m')
    );
  });
  const sequenced = orders.next.items.flatMap((item) =>
    item.sequence && item.revisionId ? [item.revisionId] : [],
  );
  if (!valid || !sequenced.length || !scope.songs) {
    return valid;
  }
  const charts = await scope.db
    .select({ id: songRevisionTable.id, fields: songRevisionTable.fields })
    .from(songRevisionTable)
    .where(
      and(eq(songRevisionTable.churchId, scope.churchId), inArray(songRevisionTable.id, sequenced)),
    );
  const sizes = new Map(
    charts.map(({ id, fields }) => [
      id,
      chartSections(fields.chart).map((part) => part.title.length + part.lines.join('\n').length),
    ]),
  );
  return orders.next.items.every(({ revisionId, sequence }) => {
    if (!revisionId || !sequence) {
      return true;
    }
    const parts = sizes.get(revisionId);
    return sequence.reduce((sum, index) => sum + (parts?.[index] ?? Infinity), 0) <= 200_000;
  });
}

// A new plan or template is a new grant. Retain the playable order as manual
// songs when a source chart can no longer be selected from this library.
export async function reusableOrder(scope: Scope, order: ServiceOrder): Promise<ServiceOrder> {
  const visible = await libraryPins(scope, revisionIds(order));
  const allowed = new Set(visible.map((row) => row.revisionId));
  return {
    ...order,
    items: order.items.map(({ memberId, ...item }) => {
      // An account's cached name must not become a manual credit when unlinked.
      if (memberId) {
        item.leader = '';
      }
      if (!item.revisionId || allowed.has(item.revisionId)) {
        return item;
      }
      const { revisionId: _pin, ...manual } = item;
      return withoutChartDetails(manual);
    }),
  };
}

function appendEntries(
  order: ServiceOrder,
  entries: { title: string; revisionId: string; key: string }[],
) {
  if (entries.length + order.items.length > maxItems) {
    return 'collection_limit';
  }
  const songsToAdd = entries.map((entry) => ({ ...newItem(), kind: 'song' as const, ...entry }));
  return { ...order, items: orderedItems([...order.items, ...songsToAdd]) };
}

export async function appendMusic(
  scope: Scope,
  options: {
    order: ServiceOrder;
    change: Extract<PlannerChange, { type: 'appendSong' | 'importCollection' }>;
  },
) {
  const { songs, db, churchId } = scope;
  const { order, change } = options;
  if (change.type === 'appendSong') {
    const [pin] = await libraryPins(scope, [change.revisionId]);
    if (!pin || pin.key.endsWith('m') !== change.key.endsWith('m')) {
      return 'invalid_chart';
    }
    return appendEntries(order, [{ ...pin, key: change.key }]);
  }
  if (!songs) {
    return 'collection_unavailable';
  }
  const entries = await readCollectionOrder({
    db,
    churchId,
    userId: songs.userId,
    collectionId: change.collectionId,
    version: change.collectionVersion,
  });
  if (!entries.length) {
    return 'collection_unavailable';
  }
  return appendEntries(order, entries);
}
