import { churchTable } from '@sundae/app-churches/db';
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import type { NoteCategory, Restriction } from '../../contracts';

export const plannerSettingsTable = pgTable('planner_settings', {
  churchId: text('church_id')
    .primaryKey()
    .references(() => churchTable.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  categories: jsonb('categories').$type<NoteCategory[]>().default([]).notNull(),
  restrictions: jsonb('restrictions').$type<Restriction[]>().default([]).notNull(),
});
