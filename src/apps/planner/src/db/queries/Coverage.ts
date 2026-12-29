import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { hasWarnings } from '../../Availability';
import type { Opportunity, Plan, PlanTime, TeamCalls } from '../../contracts';
import { permitsType } from '../../permissions';
import { maxDayOffset } from '../../Schedule';
import { substituteRequestSchema } from '../../validations';
import type { LeaderOrder } from '../../Volunteers';
import { dutyScopeError, personalTimes, remainingDuty, serviceScope } from '../../Volunteers';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';
import { planFilter } from './Access';
import { digest } from './Digest';
import { dutyWarnings } from './DutyWarnings';
import { ministries, staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import { audience } from './Notices';
import { candidateWarnings } from './ReadCandidates';
import { scheduleStarts } from './Slots';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, leaderOrders, positionsFor, roster, vacant } from './Volunteers';

type Schedule = Pick<Plan, 'id' | 'date' | 'timezone' | 'times' | 'starts' | 'serviceTypeId'> & {
  teamCalls: TeamCalls;
};

function serviceSelection(ids: string[]) {
  // An empty subset keeps a remaining call without assigning any past services.
  const [id] = ids;
  return id && ids.length === 1
    ? { serviceId: id, serviceIds: null }
    : { serviceId: null, serviceIds: ids };
}

// Leave an all-services position open to future additions unless some starts were excluded.
export function coverageServices(options: {
  draft: Pick<Plan, 'times'>;
  row: PositionRow;
  times: Pick<PlanTime, 'kind' | 'id'>[];
}) {
  const { draft, row, times } = options;
  const offered = times.filter((slot) => slot.kind === 'service').map((slot) => slot.id);
  const assigned =
    serviceScope(row) ??
    draft.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id);
  const previous = assigned.filter((id) => !offered.includes(id));
  if (!previous.length) {
    return null;
  }
  const services = serviceSelection(offered);
  // Only an accepted volunteer keeps a second position for the elapsed services.
  const past = row.status === 'accepted' ? serviceSelection(previous) : undefined;
  return { services, next: { ...row, ...services }, past };
}

// A replacement takes the position's calls, never the previous person's attendance exceptions.
export function coverageDuty(options: { draft: Schedule; row: PositionRow; now: number }) {
  const { draft, row, now } = options;
  const times = draft.times.filter(
    (slot) => slot.kind !== 'service' || (draft.starts[slot.id] ?? 0) > now,
  );
  const duty = remainingDuty({ ...draft, ...row, times, attendance: null, now });
  if (!duty.times.some((slot) => slot.kind === 'service')) {
    return null;
  }
  return { ...duty, coverage: coverageServices({ draft, row, times: duty.times }) };
}

// Evaluate each possible claim independently, loading links and seats only for split plans.
export async function blockedCoverage(
  scope: ChurchScope,
  changes: ReturnType<typeof coverageServices>[],
) {
  const blocked = new Set<string>();
  const splits = changes.filter((change) => change !== null);
  if (!splits.length) {
    return blocked;
  }
  const ids = [...new Set(splits.map(({ next }) => next.planId))];
  const orders = await leaderOrders(scope, ids);
  const byPlan = Map.groupBy(await positionsFor(scope, ids), (row) => row.planId);
  for (const { next, past } of splits) {
    const order = orders.get(next.planId);
    const positions = byPlan.get(next.planId);
    if (!order || !positions || dutyScopeError({ order, positions, next, past })) {
      blocked.add(next.id);
    }
  }
  return blocked;
}

function accessFor(options: { data: Audience; draft: Schedule; row: PositionRow }) {
  const { data, draft, row } = options;
  return staffingAccess({
    teams: data.teams,
    target: row,
    serviceTypeId: draft.serviceTypeId,
    userId: '',
  });
}

