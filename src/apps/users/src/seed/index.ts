import type { Seeder } from '@sundae/libs/registry';
import { hashPassword } from 'better-auth/crypto';
import { accountTable } from '../db/schema/Account';
import { userTable } from '../db/schema/User';
import { sampleAccounts, sampleAccountPassword } from '../SampleAccounts';

export { sampleAccountPassword } from '../SampleAccounts';

export type UsersSeed = { accounts: typeof sampleAccounts };

/**
 * Seeds two sample accounts: an editor and a read-only member. Later seeders
 * assign them memberships and roles so a developer can sign in as either and
 * exercise both sides of an access check.
 *
 * Fixed IDs make this idempotent: a row already there is left untouched,
 * including its password, so running the seed again changes nothing.
 */
export const seeder: Seeder<UsersSeed> = {
  appId: 'users',
  run: async ({ runtime }) => {
    const password = await hashPassword(sampleAccountPassword);

    await Promise.all(
      Object.values(sampleAccounts).map(async (account) => {
        await runtime.db
          .insert(userTable)
          .values({
            id: account.id,
            name: account.name,
            email: account.email,
            emailVerified: true,
          })
          .onConflictDoNothing({ target: userTable.id });

        await runtime.db
          .insert(accountTable)
          .values({
            id: account.id,
            accountId: account.id,
            providerId: 'credential',
            userId: account.id,
            password,
          })
          .onConflictDoNothing({ target: accountTable.id });
      }),
    );

    return { accounts: sampleAccounts };
  },
};
