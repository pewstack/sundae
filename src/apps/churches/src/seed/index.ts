import type { OrganizationsSeed } from '@sundae/app-organizations/seed';
import type { UsersSeed } from '@sundae/app-users/seed';
import type { Seeder } from '@sundae/libs/registry';
import { requireSeed } from '@sundae/libs/registry';
import { setChurchApp } from '../db/queries/ChurchAppStore';
import { churchTable } from '../db/schema/Church';
import { churchMemberTable } from '../db/schema/ChurchMember';
import { churchRoleTable } from '../db/schema/ChurchRole';

type SeededChurch = { churchId: string; name: string; slug: string };

const churches = {
  east: { churchId: 'seed-church-riverside-east', name: 'Riverside East', slug: 'riverside-east' },
  west: { churchId: 'seed-church-riverside-west', name: 'Riverside West', slug: 'riverside-west' },
} satisfies Record<'east' | 'west', SeededChurch>;

export type ChurchesSeed = {
  editorId: string;
  readerId: string;
  /** Non-required apps this deployment offers, switched on for both seeded churches. */
  enabledAppIds: string[];
  churches: typeof churches;
};

/**
 * Seeds two churches under the sample organization — Riverside East and
 * Riverside West — with the editor as admin of both and the read-only member
 * a plain member of both, holding no permissions yet. Every optional app this
 * deployment offers is switched on for both, so an app's own seeder can tell
 * from `enabledAppIds` whether to add data here and configure what the
 * `member` role may read in each church.
 */
export const seeder: Seeder<ChurchesSeed> = {
  appId: 'churches',
  run: async ({ runtime, catalog, ids }) => {
    const { accounts } = requireSeed<UsersSeed>(ids, 'users');
    const { organizationId } = requireSeed<OrganizationsSeed>(ids, 'organizations');
    const editorId = accounts.editor.id;
    const readerId = accounts.reader.id;
    const optional = catalog.apps.filter((app) => !app.required);

    await Promise.all(
      Object.entries(churches).map(async ([key, church]) => {
        await runtime.db
          .insert(churchTable)
          .values({
            id: church.churchId,
            organizationId,
            name: church.name,
            slug: church.slug,
          })
          .onConflictDoNothing({ target: churchTable.id });

        await runtime.db
          .insert(churchMemberTable)
          .values([
            {
              id: `seed-church-member-${key}-editor`,
              churchId: church.churchId,
              userId: editorId,
              role: 'admin',
            },
            {
              id: `seed-church-member-${key}-reader`,
              churchId: church.churchId,
              userId: readerId,
              role: 'member',
            },
          ])
          .onConflictDoNothing({
            target: [churchMemberTable.churchId, churchMemberTable.userId],
          });

        await runtime.db
          .insert(churchRoleTable)
          .values({
            id: `seed-church-role-${key}-member`,
            churchId: church.churchId,
            name: 'member',
            permission: '{}',
          })
          .onConflictDoNothing({ target: [churchRoleTable.churchId, churchRoleTable.name] });

        await Promise.all(
          optional.map(async (app) => {
            await setChurchApp({
              db: runtime.db,
              catalog,
              churchId: church.churchId,
              appId: app.id,
              enabled: true,
              actorId: editorId,
            });
          }),
        );
      }),
    );

    return { editorId, readerId, enabledAppIds: optional.map((app) => app.id), churches };
  },
};
