import { and, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import type { Proposal } from '../../Availability';
import { blocked, services } from '../../Availability';
import type { ServingPreferences, Warnings } from '../../contracts';
import { preferenceWarnings } from '../../contracts/Availability';
import {
  plannerAvailabilityTable as profile,
  plannerPlanTable as plan,
  plannerPositionTable as position,
} from '../index';
import { householdRows, validLink } from './Availability';
import { sharedAvailability } from './CrossChurch';
import { positionSlots } from './Slots';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

type Service = ReturnType<typeof services>[number];
type Scheduled = Omit<Service, 'time'>;
// Shared by the ranking and warning lookups. Each selected seat adds its
// service days here before the next household and monthly limit checks.
export type SchedulingCalendar = {
  byUser: Map<string, Scheduled[]>;
  preferences: Map<string, number>;
};
type Options = {
  calendar?: SchedulingCalendar;
  accounts: Awaited<ReturnType<typeof roster>>;
  users: string[];
  intervals: Proposal['intervals'];
  proposals?: Proposal[];
  omitPositionId?: string;
  omitPlanId?: string;
  personal?: boolean;
  now: number;
};

async function serviceHistory(scope: ChurchScope, options: Options) {
  const { users, personal, accounts, intervals, omitPositionId } = options;
  const from = new Date(Math.min(...intervals.map((row) => row.start)) - 32 * 86_400_000);
  const to = new Date(Math.max(...intervals.map((row) => row.end)) + 32 * 86_400_000);
  // Past services in the same calendar month count. Unsent drafts never affect
  // a volunteer's personal view, even when two people have agreed to a link.
  const result = await scope.db.execute<Scheduled & { membership: string }>(sql`
    SELECT DISTINCT ${position.userId} AS "userId",${position.membership} AS membership,
      ${position.teamId} AS "teamId",${position.planId} AS "planId",
      (extract(epoch from starts_at)*1000)::float8 AS start,
      (starts_at AT TIME ZONE ${plan.timezone})::date::text AS date
    FROM ${position} JOIN ${plan} ON ${plan.churchId}=${position.churchId} AND ${plan.id}=${position.planId}
    CROSS JOIN LATERAL (${positionSlots}) duty
    WHERE ${and(
      eq(plan.churchId, scope.churchId),
      eq(plan.archived, false),
      eq(plan.cancelled, false),
      inArray(position.userId, users),
      omitPositionId ? ne(position.id, omitPositionId) : undefined,
      // Reschedule proposals replace only remaining duties. Earlier accepted dates still count.
      options.omitPlanId
        ? or(
            ne(position.planId, options.omitPlanId),
            and(
              eq(position.status, 'accepted'),
              sql`duty.ends_at <= ${new Date(options.now).toISOString()}::timestamptz`,
            ),
          )
        : undefined,
      personal
        ? and(isNotNull(position.requestId), inArray(position.status, ['pending', 'accepted']))
        : inArray(position.status, ['assigned', 'pending', 'accepted']),
    )} AND duty.service_id IS NOT NULL AND starts_at BETWEEN ${from.toISOString()} AND ${to.toISOString()}`);
  return result.rows.filter((row) => assignee(row, accounts));
}

function exceeds(options: {
  days: Service[];
  history: Scheduled[];
  limit: number;
  teamId?: string;
}) {
  const { days, history, limit, teamId } = options;
  const months = new Set(days.map((row) => row.date.slice(0, 7)));
  const dates = new Map<string, Set<string>>();
  for (const row of [...history, ...days]) {
    const month = row.date.slice(0, 7);
    if (!months.has(month) || (teamId && row.teamId !== teamId)) {
      continue;
    }
    const set = dates.get(month) ?? new Set<string>();
    set.add(row.date);
    if (set.size > limit) {
      return true;
    }
    dates.set(month, set);
  }
  return false;
}

function mismatches(options: {
  days: Service[];
  history: Scheduled[];
  preferences?: ServingPreferences;
  teamId?: string | null;
}) {
  const { days, history, preferences, teamId } = options;
  const flags = new Set<(typeof preferenceWarnings)[number]>();
  if (preferences) {
    const { weeks, times, monthly, limits } = preferences;
    if (monthly !== null && exceeds({ days, history, limit: monthly })) {
      flags.add('frequency_limit');
    }
    const team = limits.find((row) => row.teamId === teamId);
    if (team && exceeds({ days, history, teamId: team.teamId, limit: team.monthly })) {
      flags.add('team_limit');
    }
    if (
      weeks.length &&
      days.some((row) => !weeks.includes(Math.ceil(Number(row.date.slice(-2)) / 7)))
    ) {
      flags.add('week_preference');
    }
    if (times.length && days.some((row) => !times.includes(row.time))) {
      flags.add('time_preference');
    }
  }
  return flags;
}

export async function preferenceLookup(scope: ChurchScope, options: Options) {
  const { accounts, users, intervals, now, proposals = [] } = options;
  if (!intervals.length || !users.length) {
    return (_duty: Proposal, warnings: Warnings) => warnings;
  }
  const profiles = await scope.db
    .select()
    .from(profile)
    .where(and(eq(profile.churchId, scope.churchId), inArray(profile.userId, users)));
  const settings = new Map(
    profiles.filter((row) => assignee(row, accounts)).map((row) => [row.userId, row.settings]),
  );
  const rows = await householdRows(scope, { ids: users });
  const missing = [
    ...new Set(
      rows.flatMap((row) => [row.owner, row.partner ?? '']).filter((id) => !accounts.has(id)),
    ),
  ];
  const people = missing.length
    ? new Map([...accounts, ...(await roster(scope, missing))])
    : accounts;
  const links = rows.filter((row) => validLink(row, people));
  const historyIds = new Set([
    ...links.flatMap((row) => [row.owner, row.partner ?? '']),
    ...(options.calendar ? users : []),
  ]);
  const sharing: string[] = [];
  for (const [id, entry] of settings) {
    if (entry.preferences.monthly !== null || entry.preferences.limits.length) {
      historyIds.add(id);
    }
    if (entry.sharing) {
      sharing.push(id);
    }
  }
  const shared = await sharedAvailability(scope, { users: sharing, intervals, now });
  const history = historyIds.size
    ? await serviceHistory(scope, { ...options, accounts: people, users: [...historyIds] })
    : [];
  const byUser = Map.groupBy(
    [...history, ...proposals.filter((row) => historyIds.has(row.userId)).flatMap(services)],
    (row) => row.userId,
  );
  const byMember = Map.groupBy(
    links.flatMap((link) => [
      { user: link.owner, partner: link.partner, mode: link.mode },
      { user: link.partner, partner: link.owner, mode: link.mode },
    ]),
    (entry) => entry.user,
  );
  if (options.calendar) {
    options.calendar.byUser = byUser;
    for (const id of users) {
      const prefs = settings.get(id)?.preferences;
      options.calendar.preferences.set(
        id,
        Number(Boolean(prefs?.times.length)) +
          Number(Boolean(prefs?.weeks.length)) +
          Number(Boolean(byMember.get(id)?.length)),
      );
    }
  }
  return (duty: Proposal, warnings: Warnings): Warnings => {
    const { userId, teamId } = duty;
    const saved = settings.get(userId);
    const external = shared.get(userId);
    const household = byMember.get(userId);
    if (!duty.intervals.length || (!saved && !household)) {
      return warnings;
    }
    const unavailable =
      warnings.unavailable ||
      blocked([...(saved?.blocks ?? []), ...(external?.blocks ?? [])], duty.intervals) ||
      Boolean(
        external?.busy.some((busy) =>
          duty.intervals.some((row) => row.start < busy.end && busy.start < row.end),
        ),
      );
    const days = services(duty);
    const flags = mismatches({
      days,
      history: byUser.get(userId) ?? [],
      preferences: saved?.preferences,
      teamId,
    });
    for (const link of household ?? []) {
      const other = byUser.get(link.partner ?? '') ?? [];
      if (
        days.some(
          (day) =>
            other.some((row) => row.planId === day.planId && row.start === day.start) !==
            (link.mode === 'together'),
        )
      ) {
        flags.add('household_preference');
      }
    }
    return {
      ...warnings,
      unavailable,
      ...(flags.size && { preferences: preferenceWarnings.filter((key) => flags.has(key)) }),
    };
  };
}
