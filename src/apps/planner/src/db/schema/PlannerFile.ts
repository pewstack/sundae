import {
  boolean,
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  timestamp,
} from 'drizzle-orm/pg-core';
import { plannerAssetTable } from './PlannerAsset';

export const plannerFileTable = pgTable(
  'planner_file',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    assetId: text('asset_id').notNull(),
    revision: integer('revision').notNull(),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    deleting: boolean('deleting').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_file_asset_fk',
      columns: [table.churchId, table.assetId],
      foreignColumns: [plannerAssetTable.churchId, plannerAssetTable.id],
    }).onDelete('cascade'),
    uniqueIndex('planner_file_version_idx').on(table.churchId, table.assetId, table.revision),
  ],
);
