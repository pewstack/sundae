import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, isNotNull, or, sql } from 'drizzle-orm';
import type {
  Position,
  PlanEdit,
  PlannerChange,
  PlannerResult,
  ServiceOrder,
  ServiceType,
  TeamCalls,
} from '../../contracts';
import { copySchedule, reconcileOrder, validOrderScope } from '../../Order';
import { canChangePlan } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { planChanges, requiresSongsToPublish } from '../../Publication';
import { chronological } from '../../Schedule';
import { plannerChangeSchema } from '../../validations';
import { serviceScope, validLeaders, slotMinutes } from '../../Volunteers';
import {
  plannerCompletionTable as completion,
  plannerPositionTable as position,
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as serviceType,
  plannerTemplateTable as template,
} from '../index';
import { calendarRevision } from './Calendar';
import { draftPositions } from './Ministries';
import type { Scope } from './Music';
import { appendMusic, reusableOrder, validPins } from './Music';
import { notifyPlan } from './ScheduleNotices';
import {
  definition,
  lockPlanAccess,
  locksSchedule,
  positionsFor,
  resolveLeaders,
  roster,
} from './Volunteers';

async function saveType(scope: Scope, edit: ServiceType): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { id, version, ...fields } = edit;
  if (version === 0) {
    await db.insert(serviceType).values({ ...fields, churchId, id });
    return 'ok';
  }
  const [updated] = await db
    .update(serviceType)
    .set({ ...fields, version: version + 1 })
    .where(
      and(
        eq(serviceType.churchId, churchId),
        eq(serviceType.id, id),
        eq(serviceType.version, version),
      ),
    )
    .returning({ id: serviceType.id });
  return updated ? 'ok' : 'conflict';
}

// Round-trip every local clock through the same time zone database used by the list.
// A spring-forward gap would otherwise silently move a rehearsal or a copied service.
async function validClocks(db: DbExecutor, edit: PlanEdit) {
  const result = await db.execute(sql`
    SELECT 1 FROM (
      SELECT ${edit.date}::date + (slot->>'dayOffset')::int + (slot->>'time')::time AS local_time
      FROM jsonb_array_elements(${JSON.stringify(edit.times)}::jsonb) AS slot
    ) AS schedule
    WHERE (local_time AT TIME ZONE ${edit.timezone}) AT TIME ZONE ${edit.timezone} <> local_time
    LIMIT 1
  `);
  return result.rows.length === 0;
}

function planTarget(churchId: string, target: { id: string; version: number }) {
  return and(eq(plan.churchId, churchId), eq(plan.id, target.id), eq(plan.version, target.version));
}

async function insertPlan(
  scope: Scope,
  edit: Omit<PlanEdit, 'version'> & {
    order?: ServiceOrder;
    positions?: Position[];
    teamCalls?: TeamCalls;
  },
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { id, positions: _positions, ...fields } = edit;
  if (fields.order && !validOrderScope(fields.order, fields.times)) {
    return 'invalid_order';
  }
  const slots = await draftPositions(scope, edit);
  if (typeof slots === 'string') {
    return slots;
  }
  await db.insert(plan).values({ ...fields, churchId, id });
  if (slots.length) {
    await db.insert(position).values(slots.map((row) => ({ ...row, churchId, planId: id })));
  }
  return 'ok';
}

// Service selections must stay meaningful. A removed call simply stops applying at every level.
async function removeCallRules(
  scope: Scope,
  options: {
    current: typeof plan.$inferSelect;
    times: PlanEdit['times'];
  },
) {
  const { current, times } = options;
  const kept = new Set(times.filter((slot) => slot.kind !== 'service').map((slot) => slot.id));
  const removed = current.times.filter((slot) => slot.kind !== 'service' && !kept.has(slot.id));
  if (!removed.length) {
    return current.teamCalls;
  }
  const ids = sql`ARRAY[${sql.join(
    removed.map((slot) => sql`${slot.id}`),
    sql`, `,
  )}]::text[]`;
  await scope.db
    .update(position)
    .set({
      calls: sql`nullif(${position.calls} - ${ids}, '{}'::jsonb)`,
      attendance: sql`nullif(${position.attendance} - ${ids}, '{}'::jsonb)`,
    })
    .where(and(eq(position.churchId, scope.churchId), eq(position.planId, current.id)));
  return Object.fromEntries(
    Object.entries(current.teamCalls).map(([id, calls]) => [
      id,
      Object.fromEntries(Object.entries(calls).filter(([key]) => kept.has(key))),
    ]),
  );
}

