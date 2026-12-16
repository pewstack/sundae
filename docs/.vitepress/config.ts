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
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Roadmap', link: '/roadmap' },
      { text: 'Architecture', link: '/architecture' },
      { text: 'Self-hosting', link: '/self-hosting' },
      { text: 'Contributing', link: '/contributing/adding-an-app' },
      { text: 'Changelog', link: '/changelog' },
    ],
    sidebar: {
      '/contributing/': [
        {
          text: 'Contributing',
          collapsed: false,
          items: [
            { text: 'UI and UX guidelines', link: '/contributing/design-guidelines' },
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
            { text: 'Working on these docs', link: '/contributing/working-on-docs' },
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
  },
});
