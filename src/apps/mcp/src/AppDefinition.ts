import type { AppDefinition } from '@sundae/libs/registry';
import { mcpPermissions } from './permissions';

/**
 * Declares the MCP connector as a standalone app. It owns the permission to
 * reach church data from an external LLM tool and the setting that lists what
 * is connected; the tools themselves belong to the apps that own the data.
 */
export const mcpApp = {
  id: 'mcp',
  nameTransKey: 'Mcp.name',
  descriptionTransKey: 'Mcp.description',
  appearance: { icon: 'plug', accent: 'violet' },
  permissions: mcpPermissions,
  enabledByDefault: false,
} as const satisfies AppDefinition;