async function retireOffers(scope: Scope, id: string) {
  await scope.db
    .update(position)
    .set({ signupId: null, substitute: null })
    .where(
      and(
        eq(position.churchId, scope.churchId),
        eq(position.planId, id),
        or(isNotNull(position.signupId), isNotNull(position.substitute)),
      ),
    );
}

async function savePlan(
  scope: Scope,
  edit: PlanEdit & { order?: ServiceOrder; positions?: Position[]; teamCalls?: TeamCalls },
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { id, version, positions, ...fields } = edit;
  if (!(await validClocks(db, edit))) {
    return 'invalid_time';
  }
  fields.times = chronological(fields.times);
  if (version === 0) {
    return await insertPlan(scope, { id, ...fields, positions });
  }
  const target = and(planTarget(churchId, edit), eq(plan.archived, false));
  const [current] = await db.select().from(plan).where(target).for('update');
  if (!current) {
    return 'conflict';
  }
  const required = await positionsFor(scope, id);
  const services = new Set(
    fields.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id),
  );
  if (required.some((row) => serviceScope(row)?.some((key) => !services.has(key)))) {
    return 'position_in_use';
  }
  if (
    current.serviceTypeId !== fields.serviceTypeId &&
    typeof (await draftPositions(scope, {
      serviceTypeId: fields.serviceTypeId,
      positions: required,
    })) === 'string'
  ) {
    return 'team_unlinked';
  }
  const scheduleChanged =
    current.date !== fields.date ||
    current.timezone !== fields.timezone ||
    current.venue !== fields.venue ||
    current.times.length !== fields.times.length ||
    current.times.some((slot, index) => {
      const next = fields.times[index];
      return (
        !next ||
        slot.id !== next.id ||
        slot.dayOffset !== next.dayOffset ||
        slot.time !== next.time ||
        slot.kind !== next.kind ||
        slot.optIn !== next.optIn ||
        slotMinutes(slot) !== slotMinutes(next)
      );
    });
  // Accepted positions lock the schedule. A new acceptance stamps the edited times and venue.
  if (scheduleChanged && required.some(locksSchedule)) {
    return 'schedule_locked';
  }
  const order = reconcileOrder(current.order, fields.times);
  if (!order) {
    return 'service_in_use';
  }
  if (!validOrderScope(order, fields.times)) {
    return 'invalid_order';
  }
  const teamCalls = await removeCallRules(scope, { current, times: fields.times });
  const [updated] = await db
    .update(plan)
    .set({ ...fields, teamCalls, order, version: version + 1 })
    .where(target)
    .returning({ id: plan.id });
  if (!updated) {
    return 'conflict';
  }
  if (scheduleChanged || current.serviceTypeId !== fields.serviceTypeId) {
    await retireOffers(scope, id);
  }
  // A declined request must not expose the new draft schedule to the previous volunteer.
  if (scheduleChanged && required.some((row) => row.status === 'declined')) {
    await db
      .update(position)
      .set({
        attendance: null,
        userId: null,
        membership: null,
        status: null,
        respondedAt: null,
        requestId: null,
        declineReason: null,
        declinedUsers: null,
      })
      .where(
        and(
          eq(position.churchId, churchId),
          eq(position.planId, id),
          eq(position.status, 'declined'),
        ),
      );
  }
  return 'ok';
}