export function qualifiedReplacements(options: {
  data: Audience;
  draft: Schedule;
  row: PositionRow;
}) {
  const { data, row } = options;
  const access = accessFor(options);
  const excluded = new Set([row.userId, ...(row.declinedUsers ?? [])]);
  return [...data.accounts.values()].filter(
    (person) =>
      permitsType(person.rights, options.draft.serviceTypeId) &&
      !excluded.has(person.userId) &&
      access.eligible(person.userId),
  );
}

/**
 * Finds qualified, available replacements for a linked opening.
 * @param scope - Church and current transaction.
 * @param options - Current team directory, plan, position and remaining times to fill.
 * @returns Volunteers without conflicts, excluding the previous assignee.
 */
export async function availableReplacements(
  scope: ChurchScope,
  options: { data: Audience; draft: Schedule; row: PositionRow; times: Plan['times'] },
) {
  const { data, draft, row, times } = options;
  if (!row.teamId) {
    return [];
  }
  const candidates = qualifiedReplacements(options).filter(
    (person) => !person.rights.restriction?.assignedOnly,
  );
  if (!candidates.length) {
    return [];
  }
  const warnings = await candidateWarnings(scope, {
    draft: { ...draft, times },
    target: row,
    accounts: data.accounts,
    users: candidates.map((person) => person.userId),
  });
  return warnings ? candidates.filter((person) => !hasWarnings(warnings(person.userId))) : [];
}

export async function substituteChoices(
  scope: ChurchScope,
  options: {
    data: Audience;
    draft: Schedule & { order: LeaderOrder };
    row: PositionRow;
    actor: Account;
    positions?: PositionRow[];
  },
) {
  const { data, row, actor, draft } = options;
  if (
    row.status !== 'accepted' ||
    row.substitute ||
    !row.teamId ||
    assignee(row, data.accounts) !== actor ||
    !accessFor(options).eligible(actor.userId)
  ) {
    return null;
  }
  const duty = coverageDuty({ ...options, now: Date.now() });
  if (!duty) {
    return [];
  }
  if (duty.coverage) {
    const positions = options.positions ?? (await positionsFor(scope, draft.id));
    if (dutyScopeError({ order: draft.order, positions, ...duty.coverage })) {
      return [];
    }
  }
  const candidates = await availableReplacements(scope, { ...options, times: duty.times });
  return await Promise.all(
    candidates.map(async (person) => ({
      person,
      times: duty.times,
      key: await digest(JSON.stringify([row.requestId, person.userId, person.membership])),
    })),
  );
}

export async function readSubstitutes(options: {
  db: Database;
  churchId: string;
  userId: string;
  request: unknown;
}) {
  const parsed = substituteRequestSchema.safeParse(options.request);
  if (!parsed.success) {
    return null;
  }
  const { id, requestId } = parsed.data;
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId: options.churchId };
      const [record] = await db
        .select({ plan, row: position, starts: scheduleStarts })
        .from(plan)
        .innerJoin(
          position,
          and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)),
        )
        .where(
          and(
            eq(plan.churchId, scope.churchId),
            eq(plan.id, id),
            eq(plan.archived, false),
            eq(plan.cancelled, false),
            eq(position.requestId, requestId),
            eq(position.userId, options.userId),
          ),
        );
      if (!record) {
        return null;
      }
      const data = await audience(scope);
      const actor = data.accounts.get(options.userId);
      if (!actor || !permitsType(actor.rights, record.plan.serviceTypeId)) {
        return null;
      }
      const draft = { ...record.plan, starts: record.starts };
      const choices = await substituteChoices(scope, { data, actor, draft, row: record.row });
      return (
        choices && {
          version: draft.version,
          people: choices.map(({ person, key }) => ({ name: person.name, key })),
        }
      );
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

type OfferFilter = { actor: Account; ids?: string[]; teamIds?: string[]; now: number };

