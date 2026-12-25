import { readLibraryPins } from '@sundae/app-songs/queries';
import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, eq, sql } from 'drizzle-orm';
import type { Completion, Performance, PlannerResult, PlanSource } from '../../contracts';
import { includesService, orderedItems } from '../../Order';
import { permitsType } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { completionSchema } from '../../validations';
import {
  plannerCompletionTable as completion,
  plannerPublicationTable as publication,
} from '../index';
import { currentRights, planFilter } from './Access';
import type { Scope } from './Music';
import { starts } from './Starts';
import { lockPlanAccess, roster } from './Volunteers';

type Source = Pick<typeof publication.$inferSelect, 'order' | 'leaders'>;
type CompletionScope = Scope & {
  db: Database;
  userId: string;
  rights: PlannerRights;
  target: PlanSource;
};

function plannedSongs(plan: Source, serviceId: string): Performance[] {
  return orderedItems(plan.order.items)
    .filter((item) => item.kind === 'song' && includesService(item, serviceId))
    .map(({ id, title, revisionId, key, leader }) => ({
      id,
      title,
      revisionId,
      key,
      leader,
      memberId: plan.leaders[id],
      added: false,
      skipped: false,
    }));
}

function hasLibrarySong(plan: Source, serviceId: string) {
  return plan.order.items.some((item) => item.revisionId && includesService(item, serviceId));
}

export async function completionStatuses(
  scope: Scope,
  plan: typeof publication.$inferSelect,
  clocks: Record<string, number>,
) {
  const now = Date.now();
  const elapsed = Object.entries(clocks).filter(([, start]) => start <= now);
  if (!elapsed.length) {
    return [];
  }
  const rows = await scope.db
    .select({
      serviceId: completion.serviceId,
      restricted: scope.songs
        ? sql<boolean>`false`
        : sql<boolean>`jsonb_path_exists(${completion.songs}, '$[*].revisionId')`,
    })
    .from(completion)
    .where(and(eq(completion.churchId, scope.churchId), eq(completion.planId, plan.id)));
  const saved = new Map(rows.map((row) => [row.serviceId, row]));
  return elapsed
    .filter(
      ([id]) => Boolean(scope.songs) || (!saved.get(id)?.restricted && !hasLibrarySong(plan, id)),
    )
    .map(([serviceId]) => ({ serviceId, completed: saved.has(serviceId) }));
}

async function loadReport(
  db: DbExecutor,
  options: CompletionScope & { serviceId: string; lock: 'share' | 'update' },
) {
  const { churchId, target, serviceId } = options;
  // Serialize corrections and first inserts on the same approved version.
  const [approved] = await db
    .select({
      serviceTypeId: publication.serviceTypeId,
      order: publication.order,
      leaders: publication.leaders,
      clocks: starts(publication),
    })
    .from(publication)
    .where(
      and(
        eq(publication.churchId, churchId),
        eq(publication.id, target.id),
        planFilter(publication, await currentRights({ ...options, db })),
        eq(publication.version, target.version),
        eq(publication.archived, false),
        eq(publication.cancelled, false),
      ),
    )
    .for(options.lock);
  if (!approved) {
    return 'conflict';
  }
  const start = approved.clocks[serviceId];
  if (start === undefined || start > Date.now()) {
    return 'unavailable';
  }
  const scope = await lockPlanAccess({ ...options, db });
  if (
    !scope?.canReport ||
    !permitsType(scope.rights, approved.serviceTypeId) ||
    (!scope.songs && hasLibrarySong(approved, serviceId))
  ) {
    return 'unavailable';
  }
  const [saved] = await db
    .select({ token: completion.token, songs: completion.songs })
    .from(completion)
    .where(
      and(
        eq(completion.churchId, churchId),
        eq(completion.planId, target.id),
        eq(completion.serviceId, serviceId),
      ),
    );
  if (!scope.songs && saved?.songs.some((item) => item.revisionId)) {
    return 'unavailable';
  }
  const songs = saved?.songs ?? plannedSongs(approved, serviceId);
  return { scope, report: { serviceId, songs, token: saved?.token ?? null } };
}

