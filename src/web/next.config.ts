import './src/libs/Env';
import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { plannerActionBytes } from './src/libs/ActionBody';
import { privateUrlPattern } from './src/libs/TelemetryPrivacy';

const monorepoRoot = path.join(import.meta.dirname, '..', '..');

// Define the base Next.js configuration
const baseConfig: NextConfig = {
  devIndicators: {
    position: 'bottom-right',
  },
  // Workspace packages ship TypeScript sources rather than a build output
  transpilePackages: [
    '@sundae/libs',
    '@sundae/app-churches',
    '@sundae/app-counter',
    '@sundae/app-organizations',
    '@sundae/app-planner',
    '@sundae/app-songs',
    '@sundae/app-users',
    '@sundae/design-system',
  ],
  // Bundle a self-contained server for the production container. Gated so the
  // local build, the CI build cache and `next start` keep their usual output.
  output: process.env.NEXT_OUTPUT_STANDALONE === 'true' ? 'standalone' : undefined,
  // Let file tracing reach workspace packages outside this app directory
  outputFileTracingRoot: monorepoRoot,
  // The optimizer caches derivatives. Keep private storage behind the authenticated route.
  images: {
    localPatterns: [
      { pathname: '/_next/static/media/**' },
      { pathname: '/assets/**' },
      { pathname: '/brand/**' },
    ],
  },
  poweredByHeader: false,
  reactStrictMode: true,
  reactCompiler: process.env.NODE_ENV === 'production', // Keep the development environment fast
  // Don't let the Next.js CLI auto-write agent instructions into AGENTS.md on every `next dev`/`next build`.
  agentRules: false,
  experimental: {
    // Next discards the entire HTTP read that crosses its buffer ceiling. Leave room
    // for the proxy to count the read crossing the action limit and return 413.
    proxyClientMaxBodySize: plannerActionBytes + 1024 * 1024,
    serverActions: { bodySizeLimit: plannerActionBytes },
    // Clean up unused compilation work from memory and disk caches.
    turbopackGc: true,
    // Use the Rust version, instead of the OG Babel one
    turbopackRustReactCompiler: process.env.NODE_ENV === 'production',
    agentUpgrade: false,
  },
  logging: {
    // Server action arguments can contain unpublished lyrics.
    serverFunctions: false,
    incomingRequests: { ignore: [privateUrlPattern] },
    browserToTerminal: process.env.BROWSER_TO_TERMINAL_DISABLED !== 'true',
  },
  outputFileTracingIncludes: {
    '/': ['../../migrations/**/*'],
  },
};

// Initialize the Next-Intl plugin
let configWithPlugins = createNextIntlPlugin('./src/libs/I18n.ts')(baseConfig);

// Conditionally enable Sentry configuration
if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  configWithPlugins = withSentryConfig(configWithPlugins, {
    // For all available options, see:
    // https://www.npmjs.com/package/@sentry/webpack-plugin#options
    org: process.env.SENTRY_ORGANIZATION,
    project: process.env.SENTRY_PROJECT,

    // Only print logs for uploading source maps in CI
    silent: !process.env.CI,

    // For all available options, see:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

    // Upload a larger set of source maps for prettier stack traces (increases build time)
    widenClientFileUpload: true,

    reactComponentAnnotation: {
      enabled: true,
    },

    webpack: {
      // Tree-shake Sentry logger statements to reduce bundle size
      treeshake: {
        removeDebugLogging: true,
      },
    },

    // Disable Sentry telemetry
    telemetry: false,
  });
}

const nextConfig = configWithPlugins;
export default nextConfig;
