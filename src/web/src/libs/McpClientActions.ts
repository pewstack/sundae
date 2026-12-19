'use server';

import type { ConnectedClient } from '@sundae/app-mcp/contracts';
import { mcpApp } from '@sundae/app-mcp/definition';
import { listConnectedClients, revokeConnectedClient } from '@sundae/app-mcp/queries';
import type { PermissionAction } from '@sundae/libs/registry';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

const CONNECTOR = `${mcpApp.id}.connector`;

/**
 * Requires the connector permission in the active organization.
 *
 * Checked in the action rather than only on the page: a server action is an
 * endpoint of its own, and the page it was rendered from decides nothing
 * about who posts to it.
 * @param action Action the caller needs on the connector resource.
 * @returns The organization the caller acts on.
 * @throws {Error} When the deployment does not offer the app, no organization is active, or the role lacks the grant.
 */
const requireConnectorPermission = async (action: PermissionAction) => {
  if (!appCatalog.offers(mcpApp.id)) {
    throw new Error('This deployment does not offer the AI connector');
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  const organizationId = session?.session.activeOrganizationId;

  if (!organizationId) {
    throw new Error('No active organization');
  }

  const { success } = await auth.api.hasPermission({
    headers: requestHeaders,
    body: { permissions: { [CONNECTOR]: [action] } },
  });

  if (!success) {
    throw new Error('Not allowed to manage connected AI tools');
  }

  return organizationId;
};

/**
 * Lists the AI tools members of the active organization have connected.
 * @returns One entry per member and client, empty without the permission.
 */
export const listConnectedClientsAction = async (): Promise<ConnectedClient[]> => {
  const organizationId = await requireConnectorPermission('read').catch(() => null);

  if (organizationId === null) {
    return [];
  }

  const clients = await listConnectedClients({ db, organizationId });

  return clients.map((client) => ({
    clientId: client.clientId,
    name: client.clientName,
    uri: client.clientUri,
    userId: client.userId,
    userName: client.userName,
    userEmail: client.userEmail,
    scopes: client.scopes,
    connectedAt: client.connectedAt?.toISOString() ?? null,
    lastUsedAt: client.lastUsedAt === null ? null : new Date(client.lastUsedAt).toISOString(),
  }));
};

/**
 * Cuts one connected AI tool off from one member's data.
 * @param input Client and member whose connection to end.
 * @throws {Error} When the caller may not manage connected tools.
 */
export const revokeConnectedClientAction = async (input: { clientId: string; userId: string }) => {
  const organizationId = await requireConnectorPermission('write');

  await revokeConnectedClient({
    db,
    organizationId,
    clientId: input.clientId,
    userId: input.userId,
  });

  revalidatePath('/dashboard', 'layout');
};

/**
 * Reports whether the caller may cut a connected AI tool off.
 * @returns Whether the active role holds write on the connector resource.
 */
export const canRevokeConnectedClientsAction = async () =>
  (await requireConnectorPermission('write').catch(() => null)) !== null;