export async function readCompletion(
  options: CompletionScope & { serviceId: unknown },
): Promise<Completion | null> {
  const parsed = completionSchema.shape.serviceId.safeParse(options.serviceId);
  if (!options.rights.canReport || options.target.source !== 'published' || !parsed.success) {
    return null;
  }
  return await options.db.transaction(async (db) => {
    const result = await loadReport(db, { ...options, serviceId: parsed.data, lock: 'share' });
    return typeof result === 'string' ? null : result.report;
  });
}

async function validateReport(
  scope: Scope,
  report: { before: Performance[]; after: Performance[] },
) {
  const previous = new Map(report.before.map((item) => [item.id, item]));
  const next = new Set(report.after.map((item) => item.id));
  if (report.before.some((item) => !item.added && !next.has(item.id))) {
    return false;
  }
  const ids = report.after.flatMap((item) =>
    item.added && item.revisionId && !previous.has(item.id) ? [item.revisionId] : [],
  );
  const pins =
    scope.songs && ids.length
      ? await readLibraryPins({
          db: scope.db,
          churchId: scope.churchId,
          ids,
          canEdit: scope.songs.canEdit,
        })
      : [];
  // Unedited credits are historical. Recheck both a new account and an
  // explicit correction to the same account's display name.
  function unchangedCredit(item: Performance) {
    const old = previous.get(item.id);
    return item.memberId === old?.memberId && item.leader === old?.leader;
  }
  const members = report.after.flatMap((item) =>
    item.memberId && !unchangedCredit(item) ? [item.memberId] : [],
  );
  const accounts =
    scope.coordinatorId && members.length
      ? await roster({ ...scope, lock: 'assignment' }, members)
      : undefined;
  return report.after.every((item) => {
    const old = previous.get(item.id);
    if (old ? old.added !== item.added || old.revisionId !== item.revisionId : !item.added) {
      return false;
    }
    if (!item.added && item.title !== old?.title) {
      return false;
    }
    if (item.revisionId) {
      const pin = old ?? pins.find((row) => row.revisionId === item.revisionId);
      if (
        !scope.songs ||
        pin?.title !== item.title ||
        pin.key.endsWith('m') !== item.key.endsWith('m')
      ) {
        return false;
      }
    }
    if (item.memberId) {
      const name = unchangedCredit(item) ? item.leader : accounts?.get(item.memberId)?.name;
      if (!name || name !== item.leader) {
        return false;
      }
    }
    return true;
  });
}

export async function saveCompletion(
  options: CompletionScope & { input: unknown },
): Promise<PlannerResult> {
  const { churchId, userId, target } = options;
  if (!options.rights.canReport || target.source !== 'published') {
    return 'unavailable';
  }
  const parsed = completionSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid_order';
  }
  const { serviceId, token, songs, undo } = parsed.data;
  return await options.db.transaction(async (db) => {
    const result = await loadReport(db, { ...options, serviceId, lock: 'update' });
    if (typeof result === 'string') {
      return result;
    }
    const { scope, report } = result;
    if (report.token !== token) {
      return 'conflict';
    }
    if (undo && token) {
      await db
        .delete(completion)
        .where(
          and(
            eq(completion.churchId, churchId),
            eq(completion.planId, target.id),
            eq(completion.serviceId, serviceId),
          ),
        );
      return 'ok';
    }
    if (undo || !(await validateReport(scope, { before: report.songs, after: songs }))) {
      return 'invalid_order';
    }
    const values = {
      songs,
      token: crypto.randomUUID(),
      updatedAt: new Date(),
      authorId: userId,
    };
    await db
      .insert(completion)
      .values({ ...values, churchId, serviceId, planId: target.id })
      .onConflictDoUpdate({
        target: [completion.churchId, completion.planId, completion.serviceId],
        set: values,
      });
    return 'ok';
  });
}
