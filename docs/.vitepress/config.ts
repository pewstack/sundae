import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Sundae',
  description: 'Documentation for Sundae, built on Next.js Boilerplate.',
  // Served from https://pewstack.github.io/sundae/ on GitHub Pages
  base: '/sundae/',
  cleanUrls: true,
  lastUpdated: true,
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
          { text: 'UI and UX guidelines', link: '/contributing/design-guidelines' },
          { text: 'Adding a product app', link: '/contributing/adding-an-app' },
          { text: 'Adding a client', link: '/contributing/adding-a-client' },
          { text: 'Working on these docs', link: '/contributing/working-on-docs' },
        ],
      },
      {
        text: 'Roadmap',
        activeMatch: '^/(roadmap|changelog)',
        items: [
          { text: 'Roadmap', link: '/roadmap' },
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
          { text: 'UI and UX guidelines', link: '/contributing/design-guidelines' },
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
          { text: 'Changelog', link: '/changelog' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
  },
});
