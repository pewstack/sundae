import type { Database, DbExecutor } from '@sundae/libs/db';
import {
  and,
  DrizzleQueryError,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  or,
  sql,
} from 'drizzle-orm';
import type {
  Position,
  MediaPin,
  PlanEdit,
  PlannerChange,
  PlannerResult,
  RescheduleReview,
  ServiceOrder,
  ServiceType,
  TeamCalls,
} from '../../contracts';
import { attachmentLimit } from '../../contracts/Media';
import { copySchedule, reconcileOrder, validOrderScope } from '../../Order';
import { canChangePlan, permitsType } from '../../permissions';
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
import { currentRights, planFilter, typeFilter } from './Access';
import { calendarRevision } from './Calendar';
import { prepareDraft } from './Draft';
import { closeRemovedRuns } from './Live';
import { draftPositions, serviceTypeMoveError } from './Ministries';
import type { Scope } from './Music';
import { appendMusic, reusableOrder, validPins } from './Music';
import { saveNote } from './Notes';
import { applyImpact, changedSchedule, reviewImpact, scheduleImpact } from './Reschedule';
import { notifyPlan } from './ScheduleNotices';
import { scheduleStarts } from './Slots';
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

async function retireOffers(scope: Scope, target: { id: string; positions?: string[] }) {
  await scope.db
    .update(position)
    .set({ signupId: null, substitute: null })
    .where(
      and(
        eq(position.churchId, scope.churchId),
        eq(position.planId, target.id),
        target.positions ? inArray(position.id, target.positions) : undefined,
        or(isNotNull(position.signupId), isNotNull(position.substitute)),
      ),
    );
}

type Editor = ChangeScope & { rights: PlannerRights; locale?: string };
type Approval = Extract<PlannerChange, { type: 'plan' }>['review'];

async function movesCompletedService(scope: Scope, previous: PlanEdit, edit: PlanEdit) {
  const completed = await scope.db
    .select({ id: completion.serviceId })
    .from(completion)
    .where(and(eq(completion.churchId, scope.churchId), eq(completion.planId, edit.id)));
  return completed.some(({ id }) => {
    const original = previous.times.find((time) => time.id === id);
    const next = edit.times.find((time) => time.id === id);
    return (
      previous.date !== edit.date ||
      previous.timezone !== edit.timezone ||
      !original ||
      next?.kind !== 'service' ||
      next.dayOffset !== original.dayOffset ||
      next.time !== original.time ||
      slotMinutes(next) !== slotMinutes(original)
    );
  });
}

async function prepareEdit(scope: Editor, fields: PlanEdit) {
  const { db, churchId } = scope;
  const { id } = fields;
  const target = and(planTarget(churchId, fields), eq(plan.archived, false));
  const [current] = await db
    .select({ ...getTableColumns(plan), starts: scheduleStarts })
    .from(plan)
    .where(target)
    .for('update');
  if (!current) {
    return 'conflict' as const;
  }
  const required = await positionsFor(scope, id);
  const services = new Set(
    fields.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id),
  );
  if (required.some((row) => serviceScope(row)?.some((key) => !services.has(key)))) {
    return 'position_in_use' as const;
  }
  const changed = changedSchedule(current, fields);
  const impact = changed
    ? scheduleImpact({ current, next: fields, positions: required })
    : undefined;
  if (current.serviceTypeId !== fields.serviceTypeId) {
    // Reschedule review checks changed duties. The rest must still qualify at the destination.
    const affected = new Set(impact?.affected.map(({ row }) => row.id));
    const assignments = required.filter(
      (row) => !affected.has(row.id) && (locksSchedule(row) || row.status === 'assigned'),
    );
    const error = await serviceTypeMoveError(scope, {
      serviceTypeId: fields.serviceTypeId,
      positions: required,
      assignments,
    });
    if (error) {
      return error;
    }
  }
  const order = reconcileOrder(current.order, fields.times);
  if (!order) {
    return 'service_in_use' as const;
  }
  if (!validOrderScope(order, fields.times)) {
    return 'invalid_order' as const;
  }
  if (changed) {
    // Completion writers serialize on the published row, independently of draft versions.
    const [approved] = await db
      .select()
      .from(publication)
      .where(and(eq(publication.churchId, churchId), eq(publication.id, id)))
      .for('share');
    if (approved && (await movesCompletedService(scope, approved, fields))) {
      return 'completed_time' as const;
    }
  }
  const review = impact?.affected.some(
    ({ row }) => locksSchedule(row) || row.status === 'assigned',
  );
  return { target, current, order, impact, review };
}

