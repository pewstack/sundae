import { organizationMemberTable, organizationTable } from '@sundae/app-organizations/db';
import { administersOrganization } from '@sundae/app-organizations/roles';
import { parsePermissionSet } from '@sundae/app-organizations/validations';
import { userTable } from '@sundae/app-users/db';
import type { Database } from '@sundae/libs/db';
import type { AppDefinition } from '@sundae/libs/registry';
import { and, eq, inArray, like, lte, sql } from 'drizzle-orm';
import { inheritsChurchAdmin, resolveChurchRole } from '../../roles';
import { defaultChurchTimezone, TimezoneValidation } from '../../validations/Timezone';
import { churchTable } from '../schema/Church';
import { churchAppTable } from '../schema/ChurchApp';
import { churchMemberTable } from '../schema/ChurchMember';
import { churchRoleTable } from '../schema/ChurchRole';

/**
 * Turns a church name into a URL-safe slug: lowercase letters, numbers and hyphens.
 * @param value - Name to derive the slug from.
 * @returns The slug, or "church" when the name has no sluggable characters.
 */
const slugify = (value: string) => {
  const slug = value
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036F]/gu, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '-')
    .replaceAll(/^-|-$/gu, '');
  return slug || 'church';
};

/**
 * Creates a church and the membership, role and apps it starts with.
 *
 * The church, its first member, its configurable `member` role and its seeded
 * apps are written together, so a church never exists without an administrator
 * who can manage it or a default role to configure. The slug is derived from
 * the name, appending `-2`, `-3`, … until it is free within the organization.
 * @param options - Creation settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization the church belongs to.
 * @param options.name - Church name.
 * @param options.creatorId - User who creates the church and administers it first.
 * @param options.apps - Offered apps. Only optional apps enabled by default need a row.
 * @returns The church that was created.
 */
export const createChurch = async (options: {
  db: Database;
  organizationId: string;
  name: string;
  creatorId: string;
  apps?: readonly AppDefinition[];
}) => {
  const { db, organizationId, name, creatorId } = options;
  const id = crypto.randomUUID();
  const defaults = options.apps?.filter((app) => !app.required && app.enabledByDefault !== false);
  const appIds = [...new Set(defaults?.map((app) => app.id))];

  const slug = await db.transaction(async (tx) => {
    const base = slugify(name);
    const existing = await tx
      .select({ slug: churchTable.slug })
      .from(churchTable)
      .where(
        and(eq(churchTable.organizationId, organizationId), like(churchTable.slug, `${base}%`)),
      );
    const taken = new Set(existing.map((row) => row.slug));
    let candidate = base;
    for (let attempt = 2; taken.has(candidate); attempt += 1) {
      candidate = `${base}-${attempt}`;
    }

    const [organization] = await tx
      .select({ metadata: organizationTable.metadata })
      .from(organizationTable)
      .where(eq(organizationTable.id, organizationId));
    const timezone = defaultChurchTimezone(organization?.metadata ?? null);
    await tx.insert(churchTable).values({ id, organizationId, name, slug: candidate, timezone });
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

    return candidate;
  });

  return { id, organizationId, name, slug };
};

/**
 * Lists the churches a user may open across their organizations.
 *
 * Organization owners and admins see every church their organization runs;
 * everyone else sees the churches they belong to. A user may hold as many
 * church memberships within one organization as they are given.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Optional organization to limit the list to.
 * @param options.userId - User whose memberships decide what is listed.
 * @returns Accessible churches with their organization, oldest first within each organization.
 */
export const listChurchesForUser = async (options: {
  db: Database;
  organizationId?: string;
  userId: string;
}) => {
  const rows = await options.db
    .select({
      id: churchTable.id,
      name: churchTable.name,
      slug: churchTable.slug,
      organizationId: churchTable.organizationId,
      organizationName: organizationTable.name,
      organizationRole: organizationMemberTable.role,
      churchRole: churchMemberTable.role,
    })
    .from(churchTable)
    .innerJoin(organizationTable, eq(organizationTable.id, churchTable.organizationId))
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
    .orderBy(organizationTable.name, churchTable.organizationId, churchTable.createdAt);

  return rows.flatMap((row) => {
    const role = resolveChurchRole(row);

    const { id, name, slug, organizationId, organizationName } = row;
    const inherited = inheritsChurchAdmin(row.organizationRole);
    return role === null
      ? []
      : [{ id, name, slug, organizationId, organizationName, role, inherited }];
  });
};

