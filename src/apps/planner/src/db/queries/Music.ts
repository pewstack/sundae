import { chartSections } from '@sundae/app-songs/contracts';
import { songRevisionTable } from '@sundae/app-songs/db';
import { readCollectionOrder, readLibraryPins, readPinnedMusic } from '@sundae/app-songs/queries';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { PlanSource, PlannerChange, ReviewedPosition, ServiceOrder } from '../../contracts';
import { maxItems, newItem, orderedItems, revisionIds, withoutChartDetails } from '../../Order';
import { staffingOnly } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as service,
} from '../index';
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
  const published = target.source === 'published';
  if (!rights.canRead || (!published && !rights.canViewDrafts)) {
    return null;
  }
  const source = published ? publication : plan;
  const [record] = await db
    .select({
      version: source.version,
      archived: source.archived,
      cancelled: source.cancelled,
      serviceTypeVersion: service.version,
    })
    .from(source)
    .leftJoin(
      service,
      and(eq(service.churchId, source.churchId), eq(service.id, source.serviceTypeId)),
    )
    .where(
      and(
        eq(source.churchId, churchId),
        planFilter(source, await currentRights(options)),
        eq(source.id, target.id),
      ),
    );
  if (!record || (published && record.archived)) {
    return null;
  }
  // Recurring files can change without an edit to this draft.
  let changed =
    record.version !== target.version ||
    (!published &&
      options.serviceTypeVersion !== undefined &&
      options.serviceTypeVersion !== record.serviceTypeVersion);
  if (!changed && !published && coordinatorId && reviewedWarnings) {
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
 * @param options Verified church permissions and the plan shown on screen.
 * @returns Pinned charts and personal settings, or null when the version is unavailable.
 */
export async function readPlannerMusic(options: Access & { previewId?: string }) {
  const { db, churchId, songs, target } = options;
  const published = target.source === 'published';
  if (!options.rights.canRead || (!published && !options.rights.canViewDrafts) || !songs) {
    return null;
  }
  if (!published && staffingOnly(options.rights)) {
    return null;
  }
  const source = published ? publication : plan;
  const [record] = await db
    .select({ order: source.order })
    .from(source)
    .where(
      and(
        eq(source.churchId, churchId),
        planFilter(source, await currentRights(options)),
        eq(source.id, target.id),
        eq(source.version, target.version),
        eq(source.archived, false),
        eq(source.cancelled, false),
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
