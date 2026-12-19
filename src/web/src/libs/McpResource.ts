import { getBaseUrl } from '@/utils/Helpers';

/**
 * Scopes a connected client can hold. Reading church data and cutting a
 * connection off are separate, so a tool that only reports cannot revoke.
 */
export const MCP_SCOPES = ['openid', 'profile', 'offline_access', 'mcp:read'] as const;

/**
 * The protected resource identifier MCP clients request and access tokens
 * carry as `aud`.
 *
 * Kept apart from `Auth.ts` so the route can name the same value without
 * pulling the auth instance into a module that only needs the string, and so
 * the two can never drift: a mismatch makes every token fail as `invalid_token`.
 * @returns The absolute URL of the MCP endpoint.
 */
export const mcpResource = () => `${getBaseUrl()}/api/mcp`;
