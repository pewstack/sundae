import type { Database } from '@sundae/libs/db';
import { and, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { sameWarnings } from '../../Availability';
import type {
  Duty,
  Opportunity,
  PersonalSchedule,
  Plan,
  PositionWarnings,
  ReviewedPosition,
  Team,
  TeamPosition,
  TeamCalls,
  Warnings,
} from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { delegatedLeader, canAssignPosition, canSendForPosition } from '../../permissions';
import { assignmentPublication } from '../../Publication';
import { maxDayOffset } from '../../Schedule';
import { plannerViewSchema } from '../../validations/View';
import {
  indexOverlaps,
  personalTimes,
  remainingDuty,
  remainingTimes,
  unavailableDuring,
} from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerCalendarTable as calendar,
  plannerPublicationTable as publication,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
  plannerDeliveryTable as delivery,
} from '../index';
import { planFilter, typeFilter } from './Access';
import { readAvailability } from './Availability';
import { blockedCoverage, coverageDuty, opportunities } from './Coverage';
import { combinedSchedule } from './CrossChurch';
import { calendarGeneration } from './Digest';
import { dutyWarnings } from './DutyWarnings';
import { ministries, availableTeams, staffingAccess } from './Ministries';
import { pageSize } from './PlanIndex';
import { preferenceLookup } from './PreferenceWarnings';
import { positionSlots, scheduleStarts } from './Slots';
import type { ChurchScope, PositionRow } from './Volunteers';
import { roster, assignee, locksSchedule, positionsFor, staffingRole, vacant } from './Volunteers';

type ReadScope = { db: Database; churchId: string; userId: string };
type Delivery = typeof delivery.$inferSelect;

function lastAttempt(message: Delivery) {
  return message.retriedAt ?? message.createdAt;
}

export function reminderDeadline(message: Delivery) {
  return new Date(lastAttempt(message).getTime() + 86_400_000);
}

export function dispatchOptions(latest?: Delivery) {
  const now = Date.now();
  if (!latest) {
    return { canRemind: false, canRetry: false };
  }
  const bookingAge = now - latest.createdAt.getTime();
  if (latest.outcome === 'queued') {
    return { canRemind: bookingAge >= 86_400_000, canRetry: false };
  }
  const attemptAge = now - lastAttempt(latest).getTime();
  // A restored plan can still have a pending request whose dispatch was superseded.
  const retryable = latest.outcome === 'failed' || latest.outcome === 'superseded';
  const cooldown = latest.reminder || latest.outcome === 'sending' || retryable;
  // Pre-upgrade keys have no known payload. Only a fresh reminder can safely replace them.
  const retryAt = Math.max(
    latest.retryAt?.getTime() ?? 0,
    cooldown && latest.payloadDigest === null ? reminderDeadline(latest).getTime() : 0,
  );
  if (retryAt > now) {
    return { canRemind: false, canRetry: false, retryAt: new Date(retryAt).toISOString() };
  }
  return {
    canRemind: !cooldown || now >= reminderDeadline(latest).getTime(),
    canRetry:
      latest.payloadDigest !== null &&
      (retryable || (latest.outcome === 'sending' && attemptAge >= 120_000)) &&
      bookingAge < 82_800_000,
  };
}

// A late provider result must not race the retry decision and claim.
export async function lockLatestDelivery(scope: ChurchScope, requestId: string) {
  const [last] = await scope.db
    .select()
    .from(delivery)
    .where(and(eq(delivery.churchId, scope.churchId), eq(delivery.requestId, requestId)))
    .orderBy(desc(delivery.createdAt))
    .limit(1)
    .for('update');
  return last;
}

export { scheduleStarts } from './Slots';

type BoardScope = ChurchScope & {
  userId: string;
  personalPage?: { page: number; covers: Opportunity[] };
  accounts?: Accounts;
  planId?: string;
};
type Accounts = Awaited<ReturnType<typeof roster>>;

