import { describe, expect, it } from 'vitest';
import { browserPrivacy, privateSelector, replayPrivacy } from './BrowserPrivacy';

describe('Browser privacy', () => {
  const selector = 'button[aria-label="Options for Unreleased hymn"]';
  const click = { category: 'ui.click', message: selector };
  const span = {
    trace_id: 'trace',
    span_id: 'span',
    start_timestamp: 1,
    status: 'ok' as const,
    is_segment: false,
  };

  it('drops breadcrumbs from private elements and their descendants', () => {
    const dialog = document.createElement('div');
    dialog.dataset.private = '';
    const button = document.createElement('button');
    dialog.append(button);
    const event = new MouseEvent('click');
    button.dispatchEvent(event);

    expect(browserPrivacy.beforeBreadcrumb(click, { event })).toBeNull();
    expect(browserPrivacy.beforeBreadcrumb(click, { event: dialog })).toBeNull();
  });

  it('keeps public interactions and non-DOM breadcrumbs', () => {
    const button = document.createElement('button');
    const navigation = { category: 'navigation' };

    expect(browserPrivacy.beforeBreadcrumb(click, { event: button })).toBe(click);
    expect(browserPrivacy.beforeBreadcrumb(navigation)).toBe(navigation);
  });

  describe.each([
    '/fr/accept-invitation/guest',
    '/sign-up?invitation=guest',
    '/api/auth/verify-email',
    '/api/planner/calendar.ics',
    '/api/planner/media',
    '/api/storage/org/one/church/north/planner-media/file',
  ])('%s', (path) => {
    const url = `${path}?token=private-test-token`;

    it('excludes private URLs from browser breadcrumbs and page measurements', () => {
      expect(browserPrivacy.beforeBreadcrumb({ category: 'fetch', data: { url } })).toBeNull();

      const result = browserPrivacy.beforeSendSpan({
        ...span,
        name: '/dashboard',
        attributes: { 'sentry.op': 'pageload', 'http.target': { value: url } },
      });

      expect(JSON.stringify(result)).not.toContain('private-test-token');
    });

    it('blocks private links and media sources in replay snapshots', () => {
      const link = document.createElement('a');
      link.href = url;
      const source = document.createElement('source');
      source.src = `/_next/image?url=${encodeURIComponent(url)}`;
      const image = document.createElement('source');
      image.srcset = `/_next/image?url=${encodeURIComponent(encodeURIComponent(url))} 2x`;

      expect(link.matches(privateSelector)).toBeTruthy();
      expect(source.matches(privateSelector)).toBeTruthy();
      expect(image.matches(privateSelector)).toBeTruthy();
    });

    it('blocks private links with mixed slash encoding', () => {
      const mixed = path.replace(/\/(?=[^/]*$)/u, '%2F');
      const link = document.createElement('a');
      link.href = `${mixed}?token=private-test-token`;

      expect(link.matches(privateSelector)).toBeTruthy();
    });

    it('drops replay segments with private navigation history', () => {
      const replay = { type: 'replay_event' as const, urls: ['/songs', encodeURIComponent(url)] };

      expect(replayPrivacy.processEvent(replay)).toBeNull();
    });
  });

  it('keeps ordinary links and navigation history in replay', () => {
    const link = document.createElement('a');
    link.href = '/api/storage/org/one/church/north/logo/image.webp';
    const replay = { type: 'replay_event' as const, urls: ['/songs', '/settings'] };

    expect(link.matches(privateSelector)).toBeFalsy();
    expect(replayPrivacy.processEvent(replay)).toBe(replay);
  });

  it.each(['ui.interaction.click', 'ui.interaction.press', 'ui.webvital.lcp', 'ui.webvital.cls'])(
    'removes the serialized DOM target from %s spans',
    (op) => {
      const result = browserPrivacy.beforeSendSpan({
        ...span,
        name: selector,
        attributes: { 'sentry.op': op },
      });

      expect(result.name).toBe(op);
    },
  );

  it('keeps page measurements without element identifiers or labels', () => {
    const result = browserPrivacy.beforeSendSpan({
      ...span,
      name: '/songs',
      attributes: {
        'sentry.op': 'pageload',
        'lcp.element': 'h2[title="Unreleased hymn"]',
        'lcp.id': 'song-123',
        'lcp.size': 100,
        'cls.source.1': selector,
        'cls.source.2': 'p[title="Written by Alex"]',
      },
    });

    expect(result.name).toBe('/songs');
    expect(result.attributes).toStrictEqual({ 'sentry.op': 'pageload', 'lcp.size': 100 });
  });
});
