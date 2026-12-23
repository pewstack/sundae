import type { UsersSeed } from '@sundae/app-users/seed';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { organizationTable } from '../db/schema/Organization';
import { organizationMemberTable } from '../db/schema/OrganizationMember';

const organizationId = 'seed-org';

export type OrganizationsSeed = { organizationId: string };

/**
 * Seeds one sample organization and assigns the two sample accounts to it:
 * the editor as owner, the read-only member as a plain member.
 */
export const seeder: Seeder<OrganizationsSeed> = {
  appId: 'organizations',
  run: async ({ runtime, ids }) => {
    const { accounts } = requireSeed<UsersSeed>(ids, 'users');

    await runtime.db
      .insert(organizationTable)
      .values({
        id: organizationId,
        name: 'Sundae Sample Network',
        slug: 'sundae-sample-network',
      })
      .onConflictDoNothing({ target: organizationTable.id });

    await runtime.db
      .insert(organizationMemberTable)
      .values([
        {
          id: 'seed-org-member-editor',
          organizationId,
          userId: accounts.editor.id,
          role: 'owner',
        },
        {
          id: 'seed-org-member-reader',
          organizationId,
          userId: accounts.reader.id,
          role: 'member',
        },
      ])
      .onConflictDoNothing({
        target: [organizationMemberTable.organizationId, organizationMemberTable.userId],
      });

    return { organizationId };
  },
};
