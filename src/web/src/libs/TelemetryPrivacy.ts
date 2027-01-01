import type { NodeOptions } from '@sentry/nextjs';

export const privateApiPaths = [
  '/api/auth/verify-email',
  '/api/planner/calendar.ics',
  '/api/planner/media',
];

// Next.js and Sentry match raw URLs, including URLs embedded in a redirect or image request.
const paths = [
  ...privateApiPaths.map((path) => path.replaceAll('.', '\\.')),
  String.raw`/api/storage/org/[\w.-]+/church/[\w.-]+/planner-media`,
];
// Invitation links redirect to sign-in or sign-up with the same ID in a query parameter.
const invitation = String.raw`/accept-invitation/|(?:\b|%(?:25)*(?:3f|26))invitation(?:=|%(?:25)*3d)`;
const pattern = String.raw`(?:${paths.join('|')})(?![\w.-])|${invitation}`;
export const privateUrlPattern = new RegExp(pattern.replaceAll('/', '(?:/|%(?:25)*2f)'), 'iu');

/**
 * Excludes the whole record when a private path and its query may be in separate fields.
 * @param record - Telemetry payload, including nested attributes.
 * @returns The original record if safe to send, otherwise null.
 */
export function excludePrivateUrls<T>(record: T) {
  try {
    return privateUrlPattern.test(JSON.stringify(record)) ? null : record;
  } catch {
    // Fail closed on unserializable data. Sentry sends the original span if its hook throws.
    return null;
  }
}

export const telemetryPrivacy = {
  tracesSampler: (context) => (excludePrivateUrls(context) ? 1 : 0),
  ignoreSpans: [
    privateUrlPattern,
    ...['url.path', 'url.full', 'http.url', 'http.target', 'http.route'].map((key) => ({
      attributes: { [key]: privateUrlPattern },
    })),
  ],
  beforeSend: excludePrivateUrls,
  beforeSendLog: excludePrivateUrls,
  beforeBreadcrumb: excludePrivateUrls,
  beforeSendSpan(span) {
    if (excludePrivateUrls(span)) {
      return span;
    }

    // Attributes can arrive after ignoreSpans runs. Streamed spans cannot be dropped here.
    return {
      trace_id: span.trace_id,
      span_id: span.span_id,
      parent_span_id: span.parent_span_id,
      start_timestamp: span.start_timestamp,
      end_timestamp: span.end_timestamp,
      status: span.status,
      is_segment: span.is_segment,
      name: '[Filtered]',
      attributes: {},
    };
  },
} satisfies NodeOptions;
