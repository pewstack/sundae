import { and, between, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { BatchReview, PlannerResult, Rotation } from '../../contracts';
import { periodLength, rotationScope } from '../../MultiWeek';
import { permitsType, canAssignPosition } from '../../permissions';
import { slotClock } from '../../Schedule';
import { positionGroup, remainingDuty, teamLink } from '../../Volunteers';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';
import { permitsPlans } from './Access';
import { digest } from './Digest';
import { dutyWarnings } from './DutyWarnings';
import { ministries, staffingAccess } from './Ministries';
import { scheduleStarts } from './ReadSchedule';
import type { ChurchScope } from './Volunteers';
import { lockVolunteers, roster } from './Volunteers';

type Scope = ChurchScope & {
  coordinatorId: string;
  fingerprint?: string;
  upcomingServicesOnly?: boolean;
};

async function lockPlans(scope: ChurchScope, input: Rotation) {
  const { db, churchId } = scope;
  return await db
    .select({
      id: plan.id,
      version: plan.version,
      date: plan.date,
      title: plan.title,
      venue: plan.venue,
      times: plan.times,
      teamCalls: plan.teamCalls,
      starts: scheduleStarts,
      timezone: plan.timezone,
    })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.serviceTypeId, input.serviceTypeId),
        inArray(
          plan.id,
          input.plans.map((target) => target.id),
        ),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        between(plan.date, input.from, input.to),
      ),
    )
    .orderBy(plan.id)
    .for('update');
}

type Selection = { input: Rotation; records: Awaited<ReturnType<typeof lockPlans>> };

async function candidates(scope: Scope, selection: Selection) {
  const { db, churchId } = scope;
  const { input, records } = selection;
  const rows = await db
    .select()
    .from(position)
    .where(
      and(
        eq(position.churchId, churchId),
        inArray(
          position.planId,
          records.map((row) => row.id),
        ),
        input.teamId && input.teamPositionId && input.seat
          ? and(
              eq(position.teamId, input.teamId),
              eq(position.teamPositionId, input.teamPositionId),
              eq(position.seat, input.seat),
            )
          : and(isNull(position.teamId), eq(position.name, input.name)),
      ),
    );
  const group = positionGroup(input.group);
  const byPlan = Map.groupBy(
    rows.filter((row) => row.teamId !== null || positionGroup(row.group) === group),
    (row) => row.planId,
  );
  const now = Date.now();
  return records
    .flatMap((record) => {
      const matching = (byPlan.get(record.id) ?? []).filter((row) => {
        const actual = rotationScope(row, record.times);
        return (
          input.time === actual.time &&
          JSON.stringify(input.starts) === JSON.stringify(actual.starts)
        );
      });
      const [first] = matching;
      if (!first) {
        return [];
      }
      const { intervals, times } = remainingDuty({ ...record, ...first, now });
      if (
        !intervals.length ||
        (scope.upcomingServicesOnly &&
          !intervals.some((slot) => slot.sharedSlotId === null && slot.start > now))
      ) {
        return [];
      }
      return [{ ...record, times, intervals, slot: matching.length === 1 ? first : undefined }];
    })
    .toSorted((a, b) => a.date.localeCompare(b.date));
}

type Proposal = {
  userId: string;
  membership: string;
  planId: string;
  teamId: string | null;
  positionId: string;
  timezone: string;
  intervals: ReturnType<typeof remainingDuty>['intervals'];
};