async function dutyRows(
  scope: BoardScope,
  options: { membership: string; now: number; rights: PlannerRights },
) {
  const { db, churchId, personalPage, userId, planId } = scope;
  const personal = personalPage !== undefined;
  // A rehearsal may fall on either side of the service. Include both plans'
  // maximum offsets, one day of elapsed time and the time-zone difference.
  const margin = 2 * maxDayOffset + 3;
  const selected = planId
    ? await db
        .select({ date: plan.date })
        .from(plan)
        .where(and(eq(plan.id, planId), eq(plan.churchId, churchId)))
    : [];
  const selectedDate = selected[0]?.date;
  const participants =
    planId &&
    db
      .select({ userId: position.userId })
      .from(position)
      .where(and(eq(position.churchId, churchId), eq(position.planId, planId)));
  const query = db
    .select({
      position,
      serviceTypeId: plan.serviceTypeId,
      date: plan.date,
      times: plan.times,
      teamCalls: plan.teamCalls,
      timezone: plan.timezone,
      venue: plan.venue,
      cancelled: plan.cancelled,
      published: publication.id,
      starts: scheduleStarts,
    })
    .from(position)
    .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
    .leftJoin(
      publication,
      and(
        eq(publication.churchId, plan.churchId),
        eq(publication.id, plan.id),
        eq(publication.archived, false),
      ),
    )
    .where(
      and(
        eq(plan.churchId, churchId),
        personal ? typeFilter(plan.serviceTypeId, options.rights) : undefined,
        eq(plan.archived, false),
        scope.accounts ? inArray(position.userId, [...scope.accounts.keys()]) : undefined,
        personal
          ? and(
              eq(position.userId, userId),
              eq(position.membership, options.membership),
              isNotNull(position.requestId),
              inArray(position.status, ['pending', 'accepted', 'declined']),
            )
          : or(eq(plan.cancelled, false), planId ? eq(plan.id, planId) : undefined),
        selectedDate && participants
          ? and(
              or(eq(position.planId, planId ?? ''), inArray(position.userId, participants)),
              sql`${plan.date} BETWEEN ${selectedDate}::date - ${margin}::int AND ${selectedDate}::date + ${margin}::int`,
            )
          : sql`${plan.date} >= CURRENT_DATE - ${maxDayOffset + 3}::int`,
      ),
    );
  const tieBreakers = [plan.date, plan.id, position.createdAt, position.id];
  if (!personalPage) {
    return await query.orderBy(...tieBreakers);
  }
  // An invitation can start with a rehearsal on a different day and in a
  // different time zone. Resolve only the assigned, still-active intervals.
  const nextDuty = db
    .select({ first: sql`min(duty.starts_at)`.as('first_start') })
    .from(sql`(${positionSlots}) duty`)
    .where(sql`duty.ends_at > ${new Date(options.now).toISOString()}::timestamptz`)
    .having(sql`count(*) > 0`)
    .as('next_duty');
  // Each eligible cover request can displace at most one assignment.
  const offset = personalPage.page * pageSize;
  const displaced = Math.min(offset, personalPage.covers.length);
  return await query
    .innerJoinLateral(nextDuty, sql`true`)
    .orderBy(
      sql`CASE WHEN ${plan.cancelled} OR ${position.status} = 'declined' THEN 2
               WHEN ${position.status} = 'pending' THEN 0 ELSE 1 END`,
      nextDuty.first,
      ...tieBreakers,
    )
    .limit(pageSize + displaced + 1)
    .offset(offset - displaced);
}

type ScheduledRow = Awaited<ReturnType<typeof dutyRows>>[number];

function assignedDuty(row: ScheduledRow, options: { accounts: Accounts; now: number }) {
  const user = assignee(row.position, options.accounts);
  const active = user && !row.cancelled && row.position.status !== 'declined';
  const duty = remainingDuty({ ...row, ...row.position, now: options.now });
  return {
    row,
    user,
    planId: row.position.planId,
    times: duty.times,
    intervals: active ? duty.intervals : [],
  };
}

