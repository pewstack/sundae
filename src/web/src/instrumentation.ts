import * as Sentry from '@sentry/nextjs';

const calendarPath = '/api/planner/calendar.ics';

const sentryOptions: Sentry.NodeOptions | Sentry.EdgeOptions = {
  // Sentry DSN
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Enable Spotlight in development
  spotlight: process.env.NODE_ENV === 'development',

  integrations: [Sentry.consoleLoggingIntegration(), Sentry.serveTunnelIntegration()],

  // The subscription URL is a bearer credential. Exclude its traces, spans and errors.
  tracesSampler: ({ normalizedRequest }) =>
    normalizedRequest?.url?.includes(calendarPath) ? 0 : 1,
  ignoreSpans: [
    calendarPath,
    { attributes: { 'url.path': calendarPath } },
    { attributes: { 'url.full': calendarPath } },
    { attributes: { 'http.url': calendarPath } },
  ],
  beforeSend: (event) => (event.request?.url?.includes(calendarPath) ? null : event),

  dataCollection: {
    // Server actions can contain unpublished lyrics and return entire church collections.
    httpBodies: [],
  },

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,
};

export async function register() {
  if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      // Node.js Sentry configuration
      Sentry.init(sentryOptions);
    }

    if (process.env.NEXT_RUNTIME === 'edge') {
      // Edge Sentry configuration
      Sentry.init(sentryOptions);
    }
  }

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Loading the catalog here refuses the boot when `sundae.config.ts` offers an app no installed package provides.
    const [{ appCatalog }, { logger }] = await Promise.all([
      import('@/libs/Apps'),
      import('@/libs/Logger'),
    ]);

    logger.info(`Offering apps: ${appCatalog.apps.map((app) => app.id).join(', ')}`);
  }
}

export const onRequestError = Sentry.captureRequestError;
