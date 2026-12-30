import { organizationMemberTable } from '@sundae/app-organizations/db';
import {
  oauthAccessTokenTable,
  oauthClientTable,
  oauthConsentTable,
  oauthRefreshTokenTable,
  userTable,
} from '@sundae/app-users/db';
import type { Database } from '@sundae/libs/db';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';

/**
 * Reads one registered client, as the consent screen names it.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.clientId - Client asking for consent.
 * @returns What the client calls itself, or `null` when none is registered.
 */
export const findOAuthClient = async (options: { db: Database; clientId: string }) => {
  const [client] = await options.db
    .select({
      clientId: oauthClientTable.clientId,
      name: oauthClientTable.name,
      uri: oauthClientTable.uri,
      icon: oauthClientTable.icon,
    })
    .from(oauthClientTable)
    .where(eq(oauthClientTable.clientId, options.clientId))
    .limit(1);

  return client ?? null;
};

/**
 * Lists the external clients members of one organization have connected.
 *
 * A consent row is the connection: the client holds nothing once it is gone.
 * Recent activity is read from the newest access token rather than a column
 * of this deployment's own, since Better Auth owns every column on its tables.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization whose members to report on.
 * @returns One entry per member and client, most recently connected first.
 */
export const listConnectedClients = async (options: { db: Database; organizationId: string }) =>
  await options.db
    .select({
      clientId: oauthConsentTable.clientId,
      clientName: oauthClientTable.name,
      clientUri: oauthClientTable.uri,
      userId: userTable.id,
      userName: userTable.name,
      userEmail: userTable.email,
      scopes: oauthConsentTable.scopes,
      connectedAt: oauthConsentTable.createdAt,
      lastUsedAt: sql<Date | null>`max(${oauthAccessTokenTable.createdAt})`.as('last_used_at'),
    })
    .from(oauthConsentTable)
    .innerJoin(oauthClientTable, eq(oauthClientTable.clientId, oauthConsentTable.clientId))
    .innerJoin(userTable, eq(userTable.id, oauthConsentTable.userId))
    .innerJoin(
      organizationMemberTable,
      and(
        eq(organizationMemberTable.userId, oauthConsentTable.userId),
        eq(organizationMemberTable.organizationId, options.organizationId),
      ),
    )
    .leftJoin(
      oauthAccessTokenTable,
      and(
        eq(oauthAccessTokenTable.clientId, oauthConsentTable.clientId),
        eq(oauthAccessTokenTable.userId, oauthConsentTable.userId),
        isNull(oauthAccessTokenTable.revoked),
      ),
    )
    // Grouping by each primary key lets Postgres carry the rest of those rows
    .groupBy(oauthConsentTable.id, oauthClientTable.id, userTable.id)
    .orderBy(desc(oauthConsentTable.createdAt));

/**
 * Cuts one connected client off from one member's data.
 *
 * The consent and both token families go together, so the client cannot keep
 * calling with a token it already holds or mint a new one. Membership is
 * checked first, so an organization can only revoke its own members' clients.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.organizationId - Organization the caller acts for.
 * @param options.clientId - Client to cut off.
 * @param options.userId - Member whose connection to end.
 * @returns Whether a connection was revoked.
 */
export const revokeConnectedClient = async (options: {
  db: Database;
  organizationId: string;
  clientId: string;
  userId: string;
}) => {
  const [member] = await options.db
    .select({ userId: organizationMemberTable.userId })
    .from(organizationMemberTable)
    .where(
      and(
        eq(organizationMemberTable.organizationId, options.organizationId),
        eq(organizationMemberTable.userId, options.userId),
      ),
    )
    .limit(1);

  if (!member) {
    return false;
  }

  const belongsToConnection = (
    table: typeof oauthAccessTokenTable | typeof oauthRefreshTokenTable | typeof oauthConsentTable,
  ) => and(eq(table.clientId, options.clientId), eq(table.userId, options.userId));

  await options.db.transaction(async (tx) => {
    await tx.delete(oauthAccessTokenTable).where(belongsToConnection(oauthAccessTokenTable));
    await tx.delete(oauthRefreshTokenTable).where(belongsToConnection(oauthRefreshTokenTable));
    await tx.delete(oauthConsentTable).where(belongsToConnection(oauthConsentTable));
  });

  return true;
};
