import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/DbConnection';
import { churchAppSchema, churchMemberSchema, churchSchema } from '../db/Schema';
import type { AppDefinition } from '../registry/AppDefinition';

/**
 * Creates a church and the membership and apps it starts with.
 *
 * The church, its first member and its seeded apps are written together, so a
 * church never exists without an owner who can manage it.
 * @param options Creation settings.
 * @param options.db Connection to the platform schema.
 * @param options.organizationId Organization the church belongs to.
 * @param options.name Church name.
 * @param options.slug Church slug, unique within the organization.
 * @param options.ownerId User who owns the new church.
 * @param options.apps Apps to switch on, usually every app the deployment offers. Required apps always run, so they are not recorded.
 * @returns The church that was created.
 */
export const createChurch = async (options: {
  db: Database;
  organizationId: string;
  name: string;
  slug: string;
  ownerId: string;
  apps?: readonly AppDefinition[];
}) => {
  const { db, organizationId, name, slug, ownerId } = options;
  const id = crypto.randomUUID();
  const appIds = [
    ...new Set((options.apps ?? []).filter((app) => app.required !== true).map((app) => app.id)),
  ];

  await db.transaction(async (tx) => {
    await tx.insert(churchSchema).values({ id, organizationId, name, slug });
    await tx.insert(churchMemberSchema).values({
      id: crypto.randomUUID(),
      churchId: id,
      userId: ownerId,
      role: 'owner',
    });

    if (appIds.length > 0) {
      await tx.insert(churchAppSchema).values(
        appIds.map((appId) => ({
          id: crypto.randomUUID(),
          churchId: id,
          appId,
          enabled: true,
          enabledAt: new Date(),
          enabledBy: ownerId,
        })),
      );
    }
  });

  return { id, organizationId, name, slug };
};

/**
 * Lists the churches of an organization a user belongs to.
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
}) =>
  await options.db
    .select({
      id: churchSchema.id,
      name: churchSchema.name,
      slug: churchSchema.slug,
      role: churchMemberSchema.role,
    })
    .from(churchSchema)
    .innerJoin(churchMemberSchema, eq(churchMemberSchema.churchId, churchSchema.id))
    .where(
      and(
        eq(churchSchema.organizationId, options.organizationId),
        eq(churchMemberSchema.userId, options.userId),
      ),
    )
    .orderBy(churchSchema.createdAt);

/**
 * Reads a user's access to one church.
 *
 * Membership is per church, so belonging to the organization above it grants
 * nothing on its own.
 * @param options Lookup settings.
 * @param options.db Connection to the platform schema.
 * @param options.churchId Church to open.
 * @param options.userId User asking for it.
 * @returns The church and the user's role in it, or `null` without membership.
 */
export const findChurchAccess = async (options: {
  db: Database;
  churchId: string;
  userId: string;
}) => {
  const [access] = await options.db
    .select({
      id: churchSchema.id,
      organizationId: churchSchema.organizationId,
      name: churchSchema.name,
      slug: churchSchema.slug,
      role: churchMemberSchema.role,
    })
    .from(churchSchema)
    .innerJoin(churchMemberSchema, eq(churchMemberSchema.churchId, churchSchema.id))
    .where(
      and(eq(churchSchema.id, options.churchId), eq(churchMemberSchema.userId, options.userId)),
    )
    .limit(1);

  return access ?? null;
};
