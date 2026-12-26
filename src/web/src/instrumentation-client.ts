// oxlint-disable import/namespace
// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
import * as Sentry from '@sentry/nextjs';
import { installTranslationResilience } from 'translation-resilience';
import { browserPrivacy, privateSelector } from '@/libs/BrowserPrivacy';
import { installHistoryFallback } from '@/libs/HistoryFallback';
import { excludePrivateUrls } from '@/libs/TelemetryPrivacy';

// Install the DOM shim before React renders because browser translators replace React-owned
// text nodes, which can cause crashes and frozen updates.
installTranslationResilience();

// Track same-document entries before the router installs its history handlers.
if (!window.navigation?.currentEntry) {
  installHistoryFallback();
}

if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    ...browserPrivacy,

    // Add optional integrations for additional features
    integrations: [
      Sentry.replayIntegration({
        beforeAddRecordingEvent: excludePrivateUrls,
        block: [privateSelector],
        // Replay builds separate click breadcrumbs, including for blocked elements.
        maskAttributes: ['title', 'placeholder', 'aria-label', 'alt', 'name', 'id'],
        maskAllText: false,
        maskAllInputs: false,
        blockAllMedia: false,
      }),
      Sentry.consoleLoggingIntegration(),
      Sentry.browserTracingIntegration(),

      ...(process.env.NODE_ENV === 'development' ? [Sentry.spotlightBrowserIntegration()] : []),
    ],

    // Define how likely Replay events are sampled.
    // This sets the sample rate to be 10%. You may want this to be 100% while
    // in development and sample at a lower rate in production
    replaysSessionSampleRate: 0.1,

    // Define how likely Replay events are sampled when an error occurs.
    replaysOnErrorSampleRate: 1,

    // Tunnel Sentry requests through the server to circumvent ad-blockers blocking Sentry events from being sent.
    tunnel: true,

    dataCollection: {
      // Server actions can contain unpublished lyrics and return entire church collections.
      httpBodies: [],
    },

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
