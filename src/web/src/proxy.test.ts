import type { OrderItem, PlannerChange } from '@sundae/app-planner/contracts';
import { sundaeConfig } from '@sundae/config';
import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../next.config';
import { plannerActionBytes } from './libs/ActionBody';
import proxy from './proxy';

vi.mock(import('@sundae/config'), () => ({
  sundaeConfig: {
    name: 'Sundae',
    i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
    settings: { allowSignup: true, apps: [] },
  },
}));
vi.mock(import('next-intl/middleware'), () => ({ default: () => () => NextResponse.next() }));

const mebibyte = 1024 * 1024;

function orderItem(): OrderItem {
  // JSON escapes control characters. Links permit three-byte UTF-8 characters.
  const text = '\u0001'.repeat(2000);
  const link = 'https://example.org/'.padEnd(2048, '雪');
  return {
    id: crypto.randomUUID(),
    kind: 'song',
    section: 'during',
    title: text.slice(0, 300),
    key: 'G♯m',
    revisionId: crypto.randomUUID(),
    memberId: text.slice(0, 255),
    sequence: Array.from({ length: 64 }, () => Number.MAX_SAFE_INTEGER),
    recording: link,
    resource: link,
    transition: text.slice(0, 500),
    leader: text.slice(0, 160),
    duration: 59_999,
    cue: text.slice(0, 500),
    notes: text,
    music: text,
    technical: text,
    serviceIds: Array.from({ length: 48 }, () => crypto.randomUUID()),
  };
}

async function post(path: string, bytes: number) {
  return await proxy(
    new NextRequest(`https://example.org${path}`, {
      method: 'POST',
      headers: {
        'content-length': String(bytes),
        'next-action': 'action',
        cookie: 'better-auth.session_token=session',
      },
    }),
  );
}

describe('Server Action body limits', () => {
  beforeEach(() => {
    sundaeConfig.settings.apps = ['planner'];
  });

  it('keeps the default limit on the editor path in a Songs-only deployment', async () => {
    sundaeConfig.settings.apps = ['songs'];
    const response = await post('/acme/north/planner', mebibyte + 1);

    expect(response.status).toBe(413);
  });

  it('allows the declared size of a full Planner order in the proxy and Next config', async () => {
    const change: PlannerChange = {
      type: 'order',
      id: crypto.randomUUID(),
      version: 1,
      order: { targetMinutes: 1440, items: Array.from({ length: 200 }, orderItem) },
    };
    const bytes = Buffer.byteLength(JSON.stringify([change]));

    expect(bytes).toBeGreaterThan(10 * mebibyte);
    expect(config.experimental?.proxyClientMaxBodySize).toBeGreaterThan(plannerActionBytes);
    expect(config.experimental?.serverActions?.bodySizeLimit).toBe(plannerActionBytes);

    const response = await post('/fr/acme/north/planner?plan=1', bytes);

    expect(response.status).toBe(200);
  });

  it('rejects excess bytes and keeps the default limit outside the plan editor', async () => {
    const allowed = await post('/acme/north/planner', plannerActionBytes);
    const excess = await post('/acme/north/planner', plannerActionBytes + 1);
    const other = await post('/acme/north/planner/overview', mebibyte + 1);

    expect(allowed.status).toBe(200);
    expect(excess.status).toBe(413);
    expect(other.status).toBe(413);
  });

  it('counts bytes when the client omits the content length', async () => {
    const response = await proxy(
      new NextRequest('https://example.org/sign-in', {
        method: 'POST',
        body: '雪'.repeat(mebibyte / 2),
      }),
    );

    expect(response.status).toBe(413);
  });

  it.each([
    { extra: 0, status: 200 },
    { extra: 1, status: 413 },
  ])('returns $status for a streamed order with $extra excess bytes', async ({ extra, status }) => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(plannerActionBytes - 1));
        controller.enqueue(new Uint8Array(1 + extra));
        controller.close();
      },
    });
    const request = new NextRequest('https://example.org/acme/north/planner', {
      method: 'POST',
      headers: { 'next-action': 'action', cookie: 'better-auth.session_token=session' },
      body,
      duplex: 'half',
    });

    expect(request.headers.has('content-length')).toBeFalsy();

    const response = await proxy(request);

    expect(response.status).toBe(status);
  });
});
