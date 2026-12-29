import { describe, expect, it } from 'vitest';
import { browserPrivacy } from './BrowserPrivacy';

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

  it.each(['/api/auth/verify-email', '/api/planner/calendar.ics'])(
    'excludes %s from browser breadcrumbs and page measurements',
    (path) => {
      const url = `${path}?token=private-test-token`;

      expect(browserPrivacy.beforeBreadcrumb({ category: 'fetch', data: { url } })).toBeNull();

      const result = browserPrivacy.beforeSendSpan({
        ...span,
        name: '/dashboard',
        attributes: { 'sentry.op': 'pageload', 'http.target': { value: url } },
      });

      expect(JSON.stringify(result)).not.toContain('private-test-token');
    },
  );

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
