import type { Database } from '@sundae/libs/db';
import { and, eq, sql } from 'drizzle-orm';
import type { NoticeContent, Plan, PlanTime, ServiceOrder } from '../../contracts';
import { dateAtOffset, maxDayOffset } from '../../Schedule';
import { dutyTimes } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerCommunicationRuleTable as rule,
} from '../index';
import { mailingDates, positionDates } from './Mailing';
import { staffingAccess } from './Ministries';
import { audience, enqueue, identity, leads, manages, scheduledVolunteer } from './Notices';
import type { Audience, Enqueue } from './Notices';
import { scheduleStarts } from './ReadSchedule';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, locksSchedule, positionsFor } from './Volunteers';

export async function notifyReply(
  scope: ChurchScope,
  input: Pick<Plan, 'date' | 'times' | 'starts' | 'serviceTypeId'> & {
    row: PositionRow;
    response: 'accepted' | 'declined' | 'replaced';
    refilled?: boolean;
    data: Audience;
  },
) {
  const { row, serviceTypeId, response, data } = input;
  const volunteer = assignee(row, data.accounts);
  if (!volunteer) {
    return;
  }
  const dates = positionDates(input, row);
  await enqueue(
    scope,
    [...data.accounts.values()]
      .filter((person) => person !== volunteer && leads(data, row, serviceTypeId, person))
      .map((person) => ({
        person,
        event: JSON.stringify(['reply', row.requestId, response]),
        // A refill changes the owner. Keep the original volunteer's membership with the reply.
        scope: {
          actor: input.refilled ? identity(volunteer) : undefined,
          positions: [{ id: row.id, requestId: row.requestId }],
        },
        content: { kind: response, dates, name: volunteer.name, team: row.name },
      })),
  );
}

type Published = { order: ServiceOrder; times: PlanTime[] };

function changes(next: Published, previous?: Published) {
  const fields: NonNullable<NoticeContent['changes']> = [];
  if (previous) {
    const before = new Map(previous.order.items.map((row) => [row.id, row]));
    const arrival = (value: Published) =>
      JSON.stringify(value.times.filter((slot) => slot.kind === 'arrival'));
    if (arrival(next) !== arrival(previous)) {
      fields.push('arrival');
    }
    for (const item of next.order.items) {
      const old = before.get(item.id);
      if (old && old.key !== item.key) {
        fields.push('key');
      }
      if (old && (old.cue !== item.cue || old.transition !== item.transition)) {
        fields.push('cue');
      }
    }
  }
  return [...new Set(fields)];
}

export async function notifyPlan(
  scope: ChurchScope,
  input: Pick<Plan, 'id' | 'date' | 'times' | 'version'> & {
    next?: Published;
    previous?: Published;
  },
) {
  const { id, times, version, next, previous } = input;
  const data = await audience(scope);
  const positions = await positionsFor(scope, id);
  const rows = positions.filter(locksSchedule);
  const changedFields = next && changes(next, previous);
  const groups = Map.groupBy(rows, (row) => assignee(row, data.accounts));
  const entries: Enqueue[] = [];
  for (const [person, duties] of groups) {
    if (person) {
      entries.push({
        person,
        event: JSON.stringify(['publication', id, version]),
        scope: {
          positions: duties.map((row) => ({ id: row.id, requestId: row.requestId })),
          ...(next ? { publicationVersion: version } : { cancellationVersion: version }),
        },
        content: {
          kind: next ? 'publication' : 'cancellation',
          dates: mailingDates(duties.map((row) => ({ row: input, times: dutyTimes(times, row) }))),
          changes: changedFields,
        },
      });
    }
  }
  await enqueue(scope, entries);
}

