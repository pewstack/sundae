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
      entry: [
        // Imported from docs/changelog.md, which Knip does not parse
        'docs/.vitepress/loaders/*.data.ts',
        // Run directly by docker/web/entrypoint.prod.sh inside the production
        // image, not imported from anywhere Knip traces
        'docker/web/migrate.mjs',
      ],
    },
    'src/web': {
      // The concurrency test uses pg_config to locate an optional local PostgreSQL installation.
      ignoreBinaries: ['pg_config'],
      // Include custom Playwright test file suffixes
      playwright: {
        entry: ['tests/**/*.@(integ|e2e).ts'],
      },
    },
  },
  compilers: {
    css: (text: string) => [...text.matchAll(/(?<=@)import[^;]+/gu)].join('\n'),
  },
  // Loaded by Storybook’s docgenSpecifier.
  ignoreDependencies: ['@typescript/typescript6'],
  treatConfigHintsAsErrors: true,
};

export default config;
