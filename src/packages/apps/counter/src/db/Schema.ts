import { integer, pgTable, serial, timestamp } from 'drizzle-orm/pg-core';

// Tables owned by this app. `src/packages/core/drizzle.config.ts` globs every
// installed app package, so `db:generate` picks these up alongside the core
// tables and writes one migration history for the whole deployment.

export const counterSchema = pgTable('counter', {
  id: serial('id').primaryKey(),
  count: integer('count').default(0),
  updatedAt: timestamp('updated_at', { mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
});