/**
 * Reads a user's access to one church, with what their role grants.
 *
 * Membership is per church, so belonging to the organization grants nothing
 * on its own — except to its owner and admins, who administer every church
 * their organization runs.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.churchId - Church to open.
 * @param options.userId - User asking for it.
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
      timezone: churchTable.timezone,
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
    timezone: access.timezone,
    role,
    inherited: inheritsChurchAdmin(access.organizationRole),
    grant: parsePermissionSet(access.grant),
  };
};

/**
 * Sets the time zone for one church in the specified organization.
 * @param options - Target church, organization and time zone.
 * @throws {Error} When the time zone is unsupported.
 */
export async function setChurchTimezone(options: {
  db: Database;
  organizationId: string;
  churchId: string;
  timezone: string;
}) {
  await options.db
    .update(churchTable)
    .set({ timezone: TimezoneValidation.parse(options.timezone) })
    .where(
      and(
        eq(churchTable.id, options.churchId),
        eq(churchTable.organizationId, options.organizationId),
      ),
    );
}

/**
 * Lists explicit church memberships for the organization’s user directory.
 * @param options - Directory scope.
 * @param options.db - Database connection.
 * @param options.organizationId - Organization whose churches to include.
 * @param options.churchIds - Churches visible to the viewer.
 * @returns Church names and identifiers for each member, sorted by church name.
 */
export async function listChurchMemberships(options: {
  db: Database;
  organizationId: string;
  churchIds: string[];
}) {
  return await options.db
    .select({ userId: churchMemberTable.userId, id: churchTable.id, name: churchTable.name })
    .from(churchMemberTable)
    .innerJoin(churchTable, eq(churchMemberTable.churchId, churchTable.id))
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.organizationId, churchTable.organizationId),
        eq(organizationMemberTable.userId, churchMemberTable.userId),
      ),
    )
    .where(
      and(
        eq(churchTable.organizationId, options.organizationId),
        inArray(churchTable.id, options.churchIds),
      ),
    )
    .orderBy(churchTable.name);
}

/**
 * Returns at most four portraits per church and the full count of current members.
 * @param options - Directory scope.
 * @param options.db - Database connection.
 * @param options.organizationId - Organization to list.
 * @returns Member previews grouped by church identifier.
 */
export async function churchMemberPreviews(options: { db: Database; organizationId: string }) {
  const members = options.db
    .select({
      churchId: churchMemberTable.churchId,
      name: userTable.name,
      image: userTable.image,
      count: sql<number>`count(*) over (partition by ${churchMemberTable.churchId})`
        .mapWith(Number)
        .as('member_count'),
      position:
        sql<number>`row_number() over (partition by ${churchMemberTable.churchId} order by ${userTable.name}, ${userTable.id})`.as(
          'position',
        ),
    })
    .from(churchMemberTable)
    .innerJoin(churchTable, eq(churchTable.id, churchMemberTable.churchId))
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.organizationId, churchTable.organizationId),
        eq(organizationMemberTable.userId, churchMemberTable.userId),
      ),
    )
    .innerJoin(userTable, eq(userTable.id, churchMemberTable.userId))
    .where(eq(churchTable.organizationId, options.organizationId))
    .as('members');
  const rows = await options.db
    .select()
    .from(members)
    .where(lte(members.position, 4))
    .orderBy(members.position);
  return Object.groupBy(rows, (row) => row.churchId);
}

/**
 * Lists a church's own membership, each with the organization membership that
 * grants its actions take effect on.
 * @param options - Lookup settings.
 * @param options.db - Database connection.
 * @param options.churchId - Church to list.
 * @returns Members with their church role, sorted by name.
 */
export async function listChurchMembers(options: { db: Database; churchId: string }) {
  return await options.db
    .select({
      id: organizationMemberTable.id,
      userId: churchMemberTable.userId,
      role: churchMemberTable.role,
      createdAt: churchMemberTable.createdAt,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
    })
    .from(churchMemberTable)
    .innerJoin(churchTable, eq(churchTable.id, churchMemberTable.churchId))
    .innerJoin(userTable, eq(userTable.id, churchMemberTable.userId))
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.organizationId, churchTable.organizationId),
        eq(organizationMemberTable.userId, churchMemberTable.userId),
      ),
    )
    .where(eq(churchMemberTable.churchId, options.churchId))
    .orderBy(userTable.name);
}

/**
 * Lists organization members a church may still add.
 *
 * Owners and admins already administer every church their organization runs,
 * so they are left off: an explicit membership would grant them nothing new.
 * @param options - Lookup settings.
 * @param options.db - Database connection.
 * @param options.organizationId - Organization the church belongs to.
 * @param options.churchId - Church to list candidates for.
 * @returns Organization members not yet in the church, sorted by name.
 */
