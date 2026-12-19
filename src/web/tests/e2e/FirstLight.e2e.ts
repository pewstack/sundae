import { expect, test } from '@playwright/test';

test.describe('First Light navigation', () => {
  for (const locale of [
    { path: '/about', about: 'About', width: 1024 },
    { path: '/fr/about', about: 'A propos', width: 375 },
  ]) {
    test(`keeps the selection wave the same size across links from ${locale.about}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: locale.width, height: 800 });
      await page.goto(locale.path);

      const nav = page.getByRole('navigation');
      const about = nav.getByRole('link', { name: locale.about });
      const portfolio = nav.getByRole('link', { name: 'Portfolio' });
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toHaveText(locale.about);
      await expect(nav.getByRole('list')).toHaveCSS('border-bottom-width', '0px');
      await expect(about).toHaveAttribute('aria-current', 'page');
      await expect(about).toHaveCSS('font-family', /outfit/iu);
      await expect(about).toHaveCSS('width', '32px', { pseudo: 'after' });
      await expect(about).toHaveCSS('height', '7px', { pseudo: 'after' });
      await expect(about).toHaveCSS('opacity', '1', { pseudo: 'after' });

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await portfolio.click();
      await expect(heading).toHaveText('Portfolio');
      await expect(portfolio).toHaveAttribute('aria-current', 'page');
      await expect(portfolio).toHaveCSS('width', '32px', { pseudo: 'after' });
      await expect(portfolio).toHaveCSS('height', '7px', { pseudo: 'after' });
      await expect(portfolio).toHaveCSS('opacity', '1', { pseudo: 'after' });
      await expect(portfolio).toHaveCSS('transition-duration', '0s', {
        pseudo: 'after',
      });
      await expect(about).toHaveCSS('opacity', '0', { pseudo: 'after' });
    });
  }
});