async function scheduledRows(scope: ChurchScope, now: number) {
  const margin = maxDayOffset + 9;
  return await scope.db
    .select({
      row: position,
      date: plan.date,
      timezone: plan.timezone,
      serviceTypeId: plan.serviceTypeId,
      times: plan.times,
      teamCalls: plan.teamCalls,
      starts: scheduleStarts,
    })
    .from(plan)
    .innerJoin(position, and(eq(plan.churchId, position.churchId), eq(plan.id, position.planId)))
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        sql`${plan.date} BETWEEN ${new Date(now).toISOString()}::date - ${margin}::int AND ${new Date(now).toISOString()}::date + ${margin}::int`,
        sql`EXISTS (SELECT FROM jsonb_array_elements(${plan.times}) AS t WHERE t->>'kind' IN ('service','rehearsal')
        AND (${plan.date} + coalesce((t->>'dayOffset')::int,0)) BETWEEN ${new Date(now).toISOString()}::date - 1 AND ${new Date(now).toISOString()}::date + 8)`,
      ),
    );
}

type ScheduledRow = Awaited<ReturnType<typeof scheduledRows>>[number];

function scheduleAudience(data: Audience, entry: ScheduledRow) {
  const { row, serviceTypeId } = entry;
  const teamId = row.teamId ?? '';
  const saved = data.rules.get(teamId);
  const actor = saved && assignee(saved, data.accounts);
  if (!saved || !actor || !manages(data, teamId, actor)) {
    return null;
  }
  const access = staffingAccess({
    teams: data.teams,
    target: row,
    serviceTypeId,
    userId: actor.userId,
  });
  if (access.unlinked) {
    return null;
  }
  const volunteer = scheduledVolunteer({ row, access, owner: assignee(row, data.accounts) });
  return { saved, teamId, volunteer };
}

function due(data: Audience, entry: ScheduledRow, now: number) {
  const valid = scheduleAudience(data, entry);
  if (!valid) {
    return [];
  }
  const { saved, teamId, volunteer } = valid;
  const { row, starts, serviceTypeId } = entry;
  const entries: Enqueue[] = [];
  for (const slot of dutyTimes(entry.times, { ...row, teamCalls: entry.teamCalls })) {
    const start = starts[slot.id];
    const { kind } = slot;
    if (!start || start <= now || (kind !== 'service' && kind !== 'rehearsal')) {
      continue;
    }
    const dates = [`${dateAtOffset(entry.date, slot.dayOffset)} · ${slot.time} ${entry.timezone}`];
    const scope = {
      positions: [{ id: row.id, requestId: row.requestId }],
      teamId,
      ruleVersion: saved.version,
      slotId: slot.id,
      start,
    };
    const within = (minutes: number) => start - now <= minutes * 60_000;
    if (volunteer && locksSchedule(row) && within(saved.settings[kind])) {
      entries.push({
        person: volunteer,
        event: JSON.stringify([kind, row.requestId, slot.id, start]),
        scope,
        content: { kind, dates, team: row.name, body: saved.settings.reminderText },
      });
    }
    if (
      kind === 'service' &&
      !(volunteer && row.status === 'accepted') &&
      within(saved.settings.gap)
    ) {
      const gap = volunteer ? 'unconfirmed' : 'unfilled';
      for (const person of data.accounts.values()) {
        if (leads(data, row, serviceTypeId, person)) {
          entries.push({
            person,
            event: JSON.stringify([gap, row.id, slot.id, start, row.requestId]),
            scope,
            content: { kind: gap, dates, team: row.name },
          });
        }
      }
    }
  }
  return entries;
}

export async function scheduleNotifications(options: { db: Database; now?: number }) {
  const { db, now = Date.now() } = options;
  const churches = await db.selectDistinct({ churchId: rule.churchId }).from(rule);
  for (const { churchId } of churches) {
    // oxlint-disable-next-line no-await-in-loop -- Bound memory and database connections to one church at a time.
    await db.transaction(async (tx) => {
      const scope = { db: tx, churchId };
      const data = await audience(scope);
      const rows = await scheduledRows(scope, now);
      const entries = rows.flatMap((entry) => due(data, entry, now));
      for (let i = 0; i < entries.length; i += 250) {
        // oxlint-disable-next-line no-await-in-loop -- Bound the size of each insert on the same connection.
        await enqueue(scope, entries.slice(i, i + 250));
      }
    });
  }
}
