import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Dashboard workspace', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name').fill('Alex Martin');
    await page.getByLabel('Email address').fill(`${faker.string.alphanumeric(16)}@example.com`);
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/dashboard\/organization$/u);
  });

  test('fits the full organization title on one line beside the sidebar toggle', async ({
    page,
  }) => {
    const header = page.locator('[data-slot="sidebar-header"]');
    const title = header.getByText('Organization', { exact: true });
    await expect(title).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    async function expectTitleToFit(width: number) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(
          async () =>
            await title.evaluate((element) => {
              const text = document.createRange();
              text.selectNodeContents(element);
              return {
                lines: text.getClientRects().length,
                clipped: element.scrollWidth > element.clientWidth,
              };
            }),
          { message: `Sidebar title at ${width}px` },
        )
        .toStrictEqual({ lines: 1, clipped: false });
      await expect(header.getByRole('button', { name: 'Toggle sidebar' })).toBeVisible();
    }

    await expectTitleToFit(1280);
    await expectTitleToFit(1536);
    await expectTitleToFit(1828);
    await expectTitleToFit(2000);
  });

  test('keeps the active page in sync across shortcuts, search and the sidebar', async ({
    page,
  }) => {
    const apps = page.getByRole('navigation', { name: 'All apps' });
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    const organization = apps.getByRole('button', { name: 'Organization' });
    await expect(organization).toHaveAttribute('aria-current', 'page');
    await expect(apps.getByRole('button', { name: /Dashboard|Churches|Users/u })).toHaveCount(0);
    const sections = sidebar.getByRole('list', { name: 'Organization' });
    await expect(sections.getByRole('link')).toHaveText([
      'Apps',
      'Churches',
      'Preferences',
      'Users',
    ]);
    await expect(sections.getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );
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
    await expect(organization).toHaveAttribute('aria-current', 'page');
    await page.reload();
    await expect(users).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page.getByRole('button', { name: 'Search workspace' }).click();
    const search = page.getByRole('searchbox');
    await search.fill('nowhere');
    await expect(page.getByText('No matching pages.')).toBeVisible();
    const landing = page
      .getByRole('dialog')
      .getByRole('button', { name: 'Organization · Preferences' });
    await search.fill('preferences');
    await expect(landing).toBeVisible();
    await search.fill('organization');
    await expect(landing).toBeVisible();
    await search.fill('church');
    await page.getByRole('dialog').getByRole('button', { name: 'Churches' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await expect(organization).toHaveAttribute('aria-current', 'page');
    await expect(sidebar.getByRole('link', { name: 'Churches' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page.goBack();
    await expect(search).toHaveValue('church');
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await organization.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an organization');
    await users.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Users');
    await expect(search).toHaveCount(0);
  });

  test('links app setup to Preferences before an organization is selected', async ({ page }) => {
    await page.getByRole('link', { name: 'Apps', exact: true }).click();
    await expect(page.getByText('Available', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Enable|Disable)/u })).toHaveCount(0);
    await page.getByText('Choose or create an organization in').getByRole('link').click();
    await expect(page.getByRole('heading', { name: 'Create an organization' })).toBeVisible();
  });

  test('restores workspace scroll and focus on Back with URL filters', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 360 });
    await page.goto('/dashboard/organization?filter=active');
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
    await page.getByRole('button', { name: 'All apps' }).click();
    await expect(page.getByRole('menuitem')).toHaveCount(1);
    await expect(page.getByRole('menuitem', { name: 'Organization' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Manage your account' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Manage your account');
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText('No new notifications.')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('combobox', { name: 'Change language' }).selectOption('fr');
    await expect(page).toHaveURL(/fr\/dashboard\/user-profile$/u);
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
