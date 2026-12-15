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
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
  },
});
