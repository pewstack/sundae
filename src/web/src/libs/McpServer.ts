import { McpServer } from '@modelcontextprotocol/server';
import { resolveChurchAccess } from '@sundae/app-churches/access';
import { listAllChurchesForUser } from '@sundae/app-churches/queries';
import { mcpApp } from '@sundae/app-mcp/definition';
import { sundaeConfig } from '@sundae/config';
import type { McpRefusal, McpTool } from '@sundae/libs/mcp';
import { authorizeMcpTool, resolveMcpTools } from '@sundae/libs/mcp';
import { allows } from '@sundae/libs/registry';
import * as z from 'zod';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { db } from '@/libs/DB';
import { loadAllMessages } from '@/libs/I18n';
import { logger } from '@/libs/Logger';
import { mcpToolRegistry } from '@/libs/McpTools';

/** Reaching church data from a connected tool at all, whatever it touches. */
const CONNECTOR_RESOURCE = `${mcpApp.id}.connector`;
const CONNECTOR_READ = { [CONNECTOR_RESOURCE]: ['read'] } as const;

const churchScoped = z.object({ churchId: z.string() });

// Says which of the three gates refused, so a model can tell "ask an admin to
// switch the app on" from "ask for a wider role" instead of retrying blindly
const refusalMessage = (refusal: McpRefusal, tool: McpTool, appId: string) => {
  switch (refusal) {
    case 'connector': {
      return 'This account may not reach that church from a connected tool.';
    }
    case 'app': {
      return `That church does not run the ${appId} app.`;
    }
    case 'permission': {
      return `This account may not ${tool.requires.action} ${tool.requires.resource} in that church.`;
    }
    default: {
      return 'This account may not make that call.';
    }
  }
};

const asToolError = (message: string) => ({
  isError: true,
  content: [{ type: 'text' as const, text: message }],
});

const asToolResult = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value) }],
});

// `resolveMcpTools` has already checked that every name is namespaced to the
// app that declared it, so the prefix is the owning app
const appIdOf = (tool: McpTool) => tool.name.slice(0, tool.name.indexOf('.'));

/**
 * Builds the MCP server one request is served by.
 *
 * Every tool is advertised that any app this deployment offers declares, and
 * every call is decided against the church it names: the church has to run
 * the tool's app, the member has to hold the connector permission there, and
 * the tool's own resource has to be granted. Nothing is trusted between
 * calls, so losing access takes effect on the next one.
 * @param options Connection settings.
 * @param options.userId Subject of the verified access token.
 * @returns A server holding this user's tools.
 */
export const createSundaeMcpServer = async (options: { userId: string }) => {
  const { userId } = options;
  const messages = await loadAllMessages(sundaeConfig.i18n.defaultLocale);

  // A tool description is a plain lookup rather than a translation call: the
  // key arrives as a string from an app declaration, which carries no
  // namespace a typed translator could follow back to a catalogue
  const describe = (key: string) => {
    let node: unknown = messages;

    for (const part of key.split('.')) {
      node = typeof node === 'object' && node !== null ? Reflect.get(node, part) : undefined;
    }

    return typeof node === 'string' ? node : undefined;
  };

  const server = new McpServer({ name: sundaeConfig.name, version: '1.0.0' });

  server.registerTool(
    'mcp.list_churches',
    {
      description:
        'List the churches this account may read, with the ID every other tool needs. Start here.',
      inputSchema: z.object({}),
    },
    async () => {
      const churches = await listAllChurchesForUser({ db, userId });
      const decided = await Promise.all(
        churches.map(async (church) => {
          const access = await resolveChurchAccess({
            db,
            catalog: appCatalog,
            churchId: church.id,
            userId,
          });

          return access && allows(access.permissions, CONNECTOR_READ)
            ? [{ id: church.id, name: church.name, role: church.role }]
            : [];
        }),
      );
      const reachable = decided.flat();

      logger.info('MCP listed {count} churches for {userId}', {
        count: reachable.length,
        userId,
      });

      return asToolResult(reachable);
    },
  );

  for (const tool of resolveMcpTools({ apps: appCatalog.apps, registry: mcpToolRegistry })) {
    const appId = appIdOf(tool);

    server.registerTool(
      tool.name,
      { description: describe(tool.descrTransKey) ?? tool.name, inputSchema: tool.input },
      async (input: unknown) => {
        const scope = churchScoped.safeParse(input);

        if (!scope.success) {
          return asToolError('This tool needs a churchId. Call mcp.list_churches first.');
        }

        const access = await resolveChurchAccess({
          db,
          catalog: appCatalog,
          churchId: scope.data.churchId,
          userId,
        });

        // A refusal here is not something re-consenting could fix, so it stays
        // an ordinary tool error rather than a scope challenge
        if (!access) {
          return asToolError('This account may not open that church.');
        }

        const refusal = authorizeMcpTool({
          tool,
          appId,
          permissions: access.permissions,
          enabledApps: access.apps,
          connectorResource: CONNECTOR_RESOURCE,
        });

        if (refusal !== null) {
          return asToolError(refusalMessage(refusal, tool, appId));
        }

        logger.info('MCP tool {tool} called by {userId} for church {churchId}', {
          tool: tool.name,
          userId,
          churchId: scope.data.churchId,
        });

        return asToolResult(
          await tool.run(input, { runtime: appRuntime, userId, churchId: scope.data.churchId }),
        );
      },
    );
  }

  return server;
};
