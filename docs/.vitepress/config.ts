import { defineConfig } from 'vitepress';

// Served from https://pewstack.github.io/sundae/ on GitHub Pages
const base = '/sundae/';

export default defineConfig({
  title: 'Sundae',
  description:
    'Run Sundae locally, add a church app and contribute to the First Light design system.',
  base,
  vite: { publicDir: '../src/web/public/brand' },
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}sundae-mark.svg` }]],
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    logo: { light: '/sundae.svg', dark: '/sundae-on-dark.svg', alt: 'Sundae' },
    siteTitle: false,
    search: { provider: 'local' },
    nav: [
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Architecture', link: '/architecture' },
      {
        text: 'Design system',
        link: 'https://pewstack.github.io/sundae/design-system/',
      },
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
            { text: 'Adding a product app', link: '/contributing/adding-an-app' },
            { text: 'Adding a client', link: '/contributing/adding-a-client' },
            {
              text: 'Working on the design system',
              link: '/contributing/components',
            },
            { text: 'Working on these docs', link: '/contributing/working-on-docs' },
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
  },
});
