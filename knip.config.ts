import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  // Files to exclude from Knip analysis
  ignore: ['src/libs/I18n.ts', 'src/types/I18n.ts'],
  // Include custom Playwright test file suffixes
  playwright: {
    entry: ['tests/**/*.@(integ|e2e).ts'],
  },
  // Storybook's vitest config lives outside the default search patterns
  vitest: {
    config: [
      'vitest.config.{js,mjs,ts,cjs,mts,cts}',
      'vitest.{workspace,projects}.{js,mjs,ts,cjs,mts,cts,json}',
      '.storybook/vitest.config.ts',
    ],
  },
  // VitePress config lives in docs/ rather than the project root
  vitepress: {
    config: ['docs/.vitepress/config.ts'],
  },
  compilers: {
    css: (text: string) => [...text.matchAll(/(?<=@)import[^;]+/gu)].join('\n'),
  },
  // Only invoked from mise.toml tasks, which Knip cannot parse for usage
  ignoreDependencies: [
    '@commitlint/prompt-cli',
    '@electric-sql/pglite-socket',
    '@lingual/i18n-check',
    '@spotlightjs/spotlight',
    'dotenv-cli',
    'rimraf',
  ],
  treatConfigHintsAsErrors: true,
};

export default config;
