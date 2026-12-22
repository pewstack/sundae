import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';
import { signUp } from './Onboarding';

test.describe('Dashboard workspace', () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page, {
      name: 'Alex Martin',
      email: `${faker.string.alphanumeric(16)}@example.com`,
    });
    await page.goto('/organization');
  });

  test('fits the full settings title without clipping beside the sidebar toggle', async ({
    page,
  }) => {
    const header = page.locator('[data-slot="sidebar-header"]');
    const title = header.getByText('Organization settings', { exact: true });
    await expect(title).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    async function expectTitleToFit(width: number) {
      await page.setViewportSize({ width, height: 900 });
      // A longer name wraps instead of clipping, so only overflow is checked.
      await expect
        .poll(
          async () => await title.evaluate((element) => element.scrollWidth > element.clientWidth),
          { message: `Sidebar title at ${width}px` },
        )
        .toBe(false);
      await expect(header.getByRole('button', { name: 'Toggle sidebar' })).toBeVisible();
    }

    await expectTitleToFit(1280);
    await expectTitleToFit(1536);
    await expectTitleToFit(1828);
    await expectTitleToFit(2000);
  });

  test('keeps the active page in sync across the sidebar, search and pins', async ({ page }) => {
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    // Settings sit outside every church, so the church's app tabs stay away.
    await expect(page.getByRole('navigation', { name: 'All apps' })).toHaveCount(0);
    // The account group is reached through the avatar menu instead, not shown here.
    await expect(sidebar.getByRole('list', { name: 'Your account' })).toHaveCount(0);
    const sections = sidebar.getByRole('list', { name: 'Organization' });
    await expect(sections.getByRole('link')).toHaveText(['Preferences', 'Churches', 'Users']);
    const preferences = sections.getByRole('link', { name: 'Preferences' });
    await expect(preferences).toHaveAttribute('aria-current', 'page');
    await sidebar.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    const pinned = sidebar.getByRole('list', { name: 'Pinned' });
    const users = pinned.getByRole('link', { name: 'Users' });
    await users.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Users');
    await expect(
      page.getByText('Choose or create an organization in', { exact: false }),
    ).toBeVisible();
    await expect(users).toHaveAttribute('aria-current', 'page');
    await page.reload();
    await expect(users).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page.keyboard.press('ControlOrMeta+k');
    const search = page.getByRole('combobox');
    await search.fill('nowhere');
    await expect(page.getByText('No matching pages.')).toBeVisible();
    await search.fill('preferences');
    await expect(
      page.getByRole('dialog').getByRole('option', { name: 'Preferences' }),
    ).toBeVisible();
    await search.fill('church');
    await page.getByRole('dialog').getByRole('option', { name: 'Churches' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await expect(sidebar.getByRole('link', { name: 'Churches' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page.goBack();
    await expect(search).toHaveValue('church');
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await preferences.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an organization');
    await users.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Users');
    await expect(search).toHaveCount(0);
  });

  test('restores workspace scroll and focus on Back with URL filters', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 360 });
    await page.goto('/organization?filter=active');
    const content = page.locator('[data-slot="workspace-content"]');
    const field = page.getByLabel('Name', { exact: true });
    await field.focus();
    await content.evaluate((element) => {
      element.scrollTop = 90;
    });
    await expect
      .poll(async () => await content.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    const top = await content.evaluate((element) => element.scrollTop);
    await page.getByRole('link', { name: 'Churches' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await page.goBack();
    await expect(page).toHaveURL(/organization\?filter=active$/u);
    await expect(field).toBeFocused();
    await expect.poll(async () => await content.evaluate((element) => element.scrollTop)).toBe(top);
  });

  test('refuses church detail and permissions outside an organization URL', async ({ page }) => {
    const permissions = await page.goto('/permissions');
    expect(permissions?.status()).toBe(404);
    const church = await page.goto(`/churches/${faker.string.uuid()}`);
    expect(church?.status()).toBe(404);
  });

  test('opens the mobile drawer, changes language and signs out from the account menu', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
    const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Churches' }).click();
    await expect(drawer).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await expect(page.getByRole('button', { name: 'All apps' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Account menu' }).click();
    // Neither scope exists before setup, so the menu offers only the account.
    await expect(page.getByRole('button', { name: 'Organization settings' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Church settings' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Manage your account' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Manage your account');
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText('No new notifications.')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('combobox', { name: 'Change language' }).click();
    await page.getByRole('option', { name: 'FR' }).click();
    await expect(page).toHaveURL('/fr/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gérer votre compte');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.getByRole('button', { name: 'Menu du compte' }).click();
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    // Signing out lands on the landing page, which sends a visitor without a
    // session on to sign-in
    await expect(page).toHaveURL(/\/fr\/sign-in$/u);
  });
});
