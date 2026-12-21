import type { BrowserOptions } from '@sentry/nextjs';

export const privateSelector = '[data-private]';

export const browserPrivacy = {
  beforeBreadcrumb(breadcrumb, hint = {}) {
    const event: unknown = hint.event;
    const target = event instanceof Event ? event.target : event;
    return target instanceof Element && target.closest(privateSelector) ? null : breadcrumb;
  },

  beforeSendSpan(span) {
    // Sentry has already serialized DOM targets, including their titles and accessible names.
    // Keep the measurements without sending selectors, even after the page has changed.
    const interaction = span.op?.startsWith('ui.interaction.');
    const vital = span.op?.startsWith('ui.webvital.');
    if (!interaction && !vital && span.op !== 'pageload') {
      return span;
    }
    const data = Object.fromEntries(
      Object.entries(span.data).filter(
        ([key]) => key !== 'lcp.element' && key !== 'lcp.id' && !key.startsWith('cls.source.'),
      ),
    );
    return { ...span, description: interaction || vital ? span.op : span.description, data };
  },
} satisfies Pick<BrowserOptions, 'beforeBreadcrumb' | 'beforeSendSpan'>;
