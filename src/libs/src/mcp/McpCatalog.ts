import type { AppDefinition } from '../registry/AppDefinition';
import type { McpTool, McpToolRegistry } from './McpTool';

/**
 * Collects the tools the given apps offer.
 *
 * Pass the apps that actually run, so switching an app off for a church also
 * takes its tools off the connected client's list rather than leaving them to
 * fail on a permission check.
 * @param options - Resolution inputs.
 * @param options.apps - Apps whose tools to collect, in the order to offer them.
 * @param options.registry - Tools each app offers, keyed by app ID.
 * @returns The tools those apps offer, in app order.
 * @throws {Error} When a tool is misnamed, declared twice or asks for a resource its app never declared.
 */
export const resolveMcpTools = <TransKey extends string>(options: {
  apps: readonly AppDefinition<TransKey>[];
  registry: McpToolRegistry;
}) => {
  const tools: McpTool[] = [];
  const names = new Set<string>();

  for (const app of options.apps) {
    const declared = new Set((app.permissions ?? []).map((permission) => permission.key));

    for (const tool of options.registry[app.id] ?? []) {
      if (!tool.name.startsWith(`${app.id}.`)) {
        throw new Error(`MCP tool in "${app.id}" must be namespaced to it: ${tool.name}`);
      }

      if (names.has(tool.name)) {
        throw new Error(`Duplicate MCP tool in "${app.id}": ${tool.name}`);
      }

      if (!declared.has(tool.requires.resource)) {
        throw new Error(
          `MCP tool "${tool.name}" requires a resource "${app.id}" never declared: ${tool.requires.resource}`,
        );
      }

      names.add(tool.name);
      tools.push(tool);
    }
  }

  return tools;
};
