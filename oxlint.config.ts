import { defineConfig } from 'oxlint';
import core from 'ultracite/oxlint/core';
import next from 'ultracite/oxlint/next';
import react from 'ultracite/oxlint/react';
import vitest from 'ultracite/oxlint/vitest';

export default defineConfig({
  extends: [core, react, next, vitest],
  rules: {
    'no-warning-comments': 'off', // Allow TODO and FIXME comments
    'no-inline-comments': 'off', // Allow nearby comments

    'sort-keys': 'off',
    'func-style': 'off',

    'typescript/no-unsafe-assignment': 'off', // Allow implicit `any` assignments
    'typescript/no-unsafe-call': 'off', // Allow implicit `any` calls
    'typescript/no-unsafe-member-access': 'off', // Allow member access on implicit `any` values
    'typescript/strict-boolean-expressions': 'off', // Allow non-boolean conditional checks
    'typescript/consistent-type-definitions': ['error', 'type'], // Use `type` instead of `interface`
    'typescript/no-misused-promises': 'off', // React Hook Form's handleSubmit returns a Promise-typed handler
    'typescript/strict-void-return': 'off', // Allow functions returning Promise<void> where void functions are expected
    'typescript/prefer-regexp-exec': 'off', // Allow use of String#match

    'prefer-named-capture-group': 'off', // Allow unnamed capture groups in regexes

    'react/function-component-definition': 'off', // Allow function declarations and arrow components
    'react/no-unstable-nested-components': 'off', // Allow inline next-intl rich-text formatters

    'unicorn/filename-case': 'off', // Impossible to enforce consistent filename case due to multiple conventions

    'jsx-a11y/label-has-associated-control': [
      'error',
      {
        controlComponents: ['Input', 'Select', 'Textarea', 'Checkbox', 'Radio', 'RadioGroupItem'],
        depth: 3,
        labelComponents: ['Label'],
      },
    ], // RadioGroupItem is this design system's control for Radio

    // --- JSDoc Rules ---
    'jsdoc/require-param': 'error',
    'jsdoc/require-param-description': 'error',
    'jsdoc/require-returns': 'error',
    'jsdoc/require-returns-description': 'error',
  },
  overrides: [
    {
      // An app package runs on every client, so it may not reach for one
      // client's framework. pnpm hoists `node_modules` here, so these would
      // resolve at runtime without the ban.
      files: ['src/apps/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['next', 'next/**'],
                message:
                  'Apps stay client-agnostic: take what Next provides as a prop or an action contract, and use PageMetadata from @sundae/libs/registry instead of Metadata.',
              },
              {
                group: ['next-intl', 'next-intl/**'],
                message: 'Apps translate through use-intl, which runs on any React renderer.',
              },
              {
                group: [
                  '@sundae/design-system',
                  '@sundae/design-system/**',
                  'react-dom',
                  'react-dom/**',
                ],
                message:
                  'The design system paints the DOM, so it belongs to a renderer: put the component under src/ui/web/ and export it from ./ui/web.',
              },
            ],
          },
        ],
      },
    },
    {
      // A renderer is bound to one platform by definition. `src/ui/web/` is
      // where an app is allowed to reach for the DOM; everything above it,
      // including `./ui` itself, stays portable.
      files: ['src/apps/*/src/ui/web/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['next', 'next/**'],
                message:
                  'Apps stay client-agnostic: take what Next provides as a prop or an action contract, and use PageMetadata from @sundae/libs/registry instead of Metadata.',
              },
              {
                group: ['next-intl', 'next-intl/**'],
                message: 'Apps translate through use-intl, which runs on any React renderer.',
              },
            ],
          },
        ],
      },
    },
  ],
  options: {
    reportUnusedDisableDirectives: 'error',
  },
});
