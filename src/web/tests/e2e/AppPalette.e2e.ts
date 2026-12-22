import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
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

  test('switches the palette between account and organization settings', async ({ page }) => {
    await signUp(page, { name: 'Owner', email: faker.internet.email() });
    await createFirstOrganization(page);
    await page.goto('/account');

    // Account and Organization are reached through the avatar menu, which
    // crosses between their palettes without the sidebar's own reveal.
    const surface = page.locator('[data-slot="surface"][data-palette]');
    await expect(surface).toHaveAttribute('data-palette', 'slate');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Organization settings' }).click();
    await expect(surface).toHaveAttribute('data-palette', 'blue');

    await openAccountFromOrganization(page);
    await expect(surface).toHaveAttribute('data-palette', 'slate');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Organization settings' }).click();
    await expect(surface).toHaveAttribute('data-palette', 'blue');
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
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    const artwork = sidebar.locator('[data-slot="sidebar-illustration"]');
    const add = page.getByRole('button', { name: 'Add a church' });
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

    // Organization settings are reached back through the avatar menu, not the sidebar.
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Organization settings' }).click();
    await expect(wordmark).toHaveCSS('color', blue);
    await expect(frame).toHaveCSS('background-color', blueFrame);

    await page.goBack();
    await expect(wordmark).toHaveCSS('color', slate);
    await page.reload();
    await expect(wordmark).toHaveCSS('color', slate);
  });
});
