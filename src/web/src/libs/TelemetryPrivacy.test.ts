import { describe, expect, it } from 'vitest';
import config from '../../next.config';
import { excludePrivateUrls, privateUrlPattern, telemetryPrivacy } from './TelemetryPrivacy';

const marker = 'private-test-token';
const context = { name: 'GET', attributes: {}, inheritOrSampleWith: () => 1 };
const span = {
  trace_id: 'trace',
  span_id: 'span',
  start_timestamp: 1,
  status: 'ok' as const,
  is_segment: false,
  name: 'GET',
  attributes: {},
};

describe('Telemetry privacy', () => {
  it('applies the URL filter to Next.js request logs and keeps action arguments hidden', () => {
    expect(config.logging).toMatchObject({
      incomingRequests: { ignore: [privateUrlPattern] },
      serverFunctions: false,
    });
  });

  it('excludes invitation IDs from links and redirects while keeping ordinary sign-ins', () => {
    for (const url of [
      `/fr/accept-invitation/${marker}`,
      `/sign-up?invitation=${marker}`,
      `/sign-in?next=/&invitation=${marker}`,
    ]) {
      expect(privateUrlPattern.test(url)).toBeTruthy();
      expect(excludePrivateUrls({ url: encodeURIComponent(url) })).toBeNull();
      expect(excludePrivateUrls({ url: encodeURIComponent(encodeURIComponent(url)) })).toBeNull();
    }

    expect(excludePrivateUrls({ query_string: `invitation=${marker}` })).toBeNull();
    expect(privateUrlPattern.test('/sign-in?returnTo=/account')).toBeFalsy();
    expect(privateUrlPattern.test('/api/auth/organization/accept-invitation')).toBeFalsy();
  });

  describe.each([
    '/api/auth/verify-email',
    '/api/planner/calendar.ics',
    '/api/planner/media',
    '/api/storage/org/org-1/church/north_2/planner-media/file',
  ])('%s', (path) => {
    const target = `${path}?token=${marker}`;
    const url = `https://example.org${target}`;

    it('excludes incoming request logs and traces across runtimes', () => {
      expect(privateUrlPattern.test(target)).toBeTruthy();
      expect(privateUrlPattern.test(`/redirect?to=${encodeURIComponent(url)}`)).toBeTruthy();
      expect(privateUrlPattern.test(encodeURIComponent(encodeURIComponent(url)))).toBeTruthy();

      for (const source of [
        { normalizedRequest: { url } },
        { location: new URL(url) },
        { name: `GET ${target}` },
        { attributes: { 'http.target': target } },
        { attributes: { 'url.full': encodeURIComponent(url) } },
      ]) {
        expect(telemetryPrivacy.tracesSampler({ ...context, ...source })).toBe(0);
      }
    });

    it('ignores spans by name and HTTP attributes at creation', () => {
      const { ignoreSpans } = telemetryPrivacy;

      expect(
        ignoreSpans.some((rule) => rule instanceof RegExp && rule.test(`GET ${target}`)),
      ).toBeTruthy();

      for (const key of ['url.path', 'url.full', 'http.url', 'http.target', 'http.route']) {
        expect(
          ignoreSpans.some((rule) => 'attributes' in rule && rule.attributes[key]?.test(url)),
        ).toBeTruthy();
      }
    });

    it('strips late span data including nested attributes, links and separate queries', () => {
      for (const data of [
        { name: `GET ${url}` },
        { attributes: { 'http.target': target } },
        { attributes: { nested: [{ 'http.target': { value: target } }] } },
        { attributes: { 'url.path': path, 'url.query': `token=${marker}` } },
        { links: [{ span_id: 'child', trace_id: 'trace', attributes: { url } }] },
      ]) {
        const result = telemetryPrivacy.beforeSendSpan({ ...span, ...data });

        expect(result.span_id).toBe(span.span_id);
        expect(JSON.stringify(result)).not.toContain(marker);
      }
    });

    it('drops errors, breadcrumbs, replay events and structured logs containing private URLs', () => {
      const breadcrumb = { category: 'navigation', data: { to: url } };
      for (const data of [
        { request: { url: path, query_string: `token=${marker}` } },
        { contexts: { nextjs: { request_path: target } } },
        { exception: { values: [{ value: `Failed GET ${url}` }] } },
        { breadcrumbs: [breadcrumb] },
      ]) {
        expect(telemetryPrivacy.beforeSend({ type: undefined, ...data })).toBeNull();
      }

      expect(telemetryPrivacy.beforeBreadcrumb(breadcrumb)).toBeNull();
      expect(excludePrivateUrls({ data: { payload: breadcrumb } })).toBeNull();
      expect(telemetryPrivacy.beforeSendLog({ level: 'warn', message: `GET ${url}` })).toBeNull();
      expect(
        telemetryPrivacy.beforeSendLog({
          level: 'error',
          message: 'Request failed',
          attributes: { nested: [{ url: encodeURIComponent(url) }] },
        }),
      ).toBeNull();
    });
  });

  it.each([
    '/api/auth/verify-email-status',
    '/api/planner/calendar.ics.preview',
    '/api/planner/media-library',
    '/api/storage/org/one/church/north/logo/logo.webp',
    '/api/storage/org/one/church/north/planner-media-preview/file',
  ])('keeps %s in request logs', (path) => {
    expect(privateUrlPattern.test(path)).toBeFalsy();
    expect(privateUrlPattern.test(encodeURIComponent(path))).toBeFalsy();
  });

  it('filters a record when circular data prevents inspection', () => {
    const attributes: Record<string, unknown> = {};
    attributes.self = attributes;

    expect(excludePrivateUrls(attributes)).toBeNull();
    expect(telemetryPrivacy.beforeSendSpan({ ...span, attributes }).attributes).toStrictEqual({});
  });

  it('preserves ordinary requests across telemetry hooks', () => {
    const url = '/api/auth/send-verification-email';
    const attributes = { 'http.target': url };
    const event = { type: undefined, request: { url } };
    const request = { ...span, attributes };
    const log = { level: 'info', message: 'GET', attributes };
    const breadcrumb = { category: 'fetch', data: { url } };

    expect(telemetryPrivacy.tracesSampler({ ...context, attributes })).toBe(1);
    expect(telemetryPrivacy.beforeSendSpan(request)).toBe(request);
    expect(telemetryPrivacy.beforeSend(event)).toBe(event);
    expect(telemetryPrivacy.beforeSendLog(log)).toBe(log);
    expect(telemetryPrivacy.beforeBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });
});
