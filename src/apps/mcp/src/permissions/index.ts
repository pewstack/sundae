import type { AppPermission } from '@sundae/libs/registry';

/**
 * What this app lets a role do. Reading is permission to reach church data
 * from a connected LLM tool at all; writing is permission to cut one off.
 * Every tool checks this alongside the resource it touches, so wiring an
 * external model to a church is a grant of its own rather than a side effect
 * of holding some other permission.
 */
export const mcpPermissions = [
  {
    key: 'mcp.connector',
    actions: ['read', 'write'],
    titleTransKey: 'Mcp.permissions.connector',
    descrTransKey: 'Mcp.permissions.connector_description',
  },
] as const satisfies readonly AppPermission<string>[];
