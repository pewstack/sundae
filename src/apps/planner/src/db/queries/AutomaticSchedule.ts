import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type {
  AutomaticInput,
  AutomaticResult,
  AutomaticReview,
  AutomaticSelection,
} from '../../contracts';
import { canAssignPosition, mayAssign } from '../../permissions';
import { chronological } from '../../Schedule';
import { automaticSchema } from '../../validations';
import type { LeaderOrder } from '../../Volunteers';
import { dutyScopeError } from '../../Volunteers';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';
import { permitsPlans } from './Access';
import { coverageDuty } from './Coverage';
import { digest } from './Digest';
import { staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import { audience, identity, member as teamMember } from './Notices';
import type { Opening } from './RankVolunteers';
import { opening, ranking } from './RankVolunteers';
import { scheduleStarts } from './Slots';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, lockVolunteers, positionsFor, vacant } from './Volunteers';

type Selection =
  | (Pick<AutomaticSelection, 'plans'> & { type: 'review' | 'apply' })
  | Extract<AutomaticInput, { type: 'undo' }>;

async function selectedPlans(scope: ChurchScope, input: Selection) {
  const ids = input.type === 'undo' ? input.planIds : input.plans.map((row) => row.id);
  const query = scope.db
    .select({
      id: plan.id,
      title: plan.title,
      version: plan.version,
      date: plan.date,
      timezone: plan.timezone,
      serviceTypeId: plan.serviceTypeId,
      teamCalls: plan.teamCalls,
      times: plan.times,
      starts: scheduleStarts,
    })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        inArray(plan.id, ids),
      ),
    )
    .orderBy(plan.id);
  const rows = input.type === 'review' ? await query : await query.for('update');
  if (
    rows.length !== ids.length ||
    (input.type !== 'undo' &&
      rows.some(
        (row) =>
          !input.plans.some((target) => target.id === row.id && target.version === row.version),
      ))
  ) {
    return null;
  }
  return new Map(rows.map((row) => [row.id, row]));
}

export type StaffingContext = {
  drafts: NonNullable<Awaited<ReturnType<typeof selectedPlans>>>;
  positions: PositionRow[];
  data: Audience;
  actor: Account;
};

export async function staffingContext(
  scope: ChurchScope & { userId: string },
  input: Selection,
): Promise<StaffingContext | 'conflict' | 'unavailable'> {
  const drafts = await selectedPlans(scope, input);
  if (!drafts) {
    return 'conflict';
  }
  const data = await audience(scope, input.type === 'review' ? undefined : 'assignment');
  const actor = data.accounts.get(scope.userId);
  const ids = [...drafts.keys()];
  if (
    !actor ||
    !mayAssign(actor.rights) ||
    !(await permitsPlans(scope, { rights: actor.rights, ids }))
  ) {
    return 'unavailable';
  }
  const positions = await positionsFor(scope, ids);
  return { actor, data, drafts, positions };
}

export function permitted(context: StaffingContext, row: PositionRow) {
  const { actor, data, drafts } = context;
  const draft = drafts.get(row.planId);
  if (!draft) {
    return false;
  }
  const access = staffingAccess({
    teams: data.teams,
    target: row,
    serviceTypeId: draft.serviceTypeId,
    userId: actor.userId,
  });
  return !access.unlinked && canAssignPosition(actor.rights, access.led);
}

type Change = { slot: Opening; person: Account };
type Review = { review: AutomaticReview; changes: Change[] };

