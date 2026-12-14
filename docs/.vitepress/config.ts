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
    socialLinks: [{ icon: 'github', link: 'https://github.com/pewstack/sundae' }],
  },
});
