import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  // Files to exclude from Knip analysis
  ignore: ['src/web/src/types/I18n.ts'],
  workspaces: {
    '.': {
      // VitePress config lives in docs/ rather than the project root
      vitepress: {
        config: ['docs/.vitepress/config.ts'],
      },
      // Imported from docs/changelog.md, which Knip does not parse
      entry: ['docs/.vitepress/loaders/*.data.ts'],
    },
    'src/web': {
      // Include custom Playwright test file suffixes
      playwright: {
        entry: ['tests/**/*.@(integ|e2e).ts'],
      },
    },
  },
  compilers: {
    css: (text: string) => [...text.matchAll(/(?<=@)import[^;]+/gu)].join('\n'),
  },
  // Loaded by mise tasks and Storybook’s docgenSpecifier, respectively.
  ignoreDependencies: ['dotenv-cli', '@typescript/typescript6'],
  treatConfigHintsAsErrors: true,
};

export default config;
