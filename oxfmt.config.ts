import { defineConfig } from 'oxfmt';
import ultracite from 'ultracite/oxfmt';

export default defineConfig({
  extends: [ultracite],
  singleQuote: true,
  ignorePatterns: ['migrations/*', '*.md'],
  sortImports: {
    ignoreCase: true,
    newlinesBetween: false,
    order: 'asc',
  },
  insertFinalNewline: true,
  sortPackageJson: false,
  overrides: [{ files: ['**/*.json', '**/*.jsonc'], options: { tabWidth: 2 } }],
  sortTailwindcss: {
    stylesheet: 'frontend/src/styles/global.css',
  },
});
