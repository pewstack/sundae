import type { Database } from '@sundae/libs/db';
import { eq, sql } from 'drizzle-orm';
import { counterTable } from '../schema/Counter';

/**
 * Reads one counter.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.id - Counter to read.
 * @returns The current count, or `0` when the counter has never been written.
 */
export const readCounter = async (options: { db: Database; id: number }) => {
  // App tables are not registered on the core connection, so the relational
  // query API (`db.query.counterTable`) is not available here
  const [result] = await options.db
    .select({ count: counterTable.count })
    .from(counterTable)
    .where(eq(counterTable.id, options.id))
    .limit(1);

  return result?.count ?? 0;
};

/**
 * Adds to one counter, creating it when it does not exist yet.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.id - Counter to add to.
 * @param options.increment - How much to add.
 * @returns The count after the increment.
 */
export const incrementCounter = async (options: {
  db: Database;
  id: number;
  increment: number;
}) => {
  const [result] = await options.db
    .insert(counterTable)
    .values({ id: options.id, count: options.increment })
    .onConflictDoUpdate({
      target: counterTable.id,
      set: { count: sql`${counterTable.count} + ${options.increment}` },
    })
    .returning({ count: counterTable.count });

  return result?.count ?? 0;
};
