import { describe, expect, it } from 'vitest';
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
  describe.each([
    '/api/auth/verify-email',
    '/api/planner/calendar.ics',
    '/api/planner/media',
    '/api/storage/org/one/church/one/planner-media/file',
  ])('%s', (path) => {
    const target = `${path}?token=${marker}`;
    const url = `https://example.org${target}`;

    it('excludes incoming request logs and traces across runtimes', () => {
      expect(privateUrlPattern.test(target)).toBeTruthy();

      for (const source of [
        { normalizedRequest: { url } },
        { location: new URL(url) },
        { name: `GET ${target}` },
        { attributes: { 'http.target': target } },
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

  it('keeps similarly named routes in request logs', () => {
    expect(privateUrlPattern.test('/api/auth/verify-email-status')).toBeFalsy();
    expect(privateUrlPattern.test('/api/planner/calendar.ics.preview')).toBeFalsy();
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
