import { sql } from 'drizzle-orm';
import type { plannerPlanTable, plannerPublicationTable } from '../index';

export function starts(source: typeof plannerPlanTable | typeof plannerPublicationTable) {
  // Resolve local starts once in PostgreSQL so elapsed durations cross clock changes.
  return sql<Record<string, number>>`(
    SELECT jsonb_object_agg(slot->>'id', 1000 * extract(epoch FROM
      ((${source.date} + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE ${source.timezone})))
    FROM jsonb_array_elements(${source.times}) AS slot WHERE slot->>'kind' = 'service'
  )`;
}
