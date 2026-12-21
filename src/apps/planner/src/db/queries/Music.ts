import { readCollectionOrder, readLibraryPins, readPinnedMusic } from '@sundae/app-songs/queries';
import type { DbExecutor } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import type { Plan, PlannerChange, ServiceOrder } from '../../contracts';
import { maxItems, newItem, orderedItems, revisionIds } from '../../Order';
import { plannerPlanTable as plan } from '../index';

export type Scope = {
  db: DbExecutor;
  churchId: string;
  songs?: { userId: string; canEdit: boolean };
};

/**
 * Reads draft music only from the saved plan version the editor has open.
 * @param options Verified church permissions and the server-bound plan version.
 * @returns Pinned charts and personal settings, or null when the draft is unavailable.
 */
export async function readPlannerMusic(
  options: Scope & {
    canEdit: boolean;
    target: Pick<Plan, 'id' | 'version'>;
    previewId?: string;
  },
) {
  const { db, churchId, songs, target } = options;
  if (!options.canEdit || !songs) {
    return null;
  }
  const [record] = await db
    .select({ order: plan.order })
    .from(plan)
    .where(
      and(eq(plan.churchId, churchId), eq(plan.id, target.id), eq(plan.version, target.version)),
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
  return orders.next.items.every((item) => {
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
}

// A new plan or template is a new grant. Retain the playable order as manual
// songs when a source chart can no longer be selected from this library.
export async function reusableOrder(scope: Scope, order: ServiceOrder): Promise<ServiceOrder> {
  const visible = await libraryPins(scope, revisionIds(order));
  const allowed = new Set(visible.map((row) => row.revisionId));
  return {
    ...order,
    items: order.items.map((item) => {
      if (!item.revisionId || allowed.has(item.revisionId)) {
        return item;
      }
      const { revisionId: _pin, ...manual } = item;
      return manual;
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
