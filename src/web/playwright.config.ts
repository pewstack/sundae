import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { defineConfig, devices } from '@playwright/test';
import postgres from './playwright.postgres.config';

// Ask the OS for a free ephemeral port, then release it immediately so the
// web server below can bind it.
async function getFreePort(): Promise<number> {
  const server = net.createServer();
  server.unref();
  server.listen(0);
  await once(server, 'listening');
  const address = server.address();
  await promisify(server.close.bind(server))();
  if (!address || typeof address !== 'object') {
    throw new Error('Failed to allocate a free port');
  }
  return address.port;
}

const ci = !!process.env.CI;

// Use process.env.PORT by default. Locally, pick a random free port so the
// same suite can run in parallel across different worktrees without port
// conflicts. On CI a single run owns the machine, so fall back to a fixed
// port (3008, to avoid clashing with the Next.js default port 3000).
const port = Number(process.env.PORT ?? (ci ? 3008 : await getFreePort()));
// A falsy port would skip Playwright's occupied-port check.
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

// Every worker re-imports this file in its own process, which would otherwise
// allocate a second, different port and point `baseURL` at nothing. Pin the
// choice so the workers inherit it and resolve the same URL as the web server.
process.env.PORT = String(port);

// pglite-server spawns its command without a shell, so node_modules/.bin
// must be put on PATH explicitly here rather than relying on mise or npm.
// pnpm workspaces hoist binaries to the monorepo root.
const PATH = `${path.join(import.meta.dirname, '..', '..', 'node_modules/.bin')}:${process.env.PATH}`;

const baseURL = `http://localhost:${port}`;

// Uploads land in a directory rather than a bucket, so the suite needs no
// storage service. Fall back to a scratch directory when nothing configured
// one, which is how the suite runs on CI.
const storageDirectory =
  process.env.FILE_STORAGE_DIRECTORY ?? mkdtempSync(path.join(tmpdir(), 'sundae-storage-'));

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.?(c|m)[jt]s?(x)',
  // CI runs these once on the host, outside the root-owned browser containers.
  testIgnore: ci ? postgres.testMatch : [],
  // Timeout per test, test running locally are slower due to database connections with PGLite
  timeout: 30 * 1000,
  // Fail the build on CI if you accidentally left test.only in the source code.
  forbidOnly: ci,
  // Retry on CI only, so an isolated flake (e.g. a Firefox navigation race)
  // doesn't fail the whole run.
  retries: ci ? 2 : 0,
  // Reporter to use. See https://playwright.dev/docs/test-reporters
  // The GitHub reporter buffers output per test, so it drops anything the web
  // server prints before the first test starts. Pair it with the list reporter
  // so startup failures reach the CI log.
  reporter: ci ? [['github'], ['list']] : 'list',

  expect: {
    // Set timeout for async expect matchers
    timeout: 15 * 1000,
  },

  webServer: {
    // Give migrations and Next.js this run's PGlite URL, overriding any inherited DATABASE_URL.
    command: `pglite-server -p 0 -m 1 -e pg_trgm --include-database-url --run 'bash ../../scripts/e2e-server.sh ${ci ? 'start' : 'dev'}'`,
    // Probe TCP only. An existing server won't inherit the mail overrides below.
    port,
    reuseExistingServer: false,
    timeout: 60 * 1000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2 * 1000 },
    // Surface migration and server boot output instead of discarding it
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      // PGlite shares a single PostgreSQL session. Queue queries in the pool
      // so parallel requests can't overwrite each other's unnamed statements.
      DATABASE_POOL_MAX: '1',
      AUTH_RATE_LIMIT_DISABLED: 'true',
      // Local test accounts must never trigger external email, even with a configured host.
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
      BROWSER_TO_TERMINAL_DISABLED: 'true',
      NEXT_PUBLIC_SENTRY_DISABLED: 'true',
      NEXT_PUBLIC_APP_URL: baseURL,
      // The suite uploads a logo, so it needs somewhere to put it. A directory
      // of its own keeps the run free of a storage service, and keeps shards
      // from reading each other's objects.
      STORAGE_DRIVER: 'file',
      FILE_STORAGE_DIRECTORY: storageDirectory,
      PORT: String(port),
      PATH,
    },
  },

  // Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions.
  use: {
    // Use baseURL so to make navigations relative.
    // More information: https://playwright.dev/docs/api/class-testoptions#test-options-base-url
    baseURL,

    // Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer
    trace: ci ? 'on' : 'retain-on-failure',

    // Record videos when retrying the failed test.
    video: ci ? 'retain-on-failure' : undefined,
  },

  projects: [
    // Run integration cases once across the shards. Only E2E scenarios repeat per browser.
    { name: 'integration', testMatch: '*.integ.?(c|m)[jt]s?(x)' },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Firefox doubles the size of the suite, so CI runs it only when main is
    // pushed. Pull requests stay on chromium and cross-browser breakage still
    // blocks the merge commit. The value arrives as a string, hence the compare.
    ...(process.env.E2E_ALL_BROWSERS === 'true'
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
          },
        ]
      : []),
  ],
});
