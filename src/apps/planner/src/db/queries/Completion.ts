import { readLibraryPins } from '@sundae/app-songs/queries';
import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import type { Completion, Performance, PlannerResult, PlanSource } from '../../contracts';
import { includesService, orderedItems } from '../../Order';
import { completionSchema } from '../../validations';
import {
  plannerCompletionTable as completion,
  plannerPublicationTable as publication,
} from '../index';
import type { Scope } from './Music';
import { starts } from './Starts';
import { lockPlanAccess, roster } from './Volunteers';

type Source = typeof publication.$inferSelect;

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

export async function reportsFor(scope: Scope, plan: Source, clocks: Record<string, number>) {
  const rows = await scope.db
    .select()
    .from(completion)
    .where(and(eq(completion.churchId, scope.churchId), eq(completion.planId, plan.id)));
  const reports: Completion[] = [];
  for (const [serviceId, clock] of Object.entries(clocks)) {
    if (clock > Date.now()) {
      continue;
    }
    const saved = rows.find((row) => row.serviceId === serviceId);
    if (
      !scope.songs &&
      (saved?.songs.some((item) => item.revisionId) ||
        plan.order.items.some((item) => item.revisionId && includesService(item, serviceId)))
    ) {
      continue;
    }
    const songs = saved?.songs ?? plannedSongs(plan, serviceId);
    reports.push({ serviceId, songs, token: saved?.token ?? null });
  }
  return reports;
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

export async function saveCompletion(options: {
  db: Database;
  churchId: string;
  userId: string;
  canEdit: boolean;
  publisher?: { id: string };
  songs?: Scope['songs'];
  coordinatorId?: string;
  target: PlanSource;
  input: unknown;
}): Promise<PlannerResult> {
  const { churchId, publisher, target } = options;
  if (!publisher || !options.canEdit || target.source !== 'published') {
    return 'unavailable';
  }
  const parsed = completionSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid_order';
  }
  const { serviceId, token, songs, undo } = parsed.data;
  return await options.db.transaction(async (db) => {
    // Lock the approved row for both the first insert and later corrections.
    const [approved] = await db
      .select({ plan: publication, clocks: starts(publication) })
      .from(publication)
      .where(
        and(
          eq(publication.churchId, churchId),
          eq(publication.id, target.id),
          eq(publication.version, target.version),
          eq(publication.archived, false),
          eq(publication.cancelled, false),
        ),
      )
      .for('update');
    if (!approved) {
      return 'conflict';
    }
    const scope = await lockPlanAccess({ ...options, db });
    if (!scope?.canPublish) {
      return 'unavailable';
    }
    const reports = await reportsFor(scope, approved.plan, approved.clocks);
    const report = reports.find((row) => row.serviceId === serviceId);
    if (!report) {
      return 'unavailable';
    }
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
      authorId: publisher.id,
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
