import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { addChurch, openChurches, signUpAndCreateOrganization } from './ChurchSetup';

test.describe('App palette', () => {
  test('scopes a localized public app to its header, content and footer', async ({ page }) => {
    await page.goto('/fr/about');
    const surface = page.locator('[data-slot="surface"][data-palette]');
    await expect(surface).toHaveCount(0);
    await page.getByRole('link', { name: 'Compteur' }).click();
    await expect(surface).toHaveAttribute('data-palette', 'pine');
    await expect(surface.getByRole('banner')).toBeVisible();
    await expect(surface.getByRole('heading', { name: 'Compteur' })).toBeVisible();
    await expect(surface.getByRole('contentinfo')).toBeVisible();
    await page.goBack();
    await expect(surface).toHaveCount(0);
  });

  test('reveals each palette from the click and respects reduced motion', async ({ page }) => {
    test.skip(
      !(await page.evaluate(() =>
        CSS.supports('selector(:active-view-transition-type(app-palette))'),
      )),
      'Requires typed view transitions',
    );
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');

    // Hold the real animation so its origin can be inspected without racing a short transition.
    await page.addStyleTag({
      content: ':root::view-transition-new(root) { animation-play-state: paused !important; }',
    });
    const root = page.locator('html');
    async function switchAtPointer(item: Locator) {
      await expect(item).toBeVisible();
      const { x, y } = await item.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return { x: Math.round(bounds.left) + 10, y: Math.round(bounds.top) + 12 };
      });
      await page.mouse.click(x, y);
      await expect
        .poll(
          async () =>
            await root.evaluate(
              (el) => getComputedStyle(el, '::view-transition-new(root)').maskImage,
            ),
        )
        .toContain(`at ${x}px ${y}px`);
      await page.evaluate(() => {
        document.activeViewTransition?.skipTransition();
      });
      await expect(root).not.toHaveAttribute('style', /--palette-origin/u);
    }

    const songs = page.getByRole('button', { name: 'Songs', exact: true });
    await switchAtPointer(songs);
    await page.getByRole('button', { name: 'All apps' }).click();
    await switchAtPointer(page.getByRole('menuitem', { name: 'Organization' }));

    await songs.press('Enter');
    await expect(songs).toHaveAttribute('aria-current', 'page');
    await expect(root).not.toHaveAttribute('style', /--palette-origin/u);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const organization = page.getByRole('button', { name: 'Organization', exact: true });
    await organization.click();
    await expect(organization).toHaveAttribute('aria-current', 'page');
    await expect(root).not.toHaveAttribute('style', /--palette-origin/u);
  });

  test('follows the active workspace through app switches and browser history', async ({
    page,
  }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');

    const blue = 'rgb(38, 99, 175)';
    const rose = 'rgb(184, 61, 96)';
    const frame = page.locator('[data-slot="sidebar-wrapper"]');
    const wordmark = page.locator('[data-slot="wordmark"]');
    const current = page.locator('[data-slot="app-navigation"] [aria-current="page"]');
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    const artwork = sidebar.locator('[data-slot="sidebar-illustration"]');
    const add = page.getByRole('button', { name: 'Add a church' });
    await expect(current).toHaveCSS('color', blue);
    await expect(wordmark).toHaveCSS('color', blue);
    await expect(artwork).toHaveCSS('background-color', blue);
    await expect(artwork).toHaveCSS('mask-image', /organization-settings.*\.svg/u);
    await expect(add).toHaveCSS('background-color', blue);
    const blueFrame = await frame.evaluate((element) => getComputedStyle(element).backgroundColor);
    const blueSidebar = await sidebar.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );

    await page.getByRole('button', { name: 'Songs', exact: true }).click();
    const newSong = page.getByRole('button', { name: 'New song' });
    await expect(current).toHaveCSS('color', rose);
    await expect(wordmark).toHaveCSS('color', rose);
    await expect(artwork).toHaveCSS('background-color', rose);
    await expect(artwork).toHaveCSS('mask-image', /songs.*\.svg/u);
    await expect(newSong).toHaveCSS('background-color', rose);
    await expect(frame).not.toHaveCSS('background-color', blueFrame);
    await expect(sidebar).not.toHaveCSS('background-color', blueSidebar);
    await expect(sidebar.getByRole('link', { name: 'Song library' })).toHaveCSS('color', rose);

    await page.getByRole('button', { name: 'All apps' }).click();
    const menu = page.getByRole('menu');
    await expect(menu).toHaveAttribute('data-palette', 'rose');
    await menu.getByRole('menuitem', { name: 'Organization' }).click();
    await expect(current).toHaveCSS('color', blue);
    await expect(frame).toHaveCSS('background-color', blueFrame);

    await page.goBack();
    await expect(newSong).toHaveCSS('background-color', rose);
    await page.reload();
    await expect(newSong).toHaveCSS('background-color', rose);
  });
});
