import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid(
  defineConfig({
    title: 'Sundae',
    description: 'Documentation for Sundae, built on Next.js Boilerplate.',
    // Served from https://pewstack.github.io/sundae/ on GitHub Pages
    base: '/sundae/',
    cleanUrls: true,
    lastUpdated: true,
    // Mermaid ships CommonJS dependencies that break the dev server unless Vite prebundles them
    vite: {
      optimizeDeps: { include: ['mermaid'] },
      ssr: { noExternal: ['mermaid'] },
    },
    themeConfig: {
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
          text: 'Contributing',
          activeMatch: '^/(contributing/|architecture)',
          items: [
            { text: 'Architecture', link: '/architecture' },
            { text: 'Design guidelines', link: '/contributing/design-guidelines' },
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
            { text: 'Working on these docs', link: '/contributing/working-on-docs' },
          ],
        },
        {
          text: 'Roadmap',
          activeMatch: '^/(roadmap|apps/songs/|changelog)',
          items: [
            { text: 'Roadmap', link: '/roadmap' },
            { text: 'Songs', link: '/apps/songs/' },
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
            { text: 'Architecture', link: '/architecture' },
            { text: 'Design guidelines', link: '/contributing/design-guidelines' },
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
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
              link: '/apps/songs/',
              items: [
                { text: 'Songs roadmap', link: '/apps/songs/roadmap' },
                { text: 'Product research', link: '/apps/songs/research' },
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
