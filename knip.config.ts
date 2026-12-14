import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  // Files to exclude from Knip analysis
  ignore: ['src/types/I18n.ts'],
  // Include custom Playwright test file suffixes
  playwright: {
    entry: ['tests/**/*.@(integ|e2e).ts'],
  },
  // VitePress config lives in docs/ rather than the project root
  vitepress: {
    config: ['docs/.vitepress/config.ts'],
  },
  compilers: {
    css: (text: string) => [...text.matchAll(/(?<=@)import[^;]+/gu)].join('\n'),
  },
  // Only invoked from mise.toml tasks, which Knip cannot parse for usage
  ignoreDependencies: [],
  treatConfigHintsAsErrors: true,
};

export default config;
