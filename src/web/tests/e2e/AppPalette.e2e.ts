import { faker } from '@faker-js/faker';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { createFirstOrganization, signUp } from './Onboarding';

async function openAccountFromOrganization(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.locator('[data-slot="popover-content"]')).toHaveAttribute(
    'data-palette',
    'blue',
  );
  await page.getByRole('button', { name: 'Manage your account' }).click();
  await expect(page.locator('[data-slot="surface"][data-palette]')).toHaveAttribute(
    'data-palette',
    'slate',
  );
}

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

  test('reveals the palette from the click and respects reduced motion', async ({ page }) => {
    test.skip(
      !(await page.evaluate(() =>
        CSS.supports('selector(:active-view-transition-type(app-palette))'),
      )),
      'Requires typed view transitions',
    );
    await signUp(page, { name: 'Owner', email: faker.internet.email() });
    await page.goto('/account');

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

    // Account and Organization share a shell even without any optional apps installed.
    const organization = page.getByRole('button', { name: 'Organization', exact: true });
    const surface = page.locator('[data-slot="surface"][data-palette]');
    await switchAtPointer(organization);
    await openAccountFromOrganization(page);
    await page.getByRole('button', { name: 'All apps' }).click();
    await switchAtPointer(page.getByRole('menuitem', { name: 'Organization' }));
    await openAccountFromOrganization(page);

    await organization.press('Enter');
    await expect(surface).toHaveAttribute('data-palette', 'blue');
    await expect(root).not.toHaveAttribute('style', /--palette-origin/u);
    await openAccountFromOrganization(page);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await organization.click();
    await expect(surface).toHaveAttribute('data-palette', 'blue');
    await expect(root).not.toHaveAttribute('style', /--palette-origin/u);
  });

  test('follows the host workspace through account settings and browser history', async ({
    page,
  }) => {
    await signUp(page, { name: 'Owner', email: faker.internet.email() });
    await createFirstOrganization(page);
    await page.getByRole('link', { name: 'Churches' }).click();

    const blue = 'rgb(38, 99, 175)';
    const slate = 'rgb(78, 96, 120)';
    const frame = page.locator('[data-slot="sidebar-wrapper"]');
    const wordmark = page.locator('[data-slot="wordmark"]');
    const current = page.locator('[data-slot="app-navigation"] [aria-current="page"]');
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    const artwork = sidebar.locator('[data-slot="sidebar-illustration"]');
    const add = page.getByRole('button', { name: 'Add a church' });
    await expect(current).toHaveCSS('color', blue);
    await expect(sidebar.getByRole('link', { name: 'Churches' })).toHaveCSS('color', blue);
    await expect(wordmark).toHaveCSS('color', blue);
    await expect(artwork).toHaveCSS('background-color', blue);
    await expect(artwork).toHaveCSS('mask-image', /organization-settings.*\.svg/u);
    await expect(add).toHaveCSS('background-color', blue);
    const blueFrame = await frame.evaluate((element) => getComputedStyle(element).backgroundColor);
    const blueSidebar = await sidebar.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );

    await openAccountFromOrganization(page);
    await expect(wordmark).toHaveCSS('color', slate);
    await expect(artwork).toHaveCSS('background-color', slate);
    await expect(frame).not.toHaveCSS('background-color', blueFrame);
    await expect(sidebar).not.toHaveCSS('background-color', blueSidebar);

    await page.getByRole('button', { name: 'All apps' }).click();
    const menu = page.getByRole('menu');
    await expect(menu).toHaveAttribute('data-palette', 'slate');
    const organization = menu.getByRole('menuitem', { name: 'Organization' });
    await expect(organization.locator('[data-palette]')).toHaveCSS('color', blue);
    await organization.click();
    await expect(wordmark).toHaveCSS('color', blue);
    await expect(frame).toHaveCSS('background-color', blueFrame);

    await page.goBack();
    await expect(wordmark).toHaveCSS('color', slate);
    await page.reload();
    await expect(wordmark).toHaveCSS('color', slate);
  });
});
