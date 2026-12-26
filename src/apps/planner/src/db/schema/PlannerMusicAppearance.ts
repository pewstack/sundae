import { songRevisionTable } from '@sundae/app-songs/db';
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { plannerPublicationTable } from './PlannerPublication';

// A locator into an approved order or a completion, refreshed by the database
// when either changes. Keep private details in the original documents.
export const plannerMusicAppearanceTable = pgTable(
  'planner_music_appearance',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    serviceId: text('service_id').notNull(),
    performed: boolean('performed').notNull(),
    ordinal: integer('ordinal').notNull(),
    songId: text('song_id').notNull(),
    arrangementId: text('arrangement_id').notNull(),
    revisionId: text('revision_id').notNull(),
    date: date('date').notNull(),
    instant: timestamp('instant', { withTimezone: true }).notNull(),
    clock: text('clock').notNull(),
  },
  (table) => [
    primaryKey({
      name: 'planner_music_appearance_pk',
      columns: [table.churchId, table.planId, table.serviceId, table.performed, table.ordinal],
    }),
    foreignKey({
      name: 'planner_music_publication_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPublicationTable.churchId, plannerPublicationTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'planner_music_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }).onDelete('cascade'),
    index('planner_music_song_idx').on(
      table.churchId,
      table.songId,
      table.performed,
      table.instant,
      table.planId,
      table.ordinal,
      table.serviceId,
    ),
    index('planner_music_arrangement_idx').on(
      table.churchId,
      table.songId,
      table.arrangementId,
      table.performed,
      table.instant,
      table.planId,
      table.ordinal,
      table.serviceId,
    ),
    index('planner_music_revision_idx').on(table.churchId, table.revisionId),
  ],
);