async function validMembers(
  scope: Scope,
  orders: { order: ServiceOrder; previousOrder: ServiceOrder },
) {
  const { order, previousOrder } = orders;
  const previous = new Map(previousOrder.items.map((row) => [row.id, row.memberId]));
  const direct = order.items.flatMap((item) =>
    item.memberId
      ? [{ item, memberId: item.memberId, changed: item.memberId !== previous.get(item.id) }]
      : [],
  );
  if (!direct.length) {
    return true;
  }
  const changed = direct.some((credit) => credit.changed);
  const actor = changed ? scope.coordinatorId : undefined;
  if (changed && (!actor || scope.songs?.userId !== actor)) {
    return false;
  }
  const ids = direct.map((credit) => credit.memberId);
  const accounts = actor
    ? await roster({ ...scope, lock: 'credit' }, [actor, ...ids])
    : await roster(scope, ids);
  if (actor) {
    const coordinator = accounts.get(actor);
    if (!coordinator?.rights.canViewTeam || !coordinator.canReadSongs) {
      return false;
    }
  }
  for (const credit of direct) {
    const name = accounts.get(credit.memberId)?.name;
    if (credit.changed && !name) {
      return false;
    }
    credit.item.leader = name ?? '';
  }
  return true;
}

async function saveOrder(
  scope: Scope,
  change: Extract<PlannerChange, { type: 'order' | 'importCollection' | 'appendSong' }>,
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const target = and(planTarget(churchId, change), eq(plan.archived, false));
  const [current] = await db
    .select({ times: plan.times, order: plan.order, cancelled: plan.cancelled })
    .from(plan)
    .where(target)
    .for('update');
  if (!current) {
    return 'conflict';
  }
  const access =
    current.cancelled || (change.type === 'order' && change.order.chartDetailsHidden)
      ? { ...scope, songs: undefined }
      : scope;
  let order: ServiceOrder;
  if (change.type === 'order') {
    // Songs access can change without advancing the draft version.
    const { chartDetailsHidden: _hidden, ...submitted } = change.order;
    if (!(await validPins(access, { current: current.order, next: submitted }))) {
      return 'invalid_chart';
    }
    order = submitted;
  } else {
    const appended = await appendMusic(scope, { order: current.order, change });
    if (typeof appended === 'string') {
      return appended;
    }
    order = appended;
  }
  if (!validOrderScope(order, current.times)) {
    return 'invalid_order';
  }
  if (!(await validMembers(access, { order, previousOrder: current.order }))) {
    return 'invalid_order';
  }
  if (order.items.some((item) => item.positionId)) {
    if (!validLeaders(order, await positionsFor(scope, change.id))) {
      return 'invalid_order';
    }
    for (const item of order.items) {
      if (item.positionId) {
        item.leader = '';
      }
    }
  }
  const [updated] = await db
    .update(plan)
    .set({ order, version: change.version + 1 })
    .where(target)
    .returning({ id: plan.id });
  return updated ? 'ok' : 'conflict';
}

async function reusePlan(
  scope: Scope,
  change: Extract<PlannerChange, { type: 'copy' | 'saveTemplate' }>,
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const [source] = await db.select().from(plan).where(planTarget(churchId, change)).for('share');
  if (!source) {
    return 'conflict';
  }
  const { serviceTypeId, timezone, venue, title, theme, scripture, notes } = source;
  const order = await reusableOrder(scope, source.order);
  const positions = await positionsFor(scope, source.id);
  const defaults = {
    serviceTypeId,
    timezone,
    venue,
    ...copySchedule({
      times: source.times,
      teamCalls: source.teamCalls,
      order,
      positions: positions.map(definition),
    }),
  };
  if (change.type === 'saveTemplate') {
    if (typeof (await draftPositions(scope, defaults)) === 'string') {
      return 'team_unlinked';
    }
    if (!validOrderScope(defaults.order, defaults.times)) {
      return 'invalid_order';
    }
    await db
      .insert(template)
      .values({ ...defaults, churchId, id: crypto.randomUUID(), name: change.name });
    return 'ok';
  }
  if (source.date === change.date) {
    return 'invalid';
  }
  return await savePlan(scope, {
    ...defaults,
    id: change.newId,
    version: 0,
    date: change.date,
    title,
    theme,
    series: source.series,
    season: source.season,
    speaker: source.speaker,
    worshipLeader: source.worshipLeader,
    scripture,
    notes,
  });
}

