import type { BrowserOptions } from '@sentry/nextjs';
import { telemetryPrivacy } from './TelemetryPrivacy';

export const privateSelector = '[data-private]';

export const browserPrivacy = {
  ...telemetryPrivacy,
  beforeBreadcrumb(breadcrumb, hint = {}) {
    const event: unknown = hint.event;
    const target = event instanceof Event ? event.target : event;
    return target instanceof Element && target.closest(privateSelector)
      ? null
      : telemetryPrivacy.beforeBreadcrumb(breadcrumb);
  },

  beforeSendSpan(original) {
    const span = telemetryPrivacy.beforeSendSpan(original);
    // Sentry has already serialized DOM targets, including their titles and accessible names.
    // Keep the measurements without sending selectors, even after the page has changed.
    const op = span.attributes['sentry.op'];
    const interaction = typeof op === 'string' && op.startsWith('ui.interaction.');
    const vital = typeof op === 'string' && op.startsWith('ui.webvital.');
    if (!interaction && !vital && op !== 'pageload') {
      return span;
    }
    const attributes = Object.fromEntries(
      Object.entries(span.attributes).filter(
        ([key]) => key !== 'lcp.element' && key !== 'lcp.id' && !key.startsWith('cls.source.'),
      ),
    );
    return { ...span, name: interaction || vital ? op : span.name, attributes };
  },
} satisfies BrowserOptions;
