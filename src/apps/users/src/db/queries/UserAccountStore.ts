import type { Database } from '@sundae/libs/db';
import { eq } from 'drizzle-orm';
import { userTable } from '../schema/User';

/**
 * Whether an address already has an account.
 *
 * The authentication pages ask before a session exists, to tell a visitor who
 * signs in from one who still has to register.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.email - Address to look for.
 * @returns Whether an account exists for the address.
 */
export const hasAccountForEmail = async (options: { db: Database; email: string }) => {
  // Accounts are stored under the normalised address, so the lookup normalises
  // the one it was handed.
  const [account] = await options.db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, options.email.trim().toLowerCase()))
    .limit(1);

  return account !== undefined;
};
