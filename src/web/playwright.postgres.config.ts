import { defineConfig } from '@playwright/test';

// Each test starts a private PostgreSQL server. No browser or Next.js server is needed.
export default defineConfig({
  testDir: './tests/integration',
  testMatch: ['**/InvitationStore.integ.ts', '**/Migrations.integ.ts', '**/*Concurrency.integ.ts'],
  metadata: { requirePostgres: true },
  forbidOnly: true,
  workers: 1,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/postgres.json' }]],
});
