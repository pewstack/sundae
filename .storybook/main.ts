import { defineMain } from '@storybook/react-vite/node';
import tailwindcss from '@tailwindcss/vite';
import { mergeConfig } from 'vite';

export default defineMain({
  framework: '@storybook/react-vite',
  stories: [
    '../src/packages/ui-web/stories/**/*.mdx',
    '../src/packages/ui-web/stories/**/*.stories.tsx',
    '../src/apps/*/stories/**/*.@(mdx|stories.tsx)',
  ],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  features: { sidebarOnboardingChecklist: false },
  storySorts: [
    {
      order: [
        'Introduction',
        ['Welcome', 'Design principles', 'Getting started'],
        'Brand',
        ['Logo', 'Illustrations', 'Voice and tone'],
        'Foundations',
        'Components',
        ['Actions', 'Forms', 'Navigation', 'Data display', 'Feedback', 'Overlays'],
        'Patterns',
        'Templates',
        'Prototypes',
        'Guidelines',
        ['Accessibility', 'Responsive design', 'Internationalization', 'Contributing'],
      ],
    },
  ],
  core: { disableTelemetry: true },
  // Storybook reads props through the compiler API, which TypeScript 7.0 omits.
  typescript: { docgenSpecifier: '@typescript/typescript6' },
  staticDirs: [
    { from: '../src/web/public/brand', to: '/brand' },
    { from: '../docs/brand/first-light', to: '/illustrations' },
  ],
  viteFinal(config) {
    return mergeConfig(config, {
      plugins: [tailwindcss()],
      server: {
        watch: {
          ignored: [
            '**/.next/**',
            '**/storybook-static/**',
            '**/.vitepress/dist/**',
            '**/coverage/**',
            '**/test-results/**',
          ],
        },
      },
      resolve: { tsconfigPaths: true },
    });
  },
});
