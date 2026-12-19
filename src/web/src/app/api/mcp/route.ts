import { requireMcpAuth } from '@better-auth/mcp';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { mcpApp } from '@sundae/app-mcp/definition';
import { NextResponse } from 'next/server';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { logger } from '@/libs/Logger';
import { mcpResource } from '@/libs/McpResource';
import { createSundaeMcpServer } from '@/libs/McpServer';

// A fresh server per request, so nothing is held between calls and the
// endpoint needs no session store
const handler = createMcpHandler(
  async (context) => await createSundaeMcpServer({ userId: String(context.authInfo?.extra?.sub) }),
  {
    // Accept only the MCP 2026-07-28 protocol
    legacy: 'reject',
    onerror: (error) => {
      logger.error(`MCP handler failed: ${error.message}`);
    },
  },
);

const protectedHandler = requireMcpAuth(
  auth,
  async (request, claims) => {
    const authInfo: AuthInfo = {
      token: request.headers.get('authorization')?.split(' ')[1] ?? '',
      clientId: typeof claims.azp === 'string' ? claims.azp : '',
      scopes: typeof claims.scope === 'string' ? claims.scope.split(' ') : [],
      expiresAt: claims.exp,
      extra: { sub: claims.sub },
    };

    return await handler.fetch(request, { authInfo });
  },
  { resource: mcpResource(), requiredScopes: ['mcp:read'] },
);

// Only `POST` is exported, so the framework answers `GET` and `DELETE` — the
// 2025 session operations — with 405 on its own.
export const POST = async (request: Request) => {
  if (!appCatalog.offers(mcpApp.id)) {
    return new NextResponse(null, { status: 404 });
  }

  return await protectedHandler(request);
};