function visibleDuties(scope: BoardScope, duties: ReturnType<typeof assignedDuty>[]) {
  const { personalPage, planId } = scope;
  if (!personalPage) {
    return {
      visible: duties.filter((duty) => (planId ? duty.planId === planId : duty.times.length > 0)),
      covers: [],
      hasNext: false,
    };
  }
  const { page, covers } = personalPage;
  const displaced = Math.min(page * pageSize, covers.length);
  // Keep the database order for commitments and inactive replies. Merge only
  // directed requests, using the replacement's calls without owner exceptions.
  const entries = [
    ...duties.map((duty) => ({
      duty,
      start:
        duty.row.position.status === 'pending' && !duty.row.cancelled
          ? Math.min(...duty.intervals.map((slot) => slot.start))
          : Infinity,
    })),
    ...covers.map((offer) => ({
      offer,
      start: offer.times[0]?.start ?? Infinity,
    })),
  ].toSorted((a, b) => a.start - b.start);
  const slice = entries.slice(displaced, displaced + pageSize);
  return {
    visible: slice.flatMap((entry) => ('duty' in entry ? [entry.duty] : [])),
    covers: slice.flatMap((entry) => ('offer' in entry ? [entry.offer] : [])),
    hasNext: entries.length > displaced + pageSize,
  };
}

export async function readDuties(scope: BoardScope, now: number) {
  const { personalPage, userId } = scope;
  const personal = personalPage !== undefined;
  const accounts = scope.accounts ?? (await roster(scope, personal ? [userId] : undefined));
  const actor = accounts.get(userId);
  if (!actor || (!personal && !actor.rights.canViewTeam)) {
    return null;
  }
  const rows = await dutyRows(scope, { membership: actor.membership, now, rights: actor.rights });
  const duties = rows.map((row) => assignedDuty(row, { accounts, now }));
  const { visible, covers, hasNext } = visibleDuties(scope, duties);
  const { db, churchId } = scope;
  const users = new Set(
    visible.flatMap(({ user, intervals }) => (user && intervals.length ? [user.userId] : [])),
  );
  const dates = await db
    .select({ userId: unavailable.userId, date: unavailable.date })
    .from(unavailable)
    .where(
      and(
        eq(unavailable.churchId, churchId),
        personal ? eq(unavailable.userId, userId) : inArray(unavailable.userId, [...users]),
      ),
    )
    .orderBy(unavailable.date);
  if (personal) {
    const proposals = visible.map((duty) => ({
      ...duty,
      userId,
      teamId: duty.row.position.teamId,
      timezone: duty.row.timezone,
    }));
    const warnings = await dutyWarnings(scope, {
      accounts,
      users: [userId],
      proposals,
      personal: {
        membership: actor.membership,
        ids: visible.map(({ row }) => row.position.id),
        dates,
      },
      now,
    });
    const result = proposals.map((duty) => ({
      ...duty,
      warnings: warnings(duty),
    }));
    return { result, dates, accounts, hasNext, covers };
  }
  const datesByUser = new Map<string, string[]>();
  for (const day of dates) {
    const days = datesByUser.get(day.userId) ?? [];
    days.push(day.date);
    datesByUser.set(day.userId, days);
  }
  const byUser = Map.groupBy(
    duties.filter(({ user, intervals }) => user && intervals.length && users.has(user.userId)),
    (duty) => duty.user?.userId,
  );
  const conflicts = new Map([...byUser].map(([id, entries]) => [id, indexOverlaps(entries)]));
  const preferences = await preferenceLookup(scope, {
    accounts,
    users: [...users],
    intervals: visible.flatMap((duty) => duty.intervals),
    now,
  });
  const result = visible.map((duty) => {
    const { row, user, times, intervals } = duty;
    const warnings: Warnings = {
      overlap: conflicts.get(user?.userId)?.(duty) ?? false,
      unavailable: unavailableDuring({
        intervals,
        timezone: row.timezone,
        dates: datesByUser.get(user?.userId ?? '') ?? [],
      }),
    };
    return {
      row,
      user,
      times,
      warnings: user
        ? preferences(
            {
              userId: user.userId,
              planId: row.position.planId,
              teamId: row.position.teamId,
              intervals,
              timezone: row.timezone,
            },
            warnings,
          )
        : warnings,
    };
  });
  return { result, dates, accounts, hasNext, covers };
}