async function prepare(
  scope: ChurchScope,
  context: StaffingContext,
  input: AutomaticSelection,
): Promise<Review | null> {
  const { drafts, positions, data, actor } = context;
  const now = Date.now();
  const choices = new Map(input.choices.map((choice) => [choice.positionId, choice.userId]));
  const openings = positions.flatMap((row) => {
    const draft = drafts.get(row.planId);
    if (!draft || (!vacant(row) && row.status !== 'declined')) {
      return [];
    }
    const slot = opening({ data, draft, row, now });
    return slot ? [{ ...slot, draft }] : [];
  });
  const available = new Set(openings.map((slot) => slot.row.id));
  if (input.choices.some((choice) => !available.has(choice.positionId))) {
    return null;
  }
  const { rank, reserve, warnings } = await ranking(scope, {
    data,
    openings,
    now,
    rights: actor.rights,
  });
  // Honor explicit choices first, then protect roles with the fewest viable
  // volunteers. For equal pools, fill the role needing more people together.
  const demand = new Map<string, number>();
  const ordered = openings
    .map((slot) => {
      const key = JSON.stringify([slot.row.teamPositionId, slot.duty]);
      const fixed = choices.has(slot.row.id);
      if (!fixed) {
        demand.set(key, (demand.get(key) ?? 0) + 1);
      }
      return { slot, key, size: fixed ? -1 : rank(slot).candidates.length };
    })
    .toSorted(
      (a, b) =>
        a.size - b.size ||
        a.slot.draft.date.localeCompare(b.slot.draft.date) ||
        a.slot.draft.id.localeCompare(b.slot.draft.id) ||
        (demand.get(b.key) ?? 0) - (demand.get(a.key) ?? 0) ||
        a.slot.seat - b.slot.seat ||
        a.slot.row.id.localeCompare(b.slot.row.id),
    );
  const seats: AutomaticReview['seats'] = [];
  const changes: Change[] = [];
  for (const { slot } of ordered) {
    const { row, draft } = slot;
    const { candidates, reason, gap } = rank(slot);
    const choice = choices.get(row.id);
    const selected = choice === undefined ? candidates[0]?.userId : choice;
    if (selected) {
      const person = slot.people.find((member) => member.userId === selected);
      if (!person || !candidates.some((candidate) => candidate.userId === selected)) {
        return null;
      }
      reserve(slot, selected);
      changes.push({ slot, person });
    }
    seats.push({
      planId: draft.id,
      date: draft.date,
      title: draft.title,
      timezone: draft.timezone,
      positionId: row.id,
      team: row.group ?? '',
      name: row.name,
      seat: slot.seat,
      times: chronological(slot.times).map(({ time, kind, dayOffset }) => ({
        time,
        kind,
        dayOffset,
      })),
      candidates,
      selected: selected ?? undefined,
      reason: choice === undefined ? reason : undefined,
      gap: choice === null ? 'auto_skipped' : gap,
    });
  }
  // Later choices can satisfy or introduce a household preference on an earlier seat.
  const byPosition = new Map(changes.map(({ slot }) => [slot.row.id, slot]));
  for (const seat of seats) {
    const slot = byPosition.get(seat.positionId);
    const selected = seat.candidates.find((candidate) => candidate.userId === seat.selected);
    if (slot && selected) {
      selected.preferences = warnings({ ...slot.duty, userId: selected.userId }).preferences;
    }
  }
  const fingerprint = await digest(
    JSON.stringify([
      scope.churchId,
      identity(actor),
      input.plans,
      input.teamId,
      input.choices,
      seats,
      changes.map(({ slot, person }) => [
        slot.duty,
        identity(person),
        slot.duty.teamId && data.teams.get(slot.duty.teamId)?.version,
      ]),
    ]),
  );
  return { review: { seats, fingerprint }, changes };
}

export async function advance(scope: ChurchScope, ids: string[]) {
  await scope.db
    .update(plan)
    .set({ version: sql`${plan.version} + 1` })
    .where(and(eq(plan.churchId, scope.churchId), inArray(plan.id, ids)));
}

async function assignmentScopeError(
  scope: ChurchScope,
  options: { context: StaffingContext; changes: Change[] },
) {
  const narrowed = new Map<string, PositionRow>();
  for (const { slot } of options.changes) {
    if (slot.services) {
      narrowed.set(slot.row.id, { ...slot.row, ...slot.services });
    }
  }
  if (!narrowed.size) {
    return null;
  }
  // The plans are already locked. Fetch only leader links on the affected plans.
  const ids = [...new Set([...narrowed.values()].map((row) => row.planId))];
  const orders = await scope.db
    .select({
      id: plan.id,
      items: sql<LeaderOrder['items']>`(
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'positionId', item->'positionId', 'serviceIds', item->'serviceIds'
        )), '[]'::jsonb)
        FROM jsonb_array_elements(${plan.order}->'items') item WHERE item ? 'positionId'
      )`,
    })
    .from(plan)
    .where(and(eq(plan.churchId, scope.churchId), inArray(plan.id, ids)));
  // Check the final scopes together, since two subsets can narrow to the same seat.
  const byPlan = Map.groupBy(
    options.context.positions.map((row) => narrowed.get(row.id) ?? row),
    (row) => row.planId,
  );
  for (const next of narrowed.values()) {
    const order = orders.find((draft) => draft.id === next.planId);
    const positions = byPlan.get(next.planId);
    if (!order || !positions) {
      return 'conflict' as const;
    }
    const error = dutyScopeError({ order, positions, next });
    if (error) {
      return error;
    }
  }
  return null;
}

export async function assignOpenings(
  scope: ChurchScope,
  options: { context: StaffingContext; changes: Change[]; runId?: string },
) {
  const error = await assignmentScopeError(scope, options);
  if (error) {
    return error;
  }
  const { context, changes, runId } = options;
  const values = changes.map(({ slot, person }) => {
    const { row, services } = slot;
    const original = { serviceId: row.serviceId, serviceIds: row.serviceIds };
    const automatic: PositionRow['automatic'] = runId
      ? {
          runId,
          actor: context.actor.membership,
          count: changes.length,
          version: (context.drafts.get(row.planId)?.version ?? 0) + 1,
          previous: {
            signupId: row.signupId,
            userId: row.userId,
            membership: row.membership,
            requestId: row.requestId,
            status: row.status,
            respondedAt: row.respondedAt?.toISOString() ?? null,
            declineReason: row.declineReason,
            attendance: row.attendance,
            ...(services && { services: original }),
          },
        }
      : null;
    return { id: row.id, ...identity(person), ...(services ?? original), automatic };
  });
  // Only server-built values cross into this update. The undo record stays on
  // the unsent assignment and is never part of a plan snapshot or template.
  await scope.db.execute(sql`
    UPDATE ${position} SET user_id = chosen."userId", membership = chosen.membership,
      service_id = chosen."serviceId", service_ids = chosen."serviceIds",
      automatic = chosen.automatic, status = 'assigned', signup_id = NULL,
      attendance = NULL, request_id = NULL, responded_at = NULL, decline_reason = NULL
    FROM jsonb_to_recordset(${JSON.stringify(values)}::jsonb)
      AS chosen(id text, "userId" text, membership text, "serviceId" text, "serviceIds" jsonb, automatic jsonb)
    WHERE ${position.churchId} = ${scope.churchId} AND ${position.id} = chosen.id`);
  return null;
}

