import type { Seeder } from '@sundae/libs/registry';
import { counterTable } from '../db/schema/Counter';

/**
 * Seeds one counter with a non-zero value. The counter has no church, so
 * unlike the other optional apps this needs no church to check against.
 */
export const seeder: Seeder = {
  appId: 'counter',
  run: async ({ runtime }) => {
    await runtime.db
      .insert(counterTable)
      .values({ id: 1, count: 42 })
      .onConflictDoNothing({ target: counterTable.id });
  },
};