export async function listAssignableChurchMembers(options: {
  db: Database;
  organizationId: string;
  churchId: string;
}) {
  const existing = await options.db
    .select({ userId: churchMemberTable.userId })
    .from(churchMemberTable)
    .where(eq(churchMemberTable.churchId, options.churchId));
  const assigned = new Set(existing.map((row) => row.userId));

  const members = await options.db
    .select({
      id: organizationMemberTable.id,
      userId: organizationMemberTable.userId,
      role: organizationMemberTable.role,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
    })
    .from(organizationMemberTable)
    .innerJoin(userTable, eq(userTable.id, organizationMemberTable.userId))
    .where(eq(organizationMemberTable.organizationId, options.organizationId))
    .orderBy(userTable.name);

  return members.filter(
    (member) => !assigned.has(member.userId) && !administersOrganization(member.role),
  );
}

/**
 * Reads a church's own name and logo for its Preferences tab.
 * @param options - Lookup settings.
 * @param options.db - Database connection.
 * @param options.churchId - Church to read.
 * @returns The church's name and logo, or `null` when it no longer exists.
 */
export async function getChurchPreferences(options: { db: Database; churchId: string }) {
  const [church] = await options.db
    .select({ id: churchTable.id, name: churchTable.name, logo: churchTable.logo })
    .from(churchTable)
    .where(eq(churchTable.id, options.churchId))
    .limit(1);
  return church ?? null;
}

/**
 * Renames a church and sets its logo.
 * @param options - Update settings.
 * @param options.db - Database connection.
 * @param options.churchId - Church to update.
 * @param options.name - New name.
 * @param options.logo - New logo, or `null` to remove it.
 */
export async function updateChurch(options: {
  db: Database;
  churchId: string;
  name: string;
  logo: string | null;
}) {
  const { db, churchId, name, logo } = options;
  await db.update(churchTable).set({ name, logo }).where(eq(churchTable.id, churchId));
}

/**
 * Changes one direct membership after matching the church and member to the same organization.
 * @param options - Membership change.
 * @param options.db - Database connection.
 * @param options.organizationId - Active organization.
 * @param options.memberId - Organization membership identifier.
 * @param options.churchId - Church receiving the change.
 * @param options.assigned - Whether to add or remove the membership.
 * @throws {Error} When the member or church is unavailable or access is inherited.
 */
export async function setChurchMembership(options: {
  db: Database;
  organizationId: string;
  memberId: string;
  churchId: string;
  assigned: boolean;
}) {
  const { db, memberId, organizationId, churchId, assigned } = options;
  await db.transaction(async (tx) => {
    const [member] = await tx
      .select({ userId: organizationMemberTable.userId, role: organizationMemberTable.role })
      .from(organizationMemberTable)
      .innerJoin(
        churchTable,
        eq(churchTable.organizationId, organizationMemberTable.organizationId),
      )
      .where(
        and(
          eq(organizationMemberTable.id, memberId),
          eq(organizationMemberTable.organizationId, organizationId),
          eq(churchTable.id, churchId),
        ),
      )
      .for('update');
    if (!member || administersOrganization(member.role)) {
      throw new Error('Membership cannot be changed');
    }
    if (assigned) {
      await tx
        .insert(churchMemberTable)
        .values({ id: crypto.randomUUID(), churchId, userId: member.userId, role: 'member' })
        .onConflictDoNothing({ target: [churchMemberTable.churchId, churchMemberTable.userId] });
      return;
    }
    await tx
      .delete(churchMemberTable)
      .where(
        and(eq(churchMemberTable.churchId, churchId), eq(churchMemberTable.userId, member.userId)),
      );
  });
}

/**
 * Changes the role a direct membership holds in its church.
 * @param options - Role change.
 * @param options.db - Database connection.
 * @param options.organizationId - Active organization.
 * @param options.memberId - Organization membership identifier.
 * @param options.churchId - Church the role applies in.
 * @param options.role - Built-in or custom church role to grant.
 * @throws {Error} When the member or church is unavailable or access is inherited.
 */
export async function setChurchMemberRole(options: {
  db: Database;
  organizationId: string;
  memberId: string;
  churchId: string;
  role: string;
}) {
  const { db, memberId, organizationId, churchId, role } = options;
  await db.transaction(async (tx) => {
    const [member] = await tx
      .select({ userId: organizationMemberTable.userId, role: organizationMemberTable.role })
      .from(organizationMemberTable)
      .innerJoin(
        churchTable,
        eq(churchTable.organizationId, organizationMemberTable.organizationId),
      )
      .where(
        and(
          eq(organizationMemberTable.id, memberId),
          eq(organizationMemberTable.organizationId, organizationId),
          eq(churchTable.id, churchId),
        ),
      )
      .for('update');
    if (!member || administersOrganization(member.role)) {
      throw new Error('Membership cannot be changed');
    }
    await tx
      .update(churchMemberTable)
      .set({ role })
      .where(
        and(eq(churchMemberTable.churchId, churchId), eq(churchMemberTable.userId, member.userId)),
      );
  });
}
