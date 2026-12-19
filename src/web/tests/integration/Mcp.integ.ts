import { expect, test } from '@playwright/test';

type ResourceMetadata = { resource: string; authorization_servers: string[] };

type ServerMetadata = {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
};

const jsonRpc = (method: string) => ({
  jsonrpc: '2.0',
  id: 1,
  method,
  params: {},
});

test.describe('MCP endpoint', () => {
  test('challenges an unauthenticated call so a client can start authorization', async ({
    page,
  }) => {
    const response = await page.request.post('/api/mcp', { data: jsonRpc('tools/list') });

    expect(response.status()).toBe(401);

    const challenge = response.headers()['www-authenticate'];

    expect(challenge).toContain('Bearer');
    // RFC 9728: the challenge names where the client finds the resource metadata
    expect(challenge).toContain('resource_metadata=');
  });

  test('refuses a token it cannot verify', async ({ page }) => {
    const response = await page.request.post('/api/mcp', {
      data: jsonRpc('tools/list'),
      headers: { authorization: 'Bearer not-a-real-token' },
    });

    expect(response.status()).toBe(401);
  });

  test('answers the 2025 session operations with method not allowed', async ({ page }) => {
    const get = await page.request.get('/api/mcp');
    const remove = await page.request.delete('/api/mcp');

    expect(get.status()).toBe(405);
    expect(remove.status()).toBe(405);
  });

  test('publishes protected resource metadata naming the endpoint', async ({ page }) => {
    const response = await page.request.get('/.well-known/oauth-protected-resource');

    expect(response.status()).toBe(200);

    const metadata: ResourceMetadata = await response.json();

    expect(metadata.resource).toContain('/api/mcp');
    expect(metadata.authorization_servers.length).toBeGreaterThan(0);
  });

  test('publishes authorization server metadata with the endpoints a client needs', async ({
    page,
  }) => {
    const resourceResponse = await page.request.get(
      '/.well-known/oauth-protected-resource/api/mcp',
    );
    const resourceMetadata: ResourceMetadata = await resourceResponse.json();
    const [authorizationServer] = resourceMetadata.authorization_servers;

    expect(authorizationServer).toBeDefined();

    // RFC 8414 inserts the issuer's path, which is how a client follows the
    // `authorization_servers` entry it just read
    const issuerPath = new URL(String(authorizationServer)).pathname;
    const response = await page.request.get(`/.well-known/oauth-authorization-server${issuerPath}`);

    expect(response.status()).toBe(200);

    const metadata: ServerMetadata = await response.json();

    expect(metadata.authorization_endpoint).toContain('/oauth2/authorize');
    expect(metadata.token_endpoint).toContain('/oauth2/token');
    // MCP deprecates dynamic client registration, and nothing here enables it
    expect(metadata.registration_endpoint).toBeUndefined();
  });
});
