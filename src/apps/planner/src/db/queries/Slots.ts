import { sql } from 'drizzle-orm';
import { slotMinutes } from '../../Volunteers';
import type { plannerPublicationTable } from '../index';
import { plannerPlanTable as plan, plannerPositionTable as position } from '../index';

// Resolve each local start before adding elapsed minutes, including across clock changes.
export function slotsFor(source: typeof plan | typeof plannerPublicationTable) {
  return sql`
  SELECT slot->>'kind' AS kind, starts_at, starts_at + make_interval(mins => coalesce((slot->>'minutes')::int,
    CASE WHEN slot->>'kind' = 'arrival' THEN ${slotMinutes({ kind: 'arrival' })}::int
         ELSE ${slotMinutes({ kind: 'service' })}::int END)) AS ends_at,
    (slot->>'optIn')::boolean AS opt_in,
    CASE WHEN slot->>'kind' <> 'service' THEN slot->>'id' END AS shared_id,
    CASE WHEN slot->>'kind' = 'service' THEN slot->>'id' END AS service_id
  FROM jsonb_array_elements(${source.times}) slot
  CROSS JOIN LATERAL (
    SELECT (${source.date} + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time)
      AT TIME ZONE ${source.timezone} AS starts_at
  ) clock`;
}

export const scheduleSlots = slotsFor(plan);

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

export const scheduleStarts = sql<Record<string, number>>`(
      SELECT jsonb_object_agg(slot->>'id', 1000 * extract(epoch FROM
        ((${plan.date} + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE ${plan.timezone})))
      FROM jsonb_array_elements(${plan.times}) AS slot
    )`;