export function matchesAssignment(
  reviewed: PositionWarnings | ReviewedPosition | undefined,
  current: { position: PositionRow; user: ReturnType<typeof assignee> },
) {
  return (
    reviewed &&
    'status' in reviewed &&
    reviewed.status === staffingRole(current.position, current.user).status &&
    reviewed.volunteer?.userId === current.user?.userId
  );
}

export async function warningsChanged(
  scope: ChurchScope & { userId: string; planId: string; accounts?: Accounts },
  reviewed: (PositionWarnings | ReviewedPosition)[],
) {
  if (!reviewed.length) {
    return false;
  }
  const duties = await readDuties(scope, Date.now());
  const current = new Map(duties?.result.map((duty) => [duty.row.position.id, duty]));
  return reviewed.some((entry) => {
    const duty = current.get(entry.id);
    return (
      !duty ||
      !sameWarnings(duty.warnings, entry) ||
      ('status' in entry &&
        !matchesAssignment(entry, { position: duty.row.position, user: duty.user }))
    );
  });
}

export function positionDetails(row: PositionRow, user: ReturnType<typeof assignee>) {
  return {
    ...staffingRole(row, user),
    locksSchedule: locksSchedule(row),
    ...(row.attendance && { attendance: row.attendance }),
    volunteer: user ? { userId: user.userId, name: user.name } : undefined,
  };
}

async function board(scope: BoardScope, now = Date.now()) {
  const data = await readDuties(scope, now);
  if (!data) {
    return null;
  }
  const { db, churchId } = scope;
  const { result: visible, dates, accounts } = data;
  const requests = visible.flatMap(({ row }) =>
    row.position.requestId ? [row.position.requestId] : [],
  );
  const deliveries = await db
    .selectDistinctOn([delivery.requestId])
    .from(delivery)
    .where(and(eq(delivery.churchId, churchId), inArray(delivery.requestId, requests)))
    .orderBy(delivery.requestId, desc(delivery.createdAt));
  const latest = new Map(deliveries.map((row) => [row.requestId, row]));
  const splits = visible.flatMap(({ row }) => {
    const slot = row.position;
    // Keep an existing sheet closable even when its remaining services cannot be claimed.
    const check = scope.personalPage
      ? slot.status === 'accepted' && !slot.substitute
      : !slot.signupId && (vacant(slot) || slot.status === 'declined');
    if (!slot.teamId || !check) {
      return [];
    }
    const duty = coverageDuty({ draft: { ...row, id: slot.planId }, row: slot, now });
    return duty?.coverage ? [duty.coverage] : [];
  });
  const blocked = await blockedCoverage(scope, splits);
  const result = visible.map(({ row, user, times, warnings }) => {
    const slot = row.position;
    const last = slot.requestId ? latest.get(slot.requestId) : undefined;
    const canCover =
      slot.teamId &&
      !blocked.has(slot.id) &&
      times.some((time) => time.kind === 'service' && (row.starts[time.id] ?? 0) > now);
    const entry: TeamPosition = {
      ...positionDetails(slot, user),
      ...(canCover && { signup: Boolean(slot.signupId) }),
      ...(slot.substitute && { seekingCover: true }),
      ...(!times.length && { ended: true }),
      ...warnings,
      delivery: last?.outcome,
      lastSent: last && lastAttempt(last).toISOString(),
      reminder: last?.reminder,
      ...dispatchOptions(times.length && slot.status === 'pending' ? last : undefined),
    };
    return { row, entry, warnings, times, canCover };
  });
  return {
    result,
    dates,
    accounts,
    hasNext: data.hasNext,
    covers: data.covers,
  };
}

async function planCalls(scope: ChurchScope, id: string): Promise<TeamCalls> {
  const [record] = await scope.db
    .select({ teamCalls: plan.teamCalls })
    .from(plan)
    .where(and(eq(plan.churchId, scope.churchId), eq(plan.id, id)));
  return record?.teamCalls ?? {};
}

function visibleStaffing(positions: TeamPosition[], teamCalls: TeamCalls, scoped: boolean) {
  const visible = scoped ? positions.filter((row) => row.led) : positions;
  const calls = scoped
    ? Object.fromEntries(
        Object.entries(teamCalls).filter(([id]) => visible.some((row) => row.teamId === id)),
      )
    : teamCalls;
  return { visible, calls };
}

