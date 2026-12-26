import { sql } from 'drizzle-orm';
import { foreignKey, jsonb, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import type { MediaPin, PlanTime, Position, ServiceOrder, TeamCalls } from '../../contracts';
import { plannerServiceTypeTable } from './PlannerServiceType';

export const plannerTemplateTable = pgTable(
  'planner_template',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    media: jsonb('media').$type<MediaPin[]>().default([]).notNull(),
    name: text('name').notNull(),
    serviceTypeId: text('service_type_id').notNull(),
    timezone: text('timezone').notNull(),
    venue: text('venue').notNull(),
    teamCalls: jsonb('team_calls').$type<TeamCalls>().default({}).notNull(),
    positions: jsonb('positions').$type<Position[]>().default([]).notNull(),
    times: jsonb('times').$type<PlanTime[]>().notNull(),
    order: jsonb('service_order').$type<ServiceOrder>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_template_service_type_fk',
      columns: [table.churchId, table.serviceTypeId],
      foreignColumns: [plannerServiceTypeTable.churchId, plannerServiceTypeTable.id],
    }).onDelete('cascade'),
    uniqueIndex('planner_template_name_idx').on(table.churchId, sql`lower(${table.name})`),
  ],
);
