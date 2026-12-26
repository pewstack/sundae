import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { request } from 'node:http';
import { finished } from 'node:stream/promises';
import { expect, test } from '@playwright/test';
import { sundaeConfig } from '@sundae/config';
import { plannerActionBytes } from '@/libs/ActionBody';

const mebibyte = 1024 * 1024;

async function postChunked(options: { url: URL; headers: Record<string, string>; body: Buffer }) {
  const headers: Record<string, string> = { ...options.headers, 'transfer-encoding': 'chunked' };
  delete headers['content-length'];
  const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
  const post = request(options.url, { method: 'POST', headers }, resolve);
  post.on('error', reject);
  post.end(options.body);
  const response = await promise;
  await finished(response.resume());
  return response.statusCode;
}

test.describe('Chunked Server Actions', () => {
  for (const { path, bytes } of [
    { path: '/acme/north/planner', bytes: plannerActionBytes + 1 },
    { path: '/acme/north/planner', bytes: plannerActionBytes + 2 * mebibyte },
    { path: '/acme/north/planner/overview', bytes: mebibyte + 1 },
  ]) {
    test(`rejects ${bytes} bytes on ${path} before dispatch`, async ({ baseURL }) => {
      const status = await postChunked({
        url: new URL(path, baseURL),
        headers: { 'next-action': 'action', cookie: 'better-auth.session_token=session' },
        body: Buffer.alloc(bytes),
      });
      expect(status).toBe(413);
    });
  }

  test('delivers the same valid action with and without a declared length', async ({ page }) => {
    test.skip(!sundaeConfig.settings.apps.includes('counter'), 'Requires the public counter');
    await page.setExtraHTTPHeaders({ 'x-e2e-random-id': String(randomInt(1, 2_000_000_000)) });
    await page.goto('/counter');
    const count = page.getByText('Count:');
    await expect(count).toHaveText('Count: 0');
    const pending = page.waitForRequest((req) => Boolean(req.headers()['next-action']));
    await page.getByLabel('Increment by').fill('2');
    await page.getByRole('button', { name: 'Increment' }).click();
    const action = await pending;
    await expect(count).toHaveText('Count: 2');

    const body = action.postDataBuffer();
    assert.ok(body);
    const status = await postChunked({
      url: new URL(action.url()),
      headers: action.headers(),
      body,
    });
    expect(status).toBe(200);
    await page.reload();
    await expect(count).toHaveText('Count: 4');
  });
});
