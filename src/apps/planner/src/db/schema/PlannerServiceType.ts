import { churchTable } from '@sundae/app-churches/db';
import { sql } from 'drizzle-orm';
import { integer, jsonb, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import type { MediaPin } from '../../contracts';

export const plannerServiceTypeTable = pgTable(
  'planner_service_type',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    media: jsonb('media').$type<MediaPin[]>().default([]).notNull(),
    name: text('name').notNull(),
    venue: text('venue').notNull(),
    timezone: text('timezone').notNull(),
    time: text('time').notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    uniqueIndex('planner_service_type_name_idx').on(table.churchId, sql`lower(${table.name})`),
  ],
);
