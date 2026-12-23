import type { Database } from '@sundae/libs/db';
import { and, eq, max } from 'drizzle-orm';
import type { Candidate, Plan, Position } from '../../contracts';
import { candidateRequestSchema } from '../../validations';
import { remainingDuty } from '../../Volunteers';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';
import { dutyWarnings } from './DutyWarnings';
import { dateFilter } from './PlanIndex';
import { scheduleStarts } from './ReadSchedule';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

type Accounts = Awaited<ReturnType<typeof roster>>;
type Draft = Pick<Plan, 'id' | 'date' | 'times' | 'starts' | 'timezone'>;

export async function candidateWarnings(
  scope: ChurchScope,
  options: {
    draft: Draft;
    target: Pick<Position, 'id' | 'serviceId'>;
    accounts: Accounts;
    userId?: string;
  },
) {
  const { draft, target, accounts, userId } = options;
  const now = Date.now();
  const { intervals } = remainingDuty({ ...draft, serviceId: target.serviceId, now });
  if (!intervals.length) {
    return null;
  }
  const warnings = await dutyWarnings(scope, {
    accounts,
    from: draft.date,
    to: draft.date,
    omitPositionId: target.id,
    users: userId ? [userId] : undefined,
    now,
  });
  return (id: string) =>
    warnings({ planId: draft.id, timezone: draft.timezone, intervals, userId: id });
}

async function lastScheduled(scope: ChurchScope, accounts: Accounts) {
  const rows = await scope.db
    .select({
      userId: position.userId,
      membership: position.membership,
      date: max(plan.date),
    })
    .from(position)
    .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        dateFilter('past', plan),
        eq(plan.cancelled, false),
        eq(position.status, 'accepted'),
      ),
    )
    .groupBy(position.userId, position.membership);
  const dates = new Map<string, string>();
  for (const row of rows) {
    const member = assignee(row, accounts);
    if (member && row.date) {
      dates.set(member.userId, row.date);
    }
  }
  return dates;
}

/**
 * Lists eligible volunteers and their warnings for one versioned draft position.
 * @param options Authenticated user, current church and untrusted position request.
 * @returns Available candidates first, or null when the user or position is ineligible.
 */
export async function readCandidates(options: {
  db: Database;
  churchId: string;
  userId: string;
  request: unknown;
}): Promise<Candidate[] | null> {
  const parsed = candidateRequestSchema.safeParse(options.request);
  if (!parsed.success) {
    return null;
  }
  const { id, version, positionId } = parsed.data;
  const { churchId, userId } = options;
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId };
      const accounts = await roster(scope);
      if (!accounts.get(userId)?.coordinator) {
        return null;
      }
      const [draft] = await db
        .select({
          id: plan.id,
          date: plan.date,
          timezone: plan.timezone,
          times: plan.times,
          starts: scheduleStarts,
          serviceId: position.serviceId,
        })
        .from(plan)
        .innerJoin(
          position,
          and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)),
        )
        .where(
          and(
            eq(plan.churchId, churchId),
            eq(plan.id, id),
            eq(plan.version, version),
            eq(plan.cancelled, false),
            eq(plan.archived, false),
            eq(position.id, positionId),
          ),
        );
      if (!draft) {
        return null;
      }
      const target = { id: positionId, serviceId: draft.serviceId };
      const warnings = await candidateWarnings(scope, { draft, target, accounts });
      if (!warnings) {
        return null;
      }
      const dates = await lastScheduled(scope, accounts);
      const available: Candidate[] = [];
      const flagged: Candidate[] = [];
      for (const member of accounts.values()) {
        const flags = warnings(member.userId);
        const date = dates.get(member.userId);
        const group = flags.overlap || flags.unavailable ? flagged : available;
        group.push({
          userId: member.userId,
          name: member.name,
          ...flags,
          ...(date && { lastScheduled: date }),
        });
      }
      return [...available, ...flagged];
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
