import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/integration',
  testMatch: ['**/Migrations.integ.ts', '**/Planner.integ.ts'],
  metadata: { requirePostgres: true },
  forbidOnly: true,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/postgres.json' }]],
});