async function reviewRotation(
  scope: Scope,
  selection: Selection & { accounts: Awaited<ReturnType<typeof roster>> },
) {
  const { input, accounts } = selection;
  const matching = await candidates(scope, selection);
  // An expired or missing position must not move later turns onto different plans.
  if (scope.upcomingServicesOnly && matching.length !== input.plans.length) {
    return null;
  }
  const rows = matching.filter((_, index) => index % input.every === 0);
  const proposals = new Map<string, Proposal>();
  for (const [index, row] of rows.entries()) {
    const { slot, id, timezone } = row;
    const user = accounts.get(input.users[index % input.users.length] ?? '');
    if (!slot || slot.status || slot.userId || !user) {
      continue;
    }
    proposals.set(id, {
      planId: id,
      teamId: slot.teamId,
      timezone,
      userId: user.userId,
      membership: user.membership,
      positionId: slot.id,
      intervals: row.intervals,
    });
  }
  const changes = [...proposals.values()];
  const warnings = await dutyWarnings(scope, {
    ...input,
    accounts,
    proposals: changes,
    now: Date.now(),
  });
  // Keep the original turn order, including skipped plans on the same date.
  const dates: BatchReview['dates'] = rows.map((row) => {
    const { date, id, title, venue, timezone } = row;
    const times = row.times
      .filter((slot) => slot.kind === 'service')
      .map((slot) => slotClock(slot, date));
    const calls = row.times
      .filter((slot) => slot.kind !== 'service')
      .map(({ time, dayOffset, kind }) => ({ time, dayOffset, kind }));
    const entry = { date, plan: { id, title, venue, timezone, times, calls } };
    const proposal = proposals.get(id);
    return proposal
      ? { ...entry, userId: proposal.userId, warnings: warnings(proposal) }
      : { ...entry, skip: row.slot ? 'occupied' : 'ambiguous' };
  });
  const fingerprint = await digest(JSON.stringify([scope.churchId, input, changes, dates]));
  const { serviceTypeId, name, group, time } = input;
  return {
    changes,
    review: {
      fingerprint,
      dates,
      role: {
        ...teamLink(input),
        serviceTypeId,
        name,
        group,
        time,
        ...(input.starts && { starts: input.starts }),
      },
    },
  };
}

function validPeriod(input: Rotation) {
  const days = periodLength(input);
  return days >= 1 && days <= 366;
}

export async function rotate(scope: Scope, input: Rotation): Promise<BatchReview | PlannerResult> {
  if (!validPeriod(input)) {
    return 'invalid_range';
  }
  const { churchId, db, coordinatorId } = scope;
  // Match individual assignments: lock plans, then eligibility, then volunteers.
  const records = await lockPlans(scope, input);
  if (
    records.length !== input.plans.length ||
    records.some(
      (row) =>
        !input.plans.some((target) => target.id === row.id && target.version === row.version),
    )
  ) {
    return 'conflict';
  }
  const lock = scope.fingerprint === undefined ? undefined : 'assignment';
  const accounts = await roster({ ...scope, lock }, [coordinatorId, ...input.users]);
  const teams = await ministries({
    ...scope,
    accounts,
    ids: input.teamId ? [input.teamId] : [],
    lock: 'share',
  });
  const access = staffingAccess({
    teams,
    userId: coordinatorId,
    target: input,
    serviceTypeId: input.serviceTypeId,
  });
  const rights = accounts.get(coordinatorId)?.rights;
  if (
    !rights ||
    !(await permitsPlans(scope, { rights, ids: records.map((row) => row.id) })) ||
    !canAssignPosition(rights, access.led) ||
    input.users.some((userId) => {
      const person = accounts.get(userId);
      return (
        !person || !permitsType(person.rights, input.serviceTypeId) || !access.eligible(userId)
      );
    })
  ) {
    return 'unavailable';
  }
  if (lock && records.length) {
    await lockVolunteers(db, input.users);
  }
  const result = await reviewRotation(scope, { input, records, accounts });
  if (!result) {
    return 'conflict';
  }
  const { changes, review } = result;
  if (scope.fingerprint === undefined) {
    return review;
  }
  if (!changes.length || scope.fingerprint !== review.fingerprint) {
    return 'conflict';
  }
  // The plan locks above are shared with requests, replies and edits.
  for (const userId of input.users) {
    const slots = changes.filter((change) => change.userId === userId);
    if (slots.length) {
      // oxlint-disable-next-line no-await-in-loop -- One grouped update per volunteer on the same connection.
      await db
        .update(position)
        .set({ userId, membership: slots[0]?.membership, status: 'assigned', signupId: null })
        .where(
          and(
            eq(position.churchId, churchId),
            inArray(
              position.id,
              slots.map((row) => row.positionId),
            ),
          ),
        );
    }
  }
  await db
    .update(plan)
    .set({ version: sql`${plan.version} + 1` })
    .where(
      and(
        eq(plan.churchId, churchId),
        inArray(
          plan.id,
          changes.map((row) => row.planId),
        ),
      ),
    );
  return 'ok';
}
