import { counterMcpTools } from '@sundae/app-counter/mcp';
import type { McpToolRegistry } from '@sundae/libs/mcp';

/**
 * The tools each app offers a connected LLM tool.
 *
 * The shell decides what is reachable over MCP the same way it decides what is
 * reachable over a URL: an app declares its tools, this client mounts them.
 * An app absent here ships no tools, however many it declares.
 */
export const mcpToolRegistry: McpToolRegistry = {
  counter: counterMcpTools,
};
