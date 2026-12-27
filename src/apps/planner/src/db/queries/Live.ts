import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, eq, sql } from 'drizzle-orm';
import * as z from 'zod';
import type {
  LiveActions,
  LiveAudience,
  LiveChange,
  LivePoll,
  LiveSlot,
  LiveTime,
  ServiceOrder,
} from '../../contracts';
import { applyCommand, endRun, liveBoard, prepareRun } from '../../Live';
import type { Run } from '../../Live';
import { permitsType } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { plannerLiveTable as live, plannerPlanTable as plan } from '../index';
import { currentRights, planFilter } from './Access';
import { serviceStarts } from './Slots';
import type { ChurchScope } from './Volunteers';
import { roster } from './Volunteers';

type Scope = {
  db: Database;
  churchId: string;
  userId: string;
  rights: PlannerRights;
  planId: string;
};

const request = z.strictObject({ serviceId: z.uuid(), start: z.int(), device: z.uuid() });
const poll = request.extend({
  known: z.string().max(200).optional(),
}) satisfies z.ZodType<LivePoll>;
const change = request.extend({
  token: z.string().min(1).max(64),
  command: z.union([
    z.strictObject({ type: z.enum(['start', 'pause', 'resume', 'end', 'skip', 'takeover']) }),
    z.strictObject({ type: z.literal('go'), itemId: z.uuid() }),
    z.strictObject({
      type: z.enum(['cue', 'reply']),
      text: z
        .string()
        .trim()
        .min(1)
        .max(280)
        .refine((value) => value.isWellFormed() && !/\p{Cc}/u.test(value)),
    }),
  ]),
}) satisfies z.ZodType<LiveChange>;

const databaseTime =
  sql<number>`floor(1000 * extract(epoch from clock_timestamp()))::bigint`.mapWith(Number);

function visible(options: Scope) {
  return and(
    eq(plan.churchId, options.churchId),
    eq(plan.id, options.planId),
    planFilter(options.rights),
    eq(plan.archived, false),
    eq(plan.cancelled, false),
  );
}

function runKey(options: Pick<Scope, 'churchId' | 'planId'>, time: LiveTime) {
  return and(
    eq(live.churchId, options.churchId),
    eq(live.planId, options.planId),
    eq(live.serviceId, time.serviceId),
    eq(live.start, time.start),
  );
}

function visibleRun(rights: PlannerRights) {
  const ids = rights.restriction?.serviceTypeIds;
  if (ids?.length === 0) {
    return sql`false`;
  }
  return ids
    ? sql`(${live.revision} IS NULL OR ${live.run}->>'serviceTypeId' IN ${ids})`
    : undefined;
}

export async function liveSlots(
  scope: ChurchScope & { backstage: boolean; rights: PlannerRights },
  input: {
    record: Pick<typeof plan.$inferSelect, 'id' | 'times' | 'timezone'>;
    starts: Record<string, number>;
  },
): Promise<LiveSlot[]> {
  const { record, starts: scheduled } = input;
  const slots = record.times
    .flatMap(({ id, label, kind }) => {
      const start = scheduled[id];
      return kind === 'service' && start !== undefined
        ? [{ serviceId: id, start, label, timezone: record.timezone }]
        : [];
    })
    .toSorted((a, b) => a.start - b.start);
  if (!scope.backstage) {
    return slots;
  }
  const earlier = await scope.db
    .select({
      serviceId: live.serviceId,
      start: live.start,
      timezone: sql<string>`${live.run}->>'timezone'`,
    })
    .from(live)
    .where(
      and(eq(live.churchId, scope.churchId), eq(live.planId, record.id), visibleRun(scope.rights)),
    )
    .orderBy(live.start);
  return [
    ...slots,
    ...earlier
      .filter((row) => row.start !== scheduled[row.serviceId])
      .map((row) => ({ ...row, label: '', previous: true })),
  ];
}

