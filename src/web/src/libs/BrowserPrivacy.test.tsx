import { describe, expect, it } from 'vitest';
import { browserPrivacy } from './BrowserPrivacy';

describe('Browser privacy', () => {
  const selector = 'button[aria-label="Options for Unreleased hymn"]';
  const click = { category: 'ui.click', message: selector };
  const span = { trace_id: 'trace', span_id: 'span', start_timestamp: 1 };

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

  it.each(['ui.interaction.click', 'ui.interaction.press', 'ui.webvital.lcp', 'ui.webvital.cls'])(
    'removes the serialized DOM target from %s spans',
    (op) => {
      const result = browserPrivacy.beforeSendSpan({
        ...span,
        op,
        description: selector,
        data: {},
      });
      expect(result.description).toBe(op);
    },
  );

  it('keeps page measurements without element identifiers or labels', () => {
    const result = browserPrivacy.beforeSendSpan({
      ...span,
      op: 'pageload',
      description: '/songs',
      data: {
        'lcp.element': 'h2[title="Unreleased hymn"]',
        'lcp.id': 'song-123',
        'lcp.size': 100,
        'cls.source.1': selector,
        'cls.source.2': 'p[title="Written by Alex"]',
      },
    });
    expect(result.description).toBe('/songs');
    expect(result.data).toStrictEqual({ 'lcp.size': 100 });
  });
});
