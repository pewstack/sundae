import type { AppDefinition, PermissionSet } from '../registry/AppDefinition';
import { allows } from '../registry/Permissions';
import type { McpTool } from './McpTool';

/** Why a tool call was refused, or `null` when it may proceed. */
export type McpRefusal = 'connector' | 'app' | 'permission';

/**
 * Decides whether one tool call may proceed in one church.
 *
 * Three things have to hold, and they are checked in the order a caller can
 * act on: the member may reach church data from a connected tool at all, the
 * church runs the app the tool belongs to, and the role grants the resource
 * the tool names. Holding a resource is never enough on its own, so a role
 * that could open a page in the browser is still refused over MCP until the
 * connector itself is granted.
 * @param options - Decision inputs.
 * @param options.tool - Tool being called.
 * @param options.appId - App that owns the tool.
 * @param options.permissions - What the member's role grants in this church.
 * @param options.enabledApps - Apps that run in this church.
 * @param options.connectorResource - Resource key guarding connected tools, such as `mcp.connector`.
 * @returns `null` when the call may proceed, or what refused it.
 */
export const authorizeMcpTool = <TransKey extends string>(options: {
  tool: McpTool;
  appId: string;
  permissions: PermissionSet;
  enabledApps: readonly AppDefinition<TransKey>[];
  connectorResource: string;
}): McpRefusal | null => {
  if (!allows(options.permissions, { [options.connectorResource]: ['read'] })) {
    return 'connector';
  }

  if (!options.enabledApps.some((app) => app.id === options.appId)) {
    return 'app';
  }

  const { resource, action } = options.tool.requires;

  return allows(options.permissions, { [resource]: [action] }) ? null : 'permission';
};