async function offeredPositions(scope: ChurchScope, options: OfferFilter) {
  const { actor, ids } = options;
  return await scope.db
    .select({
      row: position,
      id: plan.id,
      version: plan.version,
      date: plan.date,
      venue: plan.venue,
      timezone: plan.timezone,
      times: plan.times,
      teamCalls: plan.teamCalls,
      serviceTypeId: plan.serviceTypeId,
      starts: scheduleStarts,
    })
    .from(position)
    .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
    .where(
      and(
        eq(position.churchId, scope.churchId),
        planFilter(actor.rights),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        ids && inArray(position.id, ids),
        options.teamIds ? inArray(position.teamId, options.teamIds) : isNotNull(position.teamId),
        sql`${plan.date} >= ${new Date(options.now).toISOString().slice(0, 10)}::date - ${maxDayOffset + 2}::int`,
        or(isNotNull(position.signupId), sql`${position.substitute}->>'userId' = ${actor.userId}`),
      ),
    )
    .orderBy(plan.date, plan.id, position.id);
}

// Check offers in a batch without counting one possible choice as a booking against another.
export async function opportunities(
  scope: ChurchScope,
  options: OfferFilter & { forReply?: boolean },
): Promise<Opportunity[]> {
  const { actor, now } = options;
  if (actor.rights.restriction?.assignedOnly) {
    return [];
  }
  const rows = await offeredPositions(scope, options);
  if (!rows.length) {
    return [];
  }
  const owners = rows.flatMap(({ row }) => (row.substitute && row.userId ? [row.userId] : []));
  const accounts = new Map([[actor.userId, actor]]);
  if (owners.length) {
    for (const [id, person] of await roster(scope, owners)) {
      accounts.set(id, person);
    }
  }
  const teams = await ministries({
    ...scope,
    accounts,
    ids: [...new Set(rows.flatMap(({ row }) => (row.teamId ? [row.teamId] : [])))],
  });
  const eligible = rows.flatMap((draft) => {
    const { row, serviceTypeId } = draft;
    const access = staffingAccess({ teams, serviceTypeId, userId: actor.userId, target: row });
    const duty = coverageDuty({ draft, row, now });
    if (
      !duty ||
      !access.eligible(actor.userId) ||
      row.userId === actor.userId ||
      row.declinedUsers?.includes(actor.userId)
    ) {
      return [];
    }
    const owner = assignee(row, accounts);
    const substitute =
      row.substitute &&
      row.status === 'accepted' &&
      owner &&
      access.eligible(owner.userId) &&
      assignee(row.substitute, accounts) === actor;
    const offerId = substitute ? row.substitute?.id : row.signupId;
    if (!offerId || (!substitute && !vacant(row) && row.status !== 'declined')) {
      return [];
    }
    return [{ draft, duty, offerId, substitute: Boolean(substitute) }];
  });
  // Replies validate the same split against the locked plan in saveReply.
  const conflicts = options.forReply
    ? new Set<string>()
    : await blockedCoverage(
        scope,
        eligible.map(({ duty }) => duty.coverage),
      );
  const warnings = await dutyWarnings(scope, {
    accounts,
    users: [actor.userId],
    intervals: eligible.flatMap(({ duty }) => duty.intervals),
    now,
  });
  return eligible.flatMap(({ draft, duty, offerId, substitute }) => {
    const { row, date, timezone, venue, id, version } = draft;
    const blocked =
      conflicts.has(row.id) ||
      hasWarnings(
        warnings({
          userId: actor.userId,
          planId: id,
          teamId: row.teamId,
          timezone,
          intervals: duty.intervals,
        }),
      );
    if (blocked && !substitute) {
      return [];
    }
    return [
      {
        id,
        version,
        positionId: row.id,
        offerId,
        substitute,
        date,
        timezone,
        venue,
        ...(blocked && { blocked }),
        name: row.name,
        group: row.group,
        ...(row.seat && { seat: row.seat }),
        times: personalTimes(duty.times, draft.starts),
      },
    ];
  });
}
