'use server';

import type { ConnectedClient } from '@sundae/app-mcp/contracts';
import { mcpApp } from '@sundae/app-mcp/definition';
import { listConnectedClients, revokeConnectedClient } from '@sundae/app-mcp/queries';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

const CONNECTOR = `${mcpApp.id}.connector`;

/**
 * Lists the AI tools members of the requested organization have connected.
 * @param organizationId - Organization shown in the editor.
 * @returns One entry per member and client, empty without the permission.
 */
export const listConnectedClientsAction = async (
  organizationId: string,
): Promise<ConnectedClient[]> => {
  if (!(await organizationPermissions(organizationId).can(CONNECTOR, 'read'))) {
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
 * @param organizationId - Organization shown in the editor.
 * @param input - Client and member whose connection to end.
 * @throws {Error} When the caller may not manage connected tools.
 */
export const revokeConnectedClientAction = async (
  organizationId: string,
  input: { clientId: string; userId: string },
) => {
  if (!(await organizationPermissions(organizationId).can(CONNECTOR, 'write'))) {
    throw new Error('Not allowed to manage connected AI tools');
  }

  await revokeConnectedClient({
    db,
    organizationId,
    clientId: input.clientId,
    userId: input.userId,
  });

  revalidateDashboard();
};

/**
 * Reports whether the caller may cut a connected AI tool off.
 * @param organizationId - Organization shown in the editor.
 * @returns Whether the role holds write on the connector resource.
 */
export const canRevokeConnectedClientsAction = async (organizationId: string) =>
  await organizationPermissions(organizationId).can(CONNECTOR, 'write');
