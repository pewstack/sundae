import type { Proposal } from '../../Availability';
import { services } from '../../Availability';
import type { AutomaticReview, Suggestion } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { overlaps } from '../../Volunteers';
import { coverageDuty, coverageServices, qualifiedReplacements } from './Coverage';
import { dutyWarnings } from './DutyWarnings';
import type { Audience } from './Notices';
import type { SchedulingCalendar } from './PreferenceWarnings';
import { lastScheduled } from './ReadCandidates';
import type { ChurchScope, PositionRow } from './Volunteers';

type Draft = Parameters<typeof coverageDuty>[0]['draft'];
type Seat = AutomaticReview['seats'][number];

export function opening(options: {
  data: Audience;
  draft: Draft;
  row: PositionRow;
  now: number;
  custom?: boolean;
}) {
  const { data, draft, row } = options;
  const duty = coverageDuty(options);
  if (!duty || (!options.custom && (!row.teamId || !row.seat))) {
    return null;
  }
  const people = qualifiedReplacements({ data, draft, row });
  const { intervals, times } = duty;
  return {
    row,
    people,
    times,
    services: coverageServices({ draft, row, times })?.services,
    seat: row.seat ?? 1,
    duty: { planId: draft.id, teamId: row.teamId, timezone: draft.timezone, intervals },
  };
}

export type Opening = NonNullable<ReturnType<typeof opening>>;

type Ranked = { candidate: Suggestion; matches: number };

// The same comparison that orders candidates explains the choice over the runner-up.
function compare(left: Ranked, right: Ranked): { order: number; reason: Seat['reason'] } {
  const a = left.candidate;
  const b = right.candidate;
  const preferences =
    (a.preferences?.length ?? 0) - (b.preferences?.length ?? 0) || right.matches - left.matches;
  if (preferences) {
    return { order: preferences, reason: 'auto_preferred' };
  }
  if (a.workload !== b.workload) {
    return { order: a.workload - b.workload, reason: 'auto_lighter' };
  }
  if (a.lastScheduled !== b.lastScheduled) {
    return {
      order: (a.lastScheduled ?? '').localeCompare(b.lastScheduled ?? ''),
      reason: 'auto_history',
    };
  }
  return { order: a.userId.localeCompare(b.userId), reason: 'auto_tied' };
}

function suggestions(ranked: Ranked[], gap: Seat['gap']) {
  const ordered = ranked.toSorted((a, b) => compare(a, b).order);
  const [first, next] = ordered;
  const reason: Seat['reason'] = first && (next ? compare(first, next).reason : 'auto_only');
  return {
    candidates: ordered.map((row) => row.candidate),
    reason,
    gap: first ? undefined : gap,
  };
}

function uniqueIntervals(openings: Opening[]) {
  const intervals = new Map<string, Proposal['intervals'][number]>();
  for (const { duty } of openings) {
    for (const span of duty.intervals) {
      intervals.set(`${span.start}/${span.end}`, span);
    }
  }
  return [...intervals.values()];
}

export async function ranking(
  scope: ChurchScope,
  options: {
    data: Audience;
    openings: Opening[];
    omitPositionId?: string;
    rights: PlannerRights;
    now: number;
  },
) {
  const { data, openings, now } = options;
  const users = [
    ...new Set(openings.flatMap((slot) => slot.people.map((person) => person.userId))),
  ];
  const calendar: SchedulingCalendar = { byUser: new Map(), preferences: new Map() };
  const warnings = await dutyWarnings(scope, {
    accounts: data.accounts,
    users,
    intervals: uniqueIntervals(openings),
    omitPositionId: options.omitPositionId,
    calendar,
    now,
  });
  const last = users.length
    ? await lastScheduled(scope, data.accounts, options.rights)
    : new Map<string, string>();
  const proposed = new Map<string, Proposal[]>();

  function rank(slot: Opening) {
    const ranked: Ranked[] = [];
    const start = Math.min(
      ...slot.duty.intervals.filter((span) => span.sharedSlotId === null).map((span) => span.start),
    );
    let gap: Seat['gap'] = slot.people.length ? 'auto_busy' : 'auto_unqualified';
    for (const { userId, name } of slot.people) {
      const duty = { ...slot.duty, userId };
      if (proposed.get(userId)?.some((other) => overlaps(other, duty))) {
        continue;
      }
      const { overlap, unavailable, preferences } = warnings(duty);
      if (overlap || unavailable) {
        continue;
      }
      if (preferences?.includes('frequency_limit') || preferences?.includes('team_limit')) {
        gap = 'auto_limit';
        continue;
      }
      const nearby = calendar.byUser
        .get(userId)
        ?.filter((day) => Math.abs(day.start - start) <= 28 * 86_400_000);
      const workload = new Set(nearby?.map((row) => row.date)).size;
      const date = last.get(userId);
      ranked.push({
        candidate: {
          userId,
          name,
          workload,
          ...(date && { lastScheduled: date }),
          ...(preferences && { preferences }),
        },
        matches: (calendar.preferences.get(userId) ?? 0) - (preferences?.length ?? 0),
      });
    }
    return suggestions(ranked, gap);
  }

  function reserve(slot: Opening, userId: string) {
    const duty = { ...slot.duty, userId };
    const assignments = proposed.get(userId) ?? [];
    assignments.push(duty);
    proposed.set(userId, assignments);
    const days = calendar.byUser.get(userId) ?? [];
    days.push(...services(duty));
    calendar.byUser.set(userId, days);
  }
  return { rank, reserve, warnings };
}
