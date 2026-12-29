import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

// Served from https://pewstack.github.io/sundae/ on GitHub Pages
const base = '/sundae/';

export default withMermaid(
  defineConfig({
    title: 'Sundae',
    description:
      'Run Sundae locally, add a church app and contribute to the First Light design system.',
    base,
    head: [['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}sundae-mark.svg` }]],
    cleanUrls: true,
    lastUpdated: true,
    vite: {
      publicDir: '../src/web/public/brand',
      // Mermaid ships CommonJS dependencies that break the dev server unless Vite prebundles them
      optimizeDeps: { include: ['mermaid'] },
      ssr: { noExternal: ['mermaid'] },
    },
    themeConfig: {
      logo: { light: '/sundae.svg', dark: '/sundae-on-dark.svg', alt: 'Sundae' },
      siteTitle: false,
      search: { provider: 'local' },
      nav: [
        {
          text: 'Getting started',
          activeMatch: '^/(local-setup|self-hosting)',
          items: [
            { text: 'Locally', link: '/local-setup' },
            { text: 'Self-hosting', link: '/self-hosting' },
          ],
        },
        {
          text: 'Design system',
          link: 'https://pewstack.github.io/sundae/design-system/',
        },
        {
          text: 'Contributing',
          activeMatch: '^/(contributing/|architecture)',
          items: [
            { text: 'Architecture', link: '/architecture' },
            { text: 'Tenancy', link: '/architecture/tenancy' },
            { text: 'Object storage', link: '/architecture/storage' },
            { text: 'Design guidelines', link: '/contributing/design-guidelines' },
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
            {
              text: 'Working on the design system',
              link: '/contributing/components',
            },
            { text: 'Working on these docs', link: '/contributing/working-on-docs' },
          ],
        },
        {
          text: 'Roadmap',
          activeMatch: '^/(roadmap|apps/(songs|planner)/|changelog)',
          items: [
            { text: 'Roadmap', link: '/roadmap' },
            { text: 'Songs', link: '/apps/songs/' },
            { text: 'Planner handbook', link: '/apps/planner/' },
            { text: 'Planner roadmap', link: '/apps/planner/roadmap' },
            { text: 'Changelog', link: '/changelog' },
          ],
        },
      ],
      sidebar: [
        {
          text: 'Getting started',
          collapsed: false,
          items: [
            { text: 'Locally', link: '/local-setup' },
            { text: 'Self-hosting', link: '/self-hosting' },
          ],
        },
        {
          text: 'Contributing',
          collapsed: false,
          items: [
            {
              text: 'Architecture',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/architecture' },
                { text: 'Tenancy', link: '/architecture/tenancy' },
                { text: 'Object storage', link: '/architecture/storage' },
                { text: 'Choosing a backend', link: '/architecture/choosing-a-backend' },
              ],
            },
            { text: 'Design guidelines', link: '/contributing/design-guidelines' },
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
            {
              text: 'Working on the design system',
              link: '/contributing/components',
            },
            { text: 'Working on these docs', link: '/contributing/working-on-docs' },
          ],
        },
        {
          text: 'Roadmap',
          collapsed: false,
          items: [
            { text: 'Roadmap', link: '/roadmap' },
            {
              text: 'Songs',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/apps/songs/' },
                { text: 'Roadmap', link: '/apps/songs/roadmap' },
                { text: 'Development plan', link: '/apps/songs/development' },
                { text: 'Feature inventory', link: '/apps/songs/features' },
                { text: 'Product research', link: '/apps/songs/research' },
              ],
            },
            {
              text: 'Planner',
              collapsed: false,
              items: [
                { text: 'Handbook', link: '/apps/planner/' },
                { text: 'Roadmap and pilot', link: '/apps/planner/roadmap' },
              ],
            },
            { text: 'Changelog', link: '/changelog' },
          ],
        },
      ],
      socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
    },
  }),
);