async function permitsChange(scope: Editor, change: PlannerChange) {
  const { db, churchId } = scope;
  const existing =
    change.type === 'plan'
      ? change.plan.version && change.plan.id
      : change.type !== 'serviceType' && change.type !== 'useTemplate' && change.id;
  // A queued edit must see access changes committed while it waited for the plan.
  if (existing) {
    await db
      .select({ id: plan.id })
      .from(plan)
      .where(and(eq(plan.churchId, churchId), eq(plan.id, existing)))
      .for('update');
  }
  const rights = await currentRights(scope);
  if (!canChangePlan(rights, change)) {
    return false;
  }
  if (!rights.restriction) {
    return true;
  }
  if (change.type === 'serviceType') {
    return change.serviceType.version > 0 && permitsType(rights, change.serviceType.id);
  }
  if (change.type === 'useTemplate') {
    const [row] = await db
      .select({ id: template.id })
      .from(template)
      .where(
        and(
          eq(template.churchId, churchId),
          eq(template.id, change.id),
          typeFilter(template.serviceTypeId, rights),
        ),
      );
    return Boolean(row);
  }
  if (change.type === 'plan') {
    if (!permitsType(rights, change.plan.serviceTypeId)) {
      return false;
    }
    if (!change.plan.version) {
      return true;
    }
  }
  const id = change.type === 'plan' ? change.plan.id : change.id;
  const [allowed] = await db
    .select({ id: plan.id })
    .from(plan)
    .where(and(eq(plan.churchId, churchId), eq(plan.id, id), planFilter(plan, rights)))
    .for('update');
  return Boolean(allowed);
}

export async function previewReschedule(options: {
  db: Database;
  churchId: string;
  userId: string;
  rights: PlannerRights;
  plan: unknown;
}): Promise<RescheduleReview | Exclude<PlannerResult, 'ok'>> {
  if (!options.rights.canEditDetails || !options.rights.canViewTeam) {
    return 'unavailable';
  }
  const parsed = plannerChangeSchema.safeParse({ type: 'plan', plan: options.plan });
  if (!parsed.success || parsed.data.type !== 'plan' || !parsed.data.plan.version) {
    return 'invalid';
  }
  const edit = parsed.data.plan;
  edit.times = chronological(edit.times);
  return await options.db.transaction(async (db) => {
    if (!(await validClocks(db, edit))) {
      return 'invalid_time';
    }
    const scope = { ...options, db };
    if (!(await permitsChange(scope, parsed.data))) {
      return 'unavailable';
    }
    const prepared = await prepareEdit(scope, edit);
    if (typeof prepared === 'string') {
      return prepared;
    }
    const { current, impact, review } = prepared;
    if (!impact || !review) {
      return 'conflict';
    }
    const result = await reviewImpact(scope, { impact, edit, cancelled: current.cancelled });
    return typeof result === 'string' ? result : result.preview;
  });
}

async function confirmImpact(
  scope: Editor,
  options: {
    edit: PlanEdit;
    approval?: Approval;
    prepared: Exclude<Awaited<ReturnType<typeof prepareEdit>>, string>;
  },
) {
  const { edit, approval, prepared } = options;
  const { impact, review, current } = prepared;
  if (!review || !impact) {
    return approval ? ('conflict' as const) : undefined;
  }
  if (!approval) {
    return scope.rights.canViewTeam ? ('review_schedule' as const) : ('reschedule_access' as const);
  }
  const reviewed = await reviewImpact(scope, { impact, edit, cancelled: current.cancelled });
  if (typeof reviewed === 'string') {
    return reviewed;
  }
  if (reviewed.preview.token !== approval.token) {
    return 'conflict' as const;
  }
  if (reviewed.preview.positions.some((row) => row.blocked)) {
    return 'reschedule_blocked' as const;
  }
  return reviewed;
}

