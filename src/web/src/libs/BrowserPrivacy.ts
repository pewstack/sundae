import type { BrowserOptions, Event as SentryEvent } from '@sentry/nextjs';
import { excludePrivateUrls, privateApiPaths, telemetryPrivacy } from './TelemetryPrivacy';

// DOM snapshots bypass Replay's recording event hook, including link and media attributes.
const privatePaths = [...privateApiPaths, '/planner-media/'].flatMap((path) => {
  const encoded = encodeURIComponent(path);
  return [path, encoded, encodeURIComponent(encoded)];
});

export const privateSelector = [
  '[data-private]',
  ...privatePaths.map((path) => `[href*="${path}" i],[src*="${path}" i],[srcset*="${path}" i]`),
].join(',');

// Replay sends the initial URL and navigation history separately from recording events.
export const replayPrivacy = {
  name: 'ReplayPrivacy',
  processEvent(event: SentryEvent) {
    return event.type === 'replay_event' ? excludePrivateUrls(event) : event;
  },
};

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
