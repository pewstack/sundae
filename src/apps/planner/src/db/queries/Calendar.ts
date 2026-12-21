import type { Database } from '@sundae/libs/db';
import { and, eq, sql } from 'drizzle-orm';
import type { CalendarEvent } from '../../Calendar';
import { maxDayOffset } from '../../Schedule';
import { dutyTimes, slotMinutes } from '../../Volunteers';
import {
  plannerCalendarTable as calendar,
  plannerPlanTable as plan,
  plannerPositionTable as position,
} from '../index';
import { digest, hex } from './Digest';
import { scheduleStarts } from './ReadSchedule';
import { roster } from './Volunteers';

export { calendarText } from '../../Calendar';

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

export async function readCalendar(database: Database, token: string) {
  if (!/^[a-f0-9]{64}$/u.test(token)) {
    return null;
  }
  return await database.transaction(
    async (db) => {
      const [feed] = await db
        .select()
        .from(calendar)
        .where(eq(calendar.digest, await digest(token)));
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
          sequence: plan.version,
          venue: plan.venue,
          times: plan.times,
          starts: scheduleStarts,
          name: position.name,
          serviceId: position.serviceId,
          respondedAt: position.respondedAt,
        })
        .from(position)
        .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
        .where(
          and(
            eq(plan.churchId, churchId),
            eq(position.userId, userId),
            eq(position.membership, membership),
            eq(position.status, 'accepted'),
            eq(plan.archived, false),
            eq(plan.cancelled, false),
            sql`${plan.date} >= CURRENT_DATE - ${maxDayOffset + 3}::int`,
          ),
        )
        .orderBy(plan.date, plan.id, position.id);
      // Two accepted positions at the same rehearsal produce one calendar event.
      const events = new Map<string, CalendarEvent>();
      const now = Date.now();
      for (const row of rows) {
        for (const slot of dutyTimes(row.times, row.serviceId)) {
          const start = row.starts[slot.id];
          const minutes = slotMinutes(slot);
          if (
            slot.kind === 'arrival' ||
            !row.respondedAt ||
            !start ||
            start + minutes * 60_000 <= now
          ) {
            continue;
          }
          const key = JSON.stringify([churchId, userId, membership, row.id, slot.id]);
          const event = events.get(key);
          if (event) {
            event.positions.push(row.name);
            if (row.respondedAt > event.stamp) {
              event.stamp = row.respondedAt;
            }
          } else {
            events.set(key, {
              uid: '',
              sequence: row.sequence,
              start,
              minutes,
              stamp: row.respondedAt,
              kind: slot.kind,
              positions: [row.name],
              venue: row.venue,
            });
          }
        }
      }
      return {
        locale,
        events: await Promise.all(
          [...events].map(async ([key, event]) => ({ ...event, uid: await digest(key) })),
        ),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