async function savePlan(
  scope: Editor,
  edit: PlanEdit & { order?: ServiceOrder; positions?: Position[]; teamCalls?: TeamCalls },
  approval?: Approval,
): Promise<PlannerResult> {
  const { db } = scope;
  const { id, version, positions, ...fields } = edit;
  if (!(await validClocks(db, edit))) {
    return 'invalid_time';
  }
  edit.times = chronological(edit.times);
  fields.times = edit.times;
  if (approval && !version) {
    return 'invalid';
  }
  if (version === 0) {
    return await insertPlan(scope, { id, ...fields, positions });
  }
  const prepared = await prepareEdit(scope, edit);
  if (typeof prepared === 'string') {
    return prepared;
  }
  const { target, current, order, impact } = prepared;
  const reviewed = await confirmImpact(scope, { prepared, edit, approval });
  if (typeof reviewed === 'string') {
    return reviewed;
  }
  if (impact) {
    const error = await applyImpact(scope, {
      edit,
      impact,
      order,
      review: reviewed,
      reconfirm: approval?.reconfirm ?? false,
    });
    if (error) {
      return error;
    }
  }
  const teamCalls = await removeCallRules(scope, { current, times: fields.times });
  const calendarChanged = impact?.affected.some(({ row }) => row.status === 'accepted');
  await db
    .update(plan)
    .set({
      ...fields,
      teamCalls,
      order,
      version: version + 1,
      ...(calendarChanged && calendarRevision(current)),
    })
    .where(target);
  if (current.serviceTypeId !== fields.serviceTypeId) {
    await retireOffers(scope, { id });
  } else if (impact) {
    await retireOffers(scope, {
      id,
      positions: impact.duties.filter((duty) => duty.closeOffer).map(({ row }) => row.id),
    });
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

function orderMedia(options: {
  current: { order: ServiceOrder; media: MediaPin[] };
  order: ServiceOrder;
  repeat?: { source: string; copy: string };
}) {
  const { current, order, repeat } = options;
  const kept = new Set(order.items.map((row) => row.id));
  const media = current.media.filter((pin) => !pin.itemId || kept.has(pin.itemId));
  if (repeat) {
    if (
      !kept.has(repeat.source) ||
      !kept.has(repeat.copy) ||
      current.order.items.some((item) => item.id === repeat.copy)
    ) {
      return null;
    }
    const copied = media.filter((pin) => pin.itemId === repeat.source);
    media.push(...copied.map((pin) => ({ ...pin, itemId: repeat.copy })));
  }
  return media.length <= attachmentLimit ? media : null;
}

async function saveOrder(
  scope: Scope,
  change: Extract<PlannerChange, { type: 'order' | 'importCollection' | 'appendSong' }>,
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const target = and(planTarget(churchId, change), eq(plan.archived, false));
  const [current] = await db
    .select({
      times: plan.times,
      order: plan.order,
      cancelled: plan.cancelled,
      media: plan.media,
      extraNotes: plan.extraNotes,
    })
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
  const media = orderMedia({
    current,
    order,
    repeat: change.type === 'order' ? change.repeat : undefined,
  });
  if (!media) {
    return 'invalid_order';
  }
  const [updated] = await db
    .update(plan)
    .set({
      order,
      version: change.version + 1,
      media,
      extraNotes: current.extraNotes.filter(
        (note) => !note.itemId || order.items.some((item) => item.id === note.itemId),
      ),
    })
    .where(target)
    .returning({ id: plan.id });
  return updated ? 'ok' : 'conflict';
}

async function reusePlan(
  scope: Editor,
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
      media: source.media,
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
    .select({ name: serviceType.name, media: serviceType.media })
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
  if (previous && (await movesCompletedService(scope, previous, draft))) {
    return 'completed_time';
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
    cancellationVersion: _cancellationVersion,
    calendarVersion: _calendarVersion,
    calendarUpdatedAt: _calendarUpdatedAt,
    ...fields
  } = draft;
  const next = {
    ...fields,
    extraNotes: draft.extraNotes.filter((note) => note.audience !== 'private'),
    order,
    leaders,
    serviceName: type.name,
    media: [...type.media, ...draft.media],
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
  if (previous) {
    await closeRemovedRuns(scope, change.id);
  }
  await db.update(plan).set({ version: next.version }).where(target);
  if (change.notify) {
    await notifyPlan(scope, {
      id: next.id,
      date: next.date,
      times: next.times,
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
      times: plan.times,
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
  const cancellationChanged = change.type === 'cancel' && visibilityChanged;
  await db
    .update(plan)
    .set({
      ...status,
      ...(visibilityChanged && calendarRevision(draft)),
      ...(cancellationChanged && {
        cancellationVersion: change.cancelled ? status.version : null,
      }),
    })
    .where(target);
  if (visibilityChanged) {
    await retireOffers(scope, { id: change.id });
  }
  if (published) {
    await db.update(publication).set(status).where(approved);
    await closeRemovedRuns(scope, change.id);
  }
  if (cancellationChanged && change.cancelled && change.notify) {
    await notifyPlan(scope, {
      id: change.id,
      date: draft.date,
      times: draft.times,
      version: status.version,
    });
  }
  return 'ok';
}

async function applyChange(scope: Editor, change: PlannerChange): Promise<PlannerResult> {
  if (!(await permitsChange(scope, change))) {
    return 'unavailable';
  }
  if (change.type === 'note') {
    return await saveNote(scope, change);
  }
  const { db, churchId } = scope;
  if (change.type === 'serviceType') {
    return await saveType(scope, change.serviceType);
  }
  if (change.type === 'plan') {
    const { basis, plan: edit } = change;
    if (basis) {
      if (change.review || edit.version !== 0) {
        return 'invalid';
      }
      const [type] = await db
        .select()
        .from(serviceType)
        .where(and(eq(serviceType.churchId, churchId), eq(serviceType.id, edit.serviceTypeId)))
        .for('share');
      if (!type) {
        return 'conflict';
      }
      const base = await prepareDraft(
        { ...scope, rights: await currentRights(scope) },
        { type, plan: edit, basis },
      );
      if (typeof base === 'string') {
        return base;
      }
      if (base.date === edit.date) {
        return 'invalid';
      }
      return await savePlan(scope, { ...edit, ...copySchedule(base.schedule) });
    }
    return await savePlan(scope, change.plan, change.review);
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
        media: source.media,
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
  locale?: string;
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
            rights: options.rights,
            locale: options.locale,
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
