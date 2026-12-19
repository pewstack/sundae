import { organizationMemberTable } from '@sundae/app-organizations/db';
import { parsePermissionSet } from '@sundae/app-organizations/validations';
import type { Database } from '@sundae/libs/db';
import type { AppDefinition } from '@sundae/libs/registry';
import { and, eq } from 'drizzle-orm';
import { resolveChurchRole } from '../../roles';
import { churchTable } from '../schema/Church';
import { churchAppTable } from '../schema/ChurchApp';
import { churchMemberTable } from '../schema/ChurchMember';
import { churchRoleTable } from '../schema/ChurchRole';

/**
 * Creates a church and the membership, role and apps it starts with.
 *
 * The church, its first member, its configurable `member` role and its seeded
 * apps are written together, so a church never exists without an administrator
 * who can manage it or a default role to configure.
 * @param options Creation settings.
 * @param options.db Connection to the platform schema.
 * @param options.organizationId Organization the church belongs to.
 * @param options.name Church name.
 * @param options.slug Church slug, unique within the organization.
 * @param options.creatorId User who creates the church and administers it first.
 * @param options.apps Apps to switch on, usually every app the deployment offers. Required apps always run, so they are not recorded.
 * @returns The church that was created.
 */
export const createChurch = async (options: {
  db: Database;
  organizationId: string;
  name: string;
  slug: string;
  creatorId: string;
  apps?: readonly AppDefinition[];
}) => {
  const { db, organizationId, name, slug, creatorId } = options;
  const id = crypto.randomUUID();
  const appIds = [
    ...new Set((options.apps ?? []).filter((app) => app.required !== true).map((app) => app.id)),
  ];

  await db.transaction(async (tx) => {
    await tx.insert(churchTable).values({ id, organizationId, name, slug });
    await tx.insert(churchMemberTable).values({
      id: crypto.randomUUID(),
      churchId: id,
      userId: creatorId,
      role: 'admin',
    });
    await tx.insert(churchRoleTable).values({
      id: crypto.randomUUID(),
      churchId: id,
      name: 'member',
      permission: JSON.stringify({}),
    });

    if (appIds.length > 0) {
      await tx.insert(churchAppTable).values(
        appIds.map((appId) => ({
          id: crypto.randomUUID(),
          churchId: id,
          appId,
          enabled: true,
          enabledAt: new Date(),
          enabledBy: creatorId,
        })),
      );
    }
  });

  return { id, organizationId, name, slug };
};

const selectChurchesForUser = async (options: {
  db: Database;
  organizationId?: string;
  userId: string;
}) => {
  const rows = await options.db
    .select({
      id: churchTable.id,
      name: churchTable.name,
      organizationId: churchTable.organizationId,
      organizationRole: organizationMemberTable.role,
      churchRole: churchMemberTable.role,
    })
    .from(churchTable)
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.organizationId, churchTable.organizationId),
        eq(organizationMemberTable.userId, options.userId),
      ),
    )
    .leftJoin(
      churchMemberTable,
      and(
        eq(churchMemberTable.churchId, churchTable.id),
        eq(churchMemberTable.userId, options.userId),
      ),
    )
    .where(
      options.organizationId === undefined
        ? undefined
        : eq(churchTable.organizationId, options.organizationId),
    )
    .orderBy(churchTable.createdAt);

  return rows.flatMap((row) => {
    const role = resolveChurchRole(row);

    return role === null
      ? []
      : [{ id: row.id, name: row.name, organizationId: row.organizationId, role }];
  });
};

/**
 * Lists the churches of an organization a user may open.
 *
 * Organization owners and admins see every church their organization runs;
 * everyone else sees the churches they belong to. A user may hold as many
 * church memberships within one organization as they are given.
 * @param options Lookup settings.
 * @param options.db Connection to the platform schema.
 * @param options.organizationId Organization to list.
 * @param options.userId User whose memberships decide what is listed.
 * @returns The churches the user may open, oldest first.
 */
export const listChurchesForUser = async (options: {
  db: Database;
  organizationId: string;
  userId: string;
}) => await selectChurchesForUser(options);

/**
 * Lists every church a user may open, whichever organization it belongs to.
 *
 * A caller that carries no active organization — a connected LLM tool holds
 * only a user — starts here and names a church on every later call.
 * @param options Lookup settings.
 * @param options.db Connection to the platform schema.
 * @param options.userId User whose memberships decide what is listed.
 * @returns The churches the user may open, oldest first.
 */
export const listAllChurchesForUser = async (options: { db: Database; userId: string }) =>
  await selectChurchesForUser(options);

/**
 * Reads a user's access to one church, with what their role grants.
 *
 * Membership is per church, so belonging to the organization grants nothing
 * on its own — except to its owner and admins, who administer every church
 * their organization runs.
 * @param options Lookup settings.
 * @param options.db Connection to the platform schema.
 * @param options.churchId Church to open.
 * @param options.userId User asking for it.
 * @returns The church, the user's role in it and the grant that role carries, or `null` without access.
 */
export const findChurchAccess = async (options: {
  db: Database;
  churchId: string;
  userId: string;
}) => {
  const [access] = await options.db
    .select({
      id: churchTable.id,
      organizationId: churchTable.organizationId,
      name: churchTable.name,
      slug: churchTable.slug,
      organizationRole: organizationMemberTable.role,
      churchRole: churchMemberTable.role,
      grant: churchRoleTable.permission,
    })
    .from(churchTable)
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.organizationId, churchTable.organizationId),
        eq(organizationMemberTable.userId, options.userId),
      ),
    )
    .leftJoin(
      churchMemberTable,
      and(
        eq(churchMemberTable.churchId, churchTable.id),
        eq(churchMemberTable.userId, options.userId),
      ),
    )
    .leftJoin(
      churchRoleTable,
      and(
        eq(churchRoleTable.churchId, churchTable.id),
        eq(churchRoleTable.name, churchMemberTable.role),
      ),
    )
    .where(eq(churchTable.id, options.churchId))
    .limit(1);

  if (!access) {
    return null;
  }

  const role = resolveChurchRole(access);

  if (role === null) {
    return null;
  }

  return {
    id: access.id,
    organizationId: access.organizationId,
    name: access.name,
    slug: access.slug,
    role,
    grant: parsePermissionSet(access.grant),
  };
};
