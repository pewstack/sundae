import type { Database } from '@sundae/libs/db';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { CalendarEvent } from '../../Calendar';
import type { PlanTime, TeamPosition, TeamCalls } from '../../contracts';
import { maxDayOffset } from '../../Schedule';
import { dutyTimes, slotMinutes } from '../../Volunteers';
import {
  plannerCalendarTable as calendar,
  plannerPlanTable as plan,
  plannerPositionTable as position,
} from '../index';
import { typeFilter } from './Access';
import { digest, hex } from './Digest';
import { scheduleStarts } from './ReadSchedule';
import { roster } from './Volunteers';

export { calendarText } from '../../Calendar';

// Writers hold the draft lock. DTSTAMP only preserves whole seconds, even for rapid changes.
export function calendarRevision(
  draft: Pick<typeof plan.$inferSelect, 'version' | 'calendarUpdatedAt'>,
) {
  const previous = Math.floor((draft.calendarUpdatedAt?.getTime() ?? 0) / 1000);
  const second = Math.max(Math.floor(Date.now() / 1000), previous + 1);
  return { calendarVersion: draft.version + 1, calendarUpdatedAt: new Date(second * 1000) };
}

export async function changeCalendar(options: {
  db: Database;
  churchId: string;
  userId: string;
  locale: string;
  operation: unknown;
}) {
  const { churchId, userId, operation, locale } = options;
  return await options.db.transaction(async (db) => {
    const accounts = await roster({ db, churchId }, [userId]);
    const actor = accounts.get(userId);
    if (!actor) {
      return null;
    }
    if (operation === 'revoke') {
      await db
        .delete(calendar)
        .where(and(eq(calendar.churchId, churchId), eq(calendar.userId, userId)));
      return '';
    }
    if (operation !== 'generate') {
      return null;
    }
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const fields = { membership: actor.membership, digest: await digest(token), locale };
    await db
      .insert(calendar)
      .values({ churchId, userId, ...fields })
      .onConflictDoUpdate({
        target: [calendar.churchId, calendar.userId],
        set: fields,
      });
    return token;
  });
}

async function identifyEvent(key: string, event: CalendarEvent) {
  event.uid = await digest(key);
}

// Old feeds omitted arrivals until someone explicitly chose their attendance.
export function legacyArrival(
  slot: PlanTime,
  row: Pick<TeamPosition, 'teamId' | 'attendance' | 'calls'> & { teamCalls: TeamCalls },
) {
  return (
    slot.kind === 'arrival' &&
    slot.optIn === undefined &&
    row.attendance?.[slot.id] === undefined &&
    row.calls?.[slot.id] === undefined &&
    (!row.teamId || row.teamCalls[row.teamId]?.[slot.id] === undefined)
  );
}

export async function readCalendar(database: Database, token: string) {
  if (!/^[a-f0-9]{64}$/u.test(token)) {
    return null;
  }
  const tokenDigest = await digest(token);
  const snapshot = await database.transaction(
    async (db) => {
      const [feed] = await db.select().from(calendar).where(eq(calendar.digest, tokenDigest));
      if (!feed) {
        return null;
      }
      const { churchId, userId, membership, locale } = feed;
      const accounts = await roster({ db, churchId }, [userId]);
      const actor = accounts.get(userId);
      if (actor?.membership !== membership) {
        return null;
      }
      const rows = await db
        .select({
          id: plan.id,
          sequence: plan.calendarVersion,
          stamp: plan.calendarUpdatedAt,
          venue: plan.venue,
          times: plan.times,
          starts: scheduleStarts,
          name: position.name,
          serviceId: position.serviceId,
          serviceIds: position.serviceIds,
          teamCalls: plan.teamCalls,
          teamId: position.teamId,
          calls: position.calls,
          attendance: position.attendance,
        })
        .from(position)
        .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
        .where(
          and(
            eq(plan.churchId, churchId),
            typeFilter(plan.serviceTypeId, actor.rights),
            eq(position.userId, userId),
            eq(position.membership, membership),
            eq(position.status, 'accepted'),
            isNotNull(position.respondedAt),
            eq(plan.archived, false),
            eq(plan.cancelled, false),
            sql`${plan.date} >= CURRENT_DATE - ${maxDayOffset + 3}::int`,
          ),
        )
        .orderBy(plan.date, plan.id, position.id);
      return { churchId, userId, membership, locale, rows };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
  if (!snapshot) {
    return null;
  }
  const { churchId, userId, membership, locale, rows } = snapshot;
  // Two accepted positions at the same rehearsal produce one calendar event.
  const events = new Map<string, CalendarEvent>();
  const now = Date.now();
  for (const row of rows) {
    if (row.sequence === null || !row.stamp) {
      continue;
    }
    for (const slot of dutyTimes(row.times, row)) {
      const start = row.starts[slot.id];
      const minutes = slotMinutes(slot);
      if (legacyArrival(slot, row) || !start || start + minutes * 60_000 <= now) {
        continue;
      }
      const key = JSON.stringify([churchId, userId, membership, row.id, slot.id]);
      const event = events.get(key);
      if (event) {
        event.positions.push(row.name);
      } else {
        events.set(key, {
          uid: '',
          sequence: row.sequence,
          start,
          minutes,
          stamp: row.stamp,
          kind: slot.kind,
          positions: [row.name],
          venue: row.venue,
        });
      }
    }
  }
  const pending: Promise<void>[] = [];
  for (const [key, event] of events) {
    pending.push(identifyEvent(key, event));
    if (pending.length === 32) {
      // oxlint-disable-next-line no-await-in-loop -- Bound digest concurrency across the full feed.
      await Promise.all(pending);
      pending.length = 0;
    }
  }
  await Promise.all(pending);
  return { locale, events: [...events.values()] };
}
