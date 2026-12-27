import type { SQL } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { slotMinutes } from '../../Volunteers';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';

// Resolve each local start before adding elapsed minutes, including across clock changes.
export const scheduleSlots = sql`
  SELECT slot->>'kind' AS kind, starts_at, starts_at + make_interval(mins => coalesce((slot->>'minutes')::int,
    CASE WHEN slot->>'kind' = 'arrival' THEN ${slotMinutes({ kind: 'arrival' })}::int
         ELSE ${slotMinutes({ kind: 'service' })}::int END)) AS ends_at,
    (slot->>'optIn')::boolean AS opt_in,
    CASE WHEN slot->>'kind' <> 'service' THEN slot->>'id' END AS shared_id,
    CASE WHEN slot->>'kind' = 'service' THEN slot->>'id' END AS service_id
  FROM jsonb_array_elements(${plan.times}) slot
  CROSS JOIN LATERAL (
    SELECT (${plan.date} + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time)
      AT TIME ZONE ${plan.timezone} AS starts_at
  ) clock`;

export const selectedService = sql`coalesce(${position.serviceIds} ? (slot->>'id'), ${position.serviceId} = slot->>'id', true)`;

export const positionSlots = sql`${scheduleSlots}
  WHERE CASE WHEN slot->>'kind' = 'service' THEN
    ${selectedService}
  ELSE coalesce(
    (${position.attendance}->>(slot->>'id'))::boolean,
    (${position.calls}->>(slot->>'id'))::boolean,
    (${plan.teamCalls}->${position.teamId}->>(slot->>'id'))::boolean,
    NOT (slot->>'optIn')::boolean, true)
  END`;

function starts(filter: SQL) {
  return sql<Record<string, number>>`(
      SELECT jsonb_object_agg(slot->>'id', 1000 * extract(epoch FROM
        ((${plan.date} + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE ${plan.timezone})))
      FROM jsonb_array_elements(${plan.times}) AS slot ${filter}
    )`;
}

export const scheduleStarts = starts(sql``);
export const serviceStarts = starts(sql`WHERE slot->>'kind' = 'service'`);
