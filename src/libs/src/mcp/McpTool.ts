import type * as z from 'zod';
import type { PermissionAction } from '../registry/AppDefinition';
import type { AppRuntime } from '../registry/AppRuntime';

/**
 * What a tool acts on, named the way a permission is. The host checks it with
 * the same `allows` rule the UI uses, so a tool can never reach further than
 * the page a member would have opened.
 */
export type McpToolRequirement = {
  /** Resource key the owning app declared, such as `counter.value`. */
  resource: string;
  action: PermissionAction;
};

/** The request a tool runs inside: who is asking, and on behalf of which church. */
export type McpToolContext = {
  runtime: AppRuntime;
  userId: string;
  churchId: string;
};

/**
 * One capability an app offers a connected LLM tool, with its input type
 * erased so a host can hold tools from several apps in one list. Build these
 * with `defineMcpTool` rather than writing the shape by hand.
 */
export type McpTool = {
  /** Namespaced to the owning app, like a permission key: `counter.read_value`. */
  name: string;
  descrTransKey: string;
  /** Schema the host advertises to the client and the tool validates against. */
  input: z.ZodType;
  requires: McpToolRequirement;
  run: (input: unknown, context: McpToolContext) => Promise<unknown>;
};

/** Tools each app offers, keyed by app ID. */
export type McpToolRegistry = Readonly<Record<string, readonly McpTool[]>>;

/**
 * Declares a tool from a schema and a typed handler.
 *
 * The handler receives parsed input, so an app validates once by declaring a
 * schema rather than by parsing in every tool. The result is a plain value:
 * an app never learns that MCP exists, and the host decides how to render it.
 * @param tool - Tool to declare.
 * @returns The tool with its input type erased, ready for a registry.
 */
export const defineMcpTool = <Input extends z.ZodType>(tool: {
  name: string;
  descrTransKey: string;
  input: Input;
  requires: McpToolRequirement;
  run: (input: z.output<Input>, context: McpToolContext) => Promise<unknown>;
}): McpTool => ({
  name: tool.name,
  descrTransKey: tool.descrTransKey,
  input: tool.input,
  requires: tool.requires,
  // Awaited, so invalid input rejects rather than throwing at the call site
  // and a host has one failure mode to turn into a tool error
  run: async (input, context) => await tool.run(tool.input.parse(input), context),
});