async function ministryBoard(
  scope: ChurchScope & { userId: string; active: Plan },
  data: {
    accounts: Accounts;
    positions: TeamPosition[];
    withdrawOnly?: boolean;
    reasons?: Map<string, string>;
  },
): Promise<Team> {
  const { active, userId } = scope;
  const teamCalls = await planCalls(scope, active.id);
  const { accounts, positions, withdrawOnly } = data;
  const canAdd = !withdrawOnly && accounts.get(userId)?.rights.canManagePositions;
  const ids = canAdd ? undefined : positions.flatMap((row) => (row.teamId ? [row.teamId] : []));
  const teams = await ministries({ ...scope, accounts, ids });
  const choices = canAdd ? availableTeams(teams, active.serviceTypeId) : [];
  const rights = accounts.get(userId)?.rights;
  for (const entry of positions) {
    if (entry.teamId) {
      const access = staffingAccess({
        teams,
        userId,
        serviceTypeId: active.serviceTypeId,
        target: entry,
      });
      entry.led = access.led;
      entry.unlinked = access.unlinked;
      entry.ineligible = Boolean(entry.volunteer && !access.eligible(entry.volunteer.userId));
    }
    const reason = data.reasons?.get(entry.id);
    if (
      reason &&
      entry.status === 'declined' &&
      rights &&
      (canAssignPosition(rights, entry.led) || canSendForPosition(rights, entry.led))
    ) {
      entry.declineReason = reason;
    }
  }
  const scoped = rights ? delegatedLeader(rights) : false;
  const { visible, calls } = visibleStaffing(positions, teamCalls, scoped);
  return {
    positions: visible,
    ...(Object.keys(calls).length && { teamCalls: calls }),
    ...(withdrawOnly && { withdrawOnly }),
    ...(choices.length && { ministries: choices }),
  };
}

async function readLockedTeam(
  scope: ChurchScope & { userId: string; active: Plan },
): Promise<Team | undefined> {
  const positions = await positionsFor(scope, scope.active.id);
  const visible = scope.active.cancelled ? positions.filter(locksSchedule) : positions;
  if (scope.active.cancelled && !visible.length) {
    return undefined;
  }
  const ids = visible.flatMap((row) => (row.userId ? [row.userId] : []));
  const accounts = await roster(scope, [scope.userId, ...ids]);
  if (!accounts.get(scope.userId)?.rights.canViewTeam) {
    return undefined;
  }
  return await ministryBoard(scope, {
    accounts,
    withdrawOnly: true,
    positions: visible.map((row) => ({
      ...positionDetails(row, assignee(row, accounts)),
      overlap: false,
      unavailable: false,
    })),
  });
}

export async function readTeam(
  scope: ChurchScope & { userId: string; active: Plan },
): Promise<{ team: Team; accounts?: Accounts } | undefined> {
  const { active } = scope;
  const now = Date.now();
  const { times } = remainingTimes({ ...active, now });
  if (active.cancelled || !times.length) {
    const team = await readLockedTeam(scope);
    return team && { team };
  }
  const data = await board({ ...scope, planId: active.id }, now);
  if (!data) {
    return undefined;
  }
  return {
    accounts: data.accounts,
    team: {
      endedServiceIds: active.times
        .filter(
          (slot) =>
            slot.kind === 'service' &&
            times.every((time) => time.kind === 'service' && time.id !== slot.id),
        )
        .map((slot) => slot.id),
      ...(await ministryBoard(scope, {
        accounts: data.accounts,
        positions: data.result.map(({ entry }) => entry),
        reasons: new Map(
          data.result.flatMap(({ row }) =>
            row.position.declineReason ? [[row.position.id, row.position.declineReason]] : [],
          ),
        ),
      })),
    },
  };
}

const readOnly = {
  isolationLevel: 'repeatable read',
  accessMode: 'read only',
} as const;

