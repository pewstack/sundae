import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const chromium = () => ({
  enabled: true,
  headless: true,
  provider: playwright(),
  screenshotDirectory: 'vitest-test-results',
  instances: [{ browser: 'chromium' as const }],
});

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [
      '@tanstack/react-table',
      'class-variance-authority',
      'clsx',
      'cmdk',
      'radix-ui',
      'tailwind-merge',
      'use-intl',
    ],
  },
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    coverage: {
      // `json-summary` feeds scripts/coverage-badge.ts; `html` is the local report.
      reporter: ['text', 'html', 'json-summary'],
      include: [
        'src/web/src/**/*',
        'src/libs/src/**/*',
        'src/design-system/src/**/*',
        'src/apps/*/src/**/*',
      ],
      exclude: ['**/*.test.{ts,tsx}', '**/*.json'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['{src/web,src/libs,src/design-system,src/apps/*}/src/**/*.test.{js,ts}'],
          exclude: ['src/web/src/hooks/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          include: [
            'src/web/**/*.test.tsx',
            'src/design-system/src/**/*.test.tsx',
            'src/apps/*/src/ui/web/**/*.test.tsx',
            'src/web/src/hooks/**/*.test.ts',
          ],
          browser: chromium(),
        },
      },
      {
        extends: true,
        plugins: [storybookTest()],
        optimizeDeps: { include: ['storybook/theming'] },
        test: {
          name: 'storybook',
          setupFiles: process.platform === 'linux' ? ['.storybook/visual.ts'] : [],
          browser: {
            ...chromium(),
            // Keep the story iframe at native scale, even for long mobile templates.
            provider: playwright({
              // Keep text antialiasing consistent across Linux font configurations.
              launchOptions: { args: ['--disable-lcd-text'] },
              contextOptions: { viewport: { width: 1440, height: 1800 } },
            }),
            // Only the loopback browser runner writes screenshot baselines and diffs.
            api: {
              host: '127.0.0.1',
              allowWrite: process.platform === 'linux',
              allowExec: false,
            },
            expect: {
              toMatchScreenshot: {
                resolveScreenshotPath: ({ root, testFileDirectory, arg, platform, ext }) =>
                  `${root}/${testFileDirectory}/__screenshots__/${arg}-${platform}${ext}`,
              },
            },
          },
        },
      },
    ],
    reporters: [
      'default',
      // conditional reporter
      process.env.CI ? 'github-actions' : {},
    ],
    env: loadEnv('', process.cwd(), ''), // Expose .env variables to Node.js
  },
  define: {
    'process.env': JSON.stringify(loadEnv('', process.cwd(), 'NEXT_PUBLIC_')), // Expose .env variables to browser
  },
});