type ChangeScope = Scope & { userId: string; publisher?: { id: string; name: string } };

export async function publishPlan(
  scope: ChangeScope,
  change: Extract<PlannerChange, { type: 'publish' }>,
): Promise<PlannerResult> {
  const { db, churchId, publisher } = scope;
  if (!publisher) {
    return 'unavailable';
  }
  // Serialize publication, edits and withdrawals on the same draft row.
  const target = planTarget(churchId, change);
  const [draft] = await db.select().from(plan).where(target).for('update');
  if (!draft || draft.archived || draft.cancelled) {
    return 'conflict';
  }
  const [type] = await db
    .select({ name: serviceType.name })
    .from(serviceType)
    .where(
      and(
        eq(serviceType.churchId, churchId),
        eq(serviceType.id, draft.serviceTypeId),
        eq(serviceType.version, change.serviceTypeVersion),
      ),
    )
    .for('share');
  if (!type) {
    return 'conflict';
  }
  const [previous] = await db
    .select()
    .from(publication)
    .where(and(eq(publication.churchId, churchId), eq(publication.id, change.id)))
    .for('update');
  const access = await lockPlanAccess(scope);
  if (!access?.canPublish) {
    return 'unavailable';
  }
  if (!access.songs && requiresSongsToPublish(draft.order, previous?.order)) {
    return 'songs_review_required';
  }
  if (previous) {
    const completed = await db
      .select({ id: completion.serviceId })
      .from(completion)
      .where(and(eq(completion.churchId, churchId), eq(completion.planId, change.id)));
    if (
      completed.some(
        ({ id }) =>
          previous.date !== draft.date ||
          previous.timezone !== draft.timezone ||
          !draft.times.some(
            (slot) =>
              slot.id === id &&
              slot.kind === 'service' &&
              slot.dayOffset === previous.times.find((time) => time.id === id)?.dayOffset &&
              slot.time === previous.times.find((time) => time.id === id)?.time,
          ),
      )
    ) {
      return 'completed_time';
    }
  }
  const { order, leaders } = await resolveLeaders(access, draft);
  if (!validOrderScope(order, draft.times)) {
    return 'invalid_order';
  }
  // Account names and church access can change outside the draft version.
  const linked = order.items.filter((item) => item.positionId ?? item.memberId);
  if (linked.some((item, index) => item.leader !== change.reviewedLeaders?.[index])) {
    return 'conflict';
  }
  const {
    teamCalls: _teamCalls,
    calendarVersion: _calendarVersion,
    calendarUpdatedAt: _calendarUpdatedAt,
    ...fields
  } = draft;
  const next = {
    ...fields,
    order,
    leaders,
    serviceName: type.name,
    version: change.version + 1,
  };
  const changes = planChanges(next, previous);
  if (!changes.length) {
    return 'conflict';
  }
  const approved = {
    ...next,
    changes,
    author: publisher.name,
    authorId: publisher.id,
    publishedAt: new Date(),
  };
  await db
    .insert(publication)
    .values(approved)
    .onConflictDoUpdate({
      target: [publication.churchId, publication.id],
      set: approved,
    });
  await db.update(plan).set({ version: next.version }).where(target);
  if (change.notify) {
    await notifyPlan(scope, {
      id: next.id,
      date: next.date,
      version: next.version,
      next,
      previous,
    });
  }
  return 'ok';
}