async function personalDuties(
  scope: ChurchScope & { userId: string },
  data: NonNullable<Awaited<ReturnType<typeof board>>>,
) {
  const { userId } = scope;
  const ids = data.result.flatMap(({ entry }) =>
    entry.teamId && entry.status !== 'declined' ? [entry.teamId] : [],
  );
  const teams = await ministries({ ...scope, accounts: data.accounts, ids });
  const rights = data.accounts.get(userId)?.rights;
  const published = data.result.flatMap(({ row }) =>
    row.published && !row.cancelled ? [row.published] : [],
  );
  const approved = published.length
    ? await scope.db
        .select({
          id: publication.id,
          times: publication.times,
          order: publication.order,
          changes: publication.changes,
        })
        .from(publication)
        .where(
          and(
            eq(publication.churchId, scope.churchId),
            rights ? planFilter(publication, rights) : sql`false`,
            inArray(publication.id, published),
            eq(publication.archived, false),
            eq(publication.cancelled, false),
          ),
        )
    : [];
  const publications = new Map(approved.map((record) => [record.id, record]));
  const duties: Duty[] = [];
  for (const { row, entry, warnings, times, canCover } of data.result) {
    const { status, requestId, name, planId } = row.position;
    if (requestId && status && status !== 'assigned') {
      const ineligible =
        entry.teamId &&
        !staffingAccess({
          teams,
          userId,
          serviceTypeId: row.serviceTypeId,
          target: entry,
        }).eligible(userId);
      const canFindSubstitute =
        status === 'accepted' && canCover && !ineligible && !row.position.substitute;
      duties.push({
        ...(entry.seat && { seat: entry.seat }),
        ...(ineligible && status === 'pending' && { ineligible: true }),
        ...(row.position.substitute && { pendingSubstitute: row.position.substitute.id }),
        ...(canFindSubstitute && { canFindSubstitute: true }),
        id: planId,
        serviceId: row.position.serviceId,
        requestId,
        name,
        group: entry.group,
        status,
        ...warnings,
        date: row.date,
        timezone: row.timezone,
        venue: row.venue,
        cancelled: row.cancelled,
        publication: assignmentPublication(times, publications.get(planId)),
        remindedAt: entry.reminder ? entry.lastSent : undefined,
        times: personalTimes(times, row.starts),
      });
    }
  }
  return duties;
}

export async function readPersonalSchedule(
  options: ReadScope & { page?: number; combined?: boolean },
): Promise<PersonalSchedule | null> {
  const page = plannerViewSchema.shape.page.safeParse(options.page ?? 0);
  if (!page.success) {
    return null;
  }
  return await options.db.transaction(async (db) => {
    const scope = { db, churchId: options.churchId, userId: options.userId };
    const accounts = await roster(scope, [scope.userId]);
    const actor = accounts.get(scope.userId);
    if (!actor) {
      return null;
    }
    if (options.combined) {
      return {
        page: page.data,
        calendarGeneration: null,
        dates: [],
        duties: [],
        ...(await combinedSchedule(scope, page.data)),
      };
    }
    const now = Date.now();
    const availability = await readAvailability(scope, actor);
    const eligible = availability.teams.length
      ? await opportunities(scope, {
          actor,
          now,
          teamIds: availability.teams.map((team) => team.id),
        })
      : [];
    const covers = eligible.filter((offer) => offer.substitute);
    const data = await board(
      { ...scope, accounts, personalPage: { page: page.data, covers } },
      now,
    );
    if (!data) {
      return null;
    }
    const offers = [...data.covers, ...eligible.filter((offer) => !offer.substitute)];
    const duties = await personalDuties(scope, data);
    const [feed] = await db
      .select({ membership: calendar.membership, digest: calendar.digest })
      .from(calendar)
      .where(and(eq(calendar.churchId, options.churchId), eq(calendar.userId, options.userId)));
    return {
      availability,
      ...(offers.length && { opportunities: offers }),
      calendarGeneration:
        feed && feed.membership === data.accounts.get(options.userId)?.membership
          ? await calendarGeneration({ digest: feed.digest })
          : null,
      page: page.data,
      hasNext: data.hasNext,
      duties,
      dates: data.dates.map((day) => day.date),
    };
  }, readOnly);
}
