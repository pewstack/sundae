import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { PlanNote, MediaPin, PlanTime, ServiceOrder, TeamCalls } from '../../contracts';
import { plannerServiceTypeTable } from './PlannerServiceType';

export function planColumns() {
  return {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    media: jsonb('media').$type<MediaPin[]>().default([]).notNull(),
    serviceTypeId: text('service_type_id').notNull(),
    date: date('date').notNull(),
    timezone: text('timezone').notNull(),
    title: text('title').notNull(),
    theme: text('theme').notNull(),
    series: text('series').default('').notNull(),
    season: text('season').default('').notNull(),
    speaker: text('speaker').default('').notNull(),
    worshipLeader: text('worship_leader').default('').notNull(),
    scripture: text('scripture').notNull(),
    venue: text('venue').notNull(),
    notes: text('notes').notNull(),
    extraNotes: jsonb('extra_notes').$type<PlanNote[]>().default([]).notNull(),
    // Store local clocks and relative calendar days together under the plan version.
    times: jsonb('times').$type<PlanTime[]>().notNull(),
    order: jsonb('service_order')
      .$type<ServiceOrder>()
      .default({ targetMinutes: null, items: [] })
      .notNull(),
    cancelled: boolean('cancelled').default(false).notNull(),
    archived: boolean('archived').default(false).notNull(),
    version: integer('version').default(1).notNull(),
  };
}

export const plannerPlanTable = pgTable(
  'planner_plan',
  {
    ...planColumns(),
    teamCalls: jsonb('team_calls').$type<TeamCalls>().default({}).notNull(),
    cancellationVersion: integer('cancellation_version'),
    calendarVersion: integer('calendar_version'),
    calendarUpdatedAt: timestamp('calendar_updated_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_plan_service_type_fk',
      columns: [table.churchId, table.serviceTypeId],
      foreignColumns: [plannerServiceTypeTable.churchId, plannerServiceTypeTable.id],
    }).onDelete('cascade'),
    index('planner_plan_date_idx').on(table.churchId, table.archived, table.date, table.id),
  ],
);
