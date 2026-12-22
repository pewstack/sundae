import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';
import { createFirstOrganization, signUp } from './Onboarding';

test.describe('Onboarding', () => {
  test('guides a new owner from sign-up to the first church’s apps', async ({ page }) => {
    await signUp(page, { name: 'Alex', email: faker.internet.email() });
    await expect(page.getByRole('heading', { name: 'Create your organization' })).toBeVisible();
    await expect(page.getByText('Joining an existing organization?')).toBeVisible();
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    const surface = page.locator('[data-slot="surface"][data-palette]');
    await expect(surface).toHaveAttribute('data-palette', 'blue');
    await expect(page.getByRole('button', { name: 'Toggle sidebar' })).toHaveCount(0);

    const name = page.getByLabel('Organization name');
    const create = page.getByRole('button', { name: 'Create organization' });
    await create.click();
    await expect(name).toBeFocused();
    const suffix = faker.string.alphanumeric(8).toLowerCase();
    await name.fill(`Église du Lac ${suffix}`);
    await create.click();
    await expect(page.getByText('Step 2 of 2')).toBeVisible();
    await expect(surface).toHaveAttribute('data-palette', 'amber');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Add your first church' })).toBeVisible();
    await expect(page.getByLabel('Church name')).toHaveValue(`Église du Lac ${suffix}`);
    await page.getByLabel('Church name').fill('Churches');
    await page.getByRole('button', { name: 'Create church and choose apps' }).click();
    const organization = `/eglise-du-lac-${suffix}`;
    await expect(page).toHaveURL(new RegExp(`${organization}/churches/[^/]+$`, 'u'));
    await expect(page.getByRole('heading', { name: 'Apps', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Disable Counter' })).toBeVisible();
    // The church runs no app of its own, so its own landing explains that.
    const churchRoot = `${organization}/~churches`;
    await page.goto('/');
    await expect(page).toHaveURL(churchRoot);
    await expect(page.getByText('No apps enabled yet')).toBeVisible();
    await page.goto('/onboarding');
    await expect(page).toHaveURL(churchRoot);
  });

  test('lets an owner defer church setup and return to it explicitly', async ({ page }) => {
    await signUp(page, { name: 'Alex', email: faker.internet.email() });
    await createFirstOrganization(page);
    const home = page.url();
    await page.goto('/');
    await expect(page).toHaveURL(home);
    await page.goto('/onboarding');
    await expect(page.getByRole('heading', { name: 'Add your first church' })).toBeVisible();
  });

  test('preserves the localized setup link across sign-in', async ({ page }) => {
    await page.goto('/fr/onboarding');
    await expect(page).toHaveURL('/fr/sign-in?returnTo=%2Fonboarding');
  });

  test('fits localized setup on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await signUp(page, { name: 'Alex', email: faker.internet.email() });
    await page.getByRole('combobox', { name: 'Change language' }).click();
    await page.getByRole('option', { name: 'FR' }).click();
    await expect(page).toHaveURL('/fr/onboarding');
    await expect(page.getByRole('heading', { name: 'Créez votre organisation' })).toBeVisible();
    await page.getByLabel('Nom de l’organisation').fill(`Église ${faker.string.alpha(45)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole('button', { name: 'Créer l’organisation' }).click();
    await expect(
      page.getByRole('heading', { name: 'Ajoutez votre première église' }),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page).toHaveURL('/fr/sign-in');
  });
});