async function changeStatus(
  scope: ChangeScope,
  change: Extract<PlannerChange, { type: 'cancel' | 'archive' }>,
): Promise<PlannerResult> {
  const { db, churchId, userId, publisher } = scope;
  const target = and(
    planTarget(churchId, change),
    change.type === 'cancel' ? eq(plan.archived, false) : undefined,
  );
  const [draft] = await db
    .select({
      version: plan.version,
      date: plan.date,
      calendarUpdatedAt: plan.calendarUpdatedAt,
      cancelled: plan.cancelled,
      archived: plan.archived,
    })
    .from(plan)
    .where(target)
    .for('update');
  if (!draft) {
    return 'conflict';
  }
  const approved = and(eq(publication.churchId, churchId), eq(publication.id, change.id));
  const [published] = await db
    .select({ id: publication.id })
    .from(publication)
    .where(approved)
    .for('update');
  const access = await lockPlanAccess({ db, churchId, userId, publisher });
  if (!access?.canChangeStatus || (published && !access.canPublish)) {
    return 'unavailable';
  }
  // Apply only the explicit status change to members, never pending edits.
  const flags =
    change.type === 'cancel' ? { cancelled: change.cancelled } : { archived: change.archived };
  const status = { ...flags, version: change.version + 1 };
  const visibilityChanged =
    change.type === 'cancel'
      ? draft.cancelled !== change.cancelled
      : draft.archived !== change.archived;
  await db
    .update(plan)
    .set({ ...status, ...(visibilityChanged && calendarRevision(draft)) })
    .where(target);
  if (visibilityChanged) {
    await retireOffers(scope, change.id);
  }
  if (published) {
    await db.update(publication).set(status).where(approved);
  }
  if (change.type === 'cancel' && change.cancelled && change.notify && visibilityChanged) {
    await notifyPlan(scope, { id: change.id, date: draft.date, version: status.version });
  }
  return 'ok';
}

async function applyChange(scope: ChangeScope, change: PlannerChange): Promise<PlannerResult> {
  const { db, churchId } = scope;
  if (change.type === 'serviceType') {
    return await saveType(scope, change.serviceType);
  }
  if (change.type === 'plan') {
    return await savePlan(scope, change.plan);
  }
  if (
    change.type === 'order' ||
    change.type === 'importCollection' ||
    change.type === 'appendSong'
  ) {
    return await saveOrder(scope, change);
  }
  if (change.type === 'copy' || change.type === 'saveTemplate') {
    return await reusePlan(scope, change);
  }
  if (change.type === 'useTemplate') {
    const [source] = await db
      .select()
      .from(template)
      .where(and(eq(template.churchId, churchId), eq(template.id, change.id)));
    if (!source) {
      return 'unavailable';
    }
    const { serviceTypeId, timezone, venue } = source;
    return await savePlan(scope, {
      id: change.newId,
      version: 0,
      date: change.date,
      serviceTypeId,
      timezone,
      venue,
      title: '',
      theme: '',
      scripture: '',
      notes: '',
      ...copySchedule({
        times: source.times,
        teamCalls: source.teamCalls,
        positions: source.positions,
        order: await reusableOrder(scope, source.order),
      }),
    });
  }
  return change.type === 'publish'
    ? await publishPlan(scope, change)
    : await changeStatus(scope, change);
}

/**
 * Commits a validated edit against the version the leader opened.
 * @param options Verified church scope and request data.
 * @returns The result of the attempted change.
 */
export async function changePlanner(options: {
  db: Database;
  churchId: string;
  userId: string;
  rights: PlannerRights;
  coordinatorId?: string;
  songs?: Scope['songs'];
  publisher?: ChangeScope['publisher'];
  change: unknown;
}): Promise<PlannerResult> {
  if (!options.rights.canViewDrafts) {
    return 'unavailable';
  }
  const parsed = plannerChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  if (!canChangePlan(options.rights, parsed.data)) {
    return 'unavailable';
  }
  try {
    return await options.db.transaction(
      async (db) =>
        await applyChange(
          {
            db,
            churchId: options.churchId,
            userId: options.userId,
            songs: options.songs,
            coordinatorId: options.coordinatorId,
            publisher: options.publisher,
          },
          parsed.data,
        ),
    );
  } catch (error) {
    const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
    if (cause && 'code' in cause) {
      if (cause.code === '23503') {
        return 'invalid';
      }
      if (cause.code === '23505') {
        if ('constraint' in cause && cause.constraint === 'planner_template_name_idx') {
          return 'duplicate_template';
        }
        return 'constraint' in cause && cause.constraint === 'planner_service_type_name_idx'
          ? 'duplicate_type'
          : 'conflict';
      }
    }
    throw error;
  }
}