export async function readLive(
  options: Scope & {
    audience: LiveAudience;
    input: unknown;
  },
): ReturnType<LiveActions['load']> {
  const { db, rights, userId } = options;
  const parsed = poll.safeParse(options.input);
  if (!parsed.success || !rights.canRead) {
    return null;
  }
  const { serviceId, start, device, known } = parsed.data;
  const backstage = options.audience === 'backstage';
  const accounts = await roster(options, [userId]);
  const actor = accounts.get(userId);
  if (!actor || (backstage && !(rights.canViewBackstage && actor.rights.canViewBackstage))) {
    return null;
  }
  const canDirect = backstage && rights.canDirect && actor.rights.canDirect;
  // Skip both large JSON values on unchanged polls. Resolve access before honoring any stamp.
  const stamp = sql<string>`${plan.version}::text || '.' || coalesce(${live.revision}, '') || ${`.${serviceId}.${start}.${options.audience}.${canDirect}`}`;
  const changed = sql`${stamp} <> ${known ?? ''}`;
  const [row] = await db
    .select({
      now: databaseTime,
      stamp,
      version: plan.version,
      timezone: plan.timezone,
      scheduled: sql<boolean>`coalesce((${serviceStarts}->>${serviceId}::text)::numeric = ${start}, false)`,
      run: sql<Run | null>`case when ${changed} then ${live.run} end`,
      order: sql<ServiceOrder | null>`case when ${changed} and (${live.revision} is null or ${backstage}) then ${plan.order} end`,
    })
    .from(plan)
    .leftJoin(live, runKey(options, parsed.data))
    .where(and(visible({ ...options, rights: actor.rights }), visibleRun(actor.rights)));
  if (!row || (!row.scheduled && !backstage)) {
    return null;
  }
  const sync = { now: row.now, stamp: row.stamp };
  if (row.stamp === known) {
    return sync;
  }
  const planned =
    row.scheduled && row.order ? prepareRun({ ...row, order: row.order, serviceId }) : undefined;
  const run = row.run ?? planned;
  if (!run || (!row.scheduled && run.status !== 'ended')) {
    return null;
  }
  return {
    ...sync,
    board: liveBoard(run, { userId, device, backstage, canDirect, planned }),
  };
}

async function nowAfterLocks(db: DbExecutor) {
  const [clock] = await db.select({ now: databaseTime }).from(sql`(values (1)) as clock`);
  if (!clock) {
    throw new Error('Missing database clock');
  }
  return clock.now;
}

export async function changeLive(
  options: Scope & { input: unknown },
): Promise<'ok' | 'unavailable' | 'conflict'> {
  const { churchId, userId, planId, rights } = options;
  const parsed = change.safeParse(options.input);
  if (!parsed.success || !rights.canViewBackstage) {
    return 'unavailable';
  }
  const { serviceId, start, device, token, command } = parsed.data;
  return await options.db.transaction(async (db) => {
    // Serialize even the first start with edits, cancellation and completion.
    const [record] = await db
      .select({
        clocks: serviceStarts,
        serviceTypeId: plan.serviceTypeId,
        order: command.type === 'start' ? plan.order : sql<null>`null`,
        version: plan.version,
        timezone: plan.timezone,
      })
      .from(plan)
      .where(visible({ ...options, rights: await currentRights({ ...options, db }) }))
      .for('update');
    if (!record || record.clocks[serviceId] !== start) {
      return 'unavailable';
    }
    const accounts = await roster({ db, churchId, lock: 'assignment' }, [userId]);
    const account = accounts.get(userId);
    if (!account?.rights.canViewBackstage || !permitsType(account.rights, record.serviceTypeId)) {
      return 'unavailable';
    }
    const actor = {
      userId,
      name: account.name,
      device,
      canDirect: rights.canDirect && account.rights.canDirect,
    };
    const [saved] = await db
      .select({ run: live.run })
      .from(live)
      .where(runKey(options, parsed.data));
    if (saved && !permitsType(account.rights, saved.run.serviceTypeId ?? '')) {
      return 'unavailable';
    }
    const run =
      saved?.run ?? (record.order && prepareRun({ ...record, order: record.order, serviceId }));
    if (!run || run.token !== token) {
      return 'conflict';
    }
    const result = applyCommand(run, { command, actor, now: await nowAfterLocks(db) });
    if (result !== 'ok') {
      return result;
    }
    const values = {
      run: { ...run, serviceTypeId: run.serviceTypeId ?? record.serviceTypeId },
      revision: crypto.randomUUID(),
    };
    await db
      .insert(live)
      .values({ churchId, planId, serviceId, start, ...values })
      .onConflictDoUpdate({
        target: [live.churchId, live.planId, live.serviceId, live.start],
        set: values,
      });
    return 'ok';
  });
}

// The caller holds the plan lock. Order edits leave running services intact.
export async function closeRemovedRuns(scope: ChurchScope, planId: string) {
  const rows = await scope.db
    .select({
      run: live.run,
      start: live.start,
      serviceId: live.serviceId,
    })
    .from(live)
    .innerJoin(plan, and(eq(live.planId, plan.id), eq(live.churchId, plan.churchId)))
    .where(
      and(
        eq(live.churchId, scope.churchId),
        eq(live.planId, planId),
        sql`${live.run}->>'status' <> 'ended'`,
        sql`(${plan.cancelled} or ${plan.archived} or
      (${serviceStarts}->>${live.serviceId})::numeric is distinct from ${live.start})`,
      ),
    );
  if (rows.length) {
    const now = await nowAfterLocks(scope.db);
    await Promise.all(
      rows.map(async (row) => {
        endRun(row.run, now);
        await scope.db
          .update(live)
          .set({ run: row.run, revision: crypto.randomUUID() })
          .where(runKey({ churchId: scope.churchId, planId }, row));
      }),
    );
  }
}