async function apply(scope: ChurchScope, context: StaffingContext, changes: Change[]) {
  const runId = crypto.randomUUID();
  const error = await assignOpenings(scope, { context, changes, runId });
  if (error) {
    return error;
  }
  const planIds = [...new Set(changes.map(({ slot }) => slot.row.planId))];
  await advance(scope, planIds);
  return { runId, planIds };
}

async function undo(
  scope: ChurchScope,
  context: StaffingContext,
  runId: string,
): Promise<AutomaticResult> {
  const { actor, positions, drafts } = context;
  const rows = positions.filter((row) => row.automatic?.runId === runId);
  if (!rows.length) {
    return 'conflict';
  }
  if (
    rows.some(
      (row) => row.automatic?.actor !== actor.membership || !row.teamId || !permitted(context, row),
    )
  ) {
    return 'unavailable';
  }
  const now = Date.now();
  for (const row of rows) {
    const draft = drafts.get(row.planId);
    if (
      !draft ||
      row.status !== 'assigned' ||
      row.requestId ||
      row.automatic?.count !== rows.length ||
      row.automatic.version !== draft.version ||
      (row.automatic.previous.userId && !assignee(row.automatic.previous, context.data.accounts)) ||
      !coverageDuty({ draft, row, now })
    ) {
      return 'conflict';
    }
  }
  const previous = sql`${position.automatic}->'previous'`;
  const services = sql`${previous}->'services'`;
  await scope.db
    .update(position)
    .set({
      serviceId: sql`case when ${services} is null then ${position.serviceId}
        else ${services}->>'serviceId' end`,
      serviceIds: sql`case when ${services} is null then ${position.serviceIds}
        else nullif(${services}->'serviceIds', 'null'::jsonb) end`,
      signupId: sql`${previous}->>'signupId'`,
      userId: sql`${previous}->>'userId'`,
      membership: sql`${previous}->>'membership'`,
      requestId: sql`${previous}->>'requestId'`,
      status: sql`${previous}->>'status'`,
      respondedAt: sql`(${previous}->>'respondedAt')::timestamptz`,
      declineReason: sql`${previous}->>'declineReason'`,
      attendance: sql`nullif(${previous}->'attendance', 'null'::jsonb)`,
      automatic: null,
    })
    .where(
      and(
        eq(position.churchId, scope.churchId),
        inArray(
          position.id,
          rows.map((row) => row.id),
        ),
      ),
    );
  await advance(scope, [...new Set(rows.map((row) => row.planId))]);
  return 'ok';
}

export async function automaticSchedule(options: {
  db: Database;
  churchId: string;
  userId: string;
  input: unknown;
  openingsOnly?: boolean;
}): Promise<AutomaticResult> {
  const parsed = automaticSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid';
  }
  const { data: input } = parsed;
  const write = input.type !== 'review';
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId: options.churchId };
      const context = await staffingContext({ ...scope, userId: options.userId }, input);
      if (typeof context === 'string') {
        return context;
      }
      const { actor, positions, data } = context;
      if (input.type === 'undo') {
        return await undo(scope, context, input.runId);
      }
      const allowed = positions.filter(
        (row) =>
          row.teamId &&
          (!input.teamId || row.teamId === input.teamId) &&
          permitted(context, row) &&
          (!options.openingsOnly || vacant(row)),
      );
      // Overview can narrow dates to plans with none of the selected team's roles.
      // An empty review is distinct from losing access to the team.
      if (
        !allowed.length &&
        !(actor.rights.canAssign && !input.teamId) &&
        ![...data.teams.keys()].some(
          (id) =>
            (!input.teamId || input.teamId === id) &&
            canAssignPosition(actor.rights, teamMember(data, id, actor.userId)?.leader),
        )
      ) {
        return 'unavailable';
      }
      if (write) {
        const teams = new Set(allowed.map((row) => row.teamId));
        const users = [...data.teams.values()]
          .filter((team) => teams.has(team.id))
          .flatMap((team) =>
            team.members.filter((member) => member.active).map((member) => member.userId),
          );
        await lockVolunteers(db, [...new Set(users)]);
      }
      const result = await prepare(scope, { ...context, positions: allowed }, input);
      if (!result) {
        return 'conflict';
      }
      if (input.type === 'review') {
        return result.review;
      }
      if (!result.changes.length || input.fingerprint !== result.review.fingerprint) {
        return 'conflict';
      }
      return await apply(scope, context, result.changes);
    },
    write ? undefined : { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
