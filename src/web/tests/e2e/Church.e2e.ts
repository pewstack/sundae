import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const signUpAndCreateOrganization = async (page: Page) => {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Owner');
  await page.getByLabel('Email address').fill(faker.internet.email());
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign up' }).click();

  await expect(page).toHaveURL(/dashboard$/u);

  await page.getByRole('link', { name: 'Organization' }).click();
  await page.getByLabel('Name').fill(`Acme ${faker.string.alphanumeric(6)}`);
  await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
  await page.getByRole('button', { name: 'Create organization' }).click();

  await expect(page.getByText('Active', { exact: true })).toBeVisible();
};

const openChurches = async (page: Page) => {
  await page.getByRole('link', { name: 'Churches' }).click();
  await expect(page).toHaveURL(/dashboard\/churches$/u);
};

const addChurch = async (page: Page, name: string) => {
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Slug').fill(faker.string.alphanumeric(10).toLowerCase());
  await page.getByRole('button', { name: 'Add church' }).click();

  const church = page.getByRole('listitem').filter({ hasText: name });
  await expect(church.getByText('Active', { exact: true })).toBeVisible();
};

test.describe('Church', () => {
  test('adds a church, which starts with the deployment apps running', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await page.getByRole('button', { name: 'Add church' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveAccessibleDescription('Enter a name');
    await expect(page.getByText('You do not belong to a church yet.')).toBeVisible();
    await addChurch(page, `Hillside ${faker.string.alphanumeric(6)}`);

    await expect(page.getByText('Running', { exact: true })).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(320);
  });

  test('switches an app off and on for the active church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, `Riverside ${faker.string.alphanumeric(6)}`);

    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Enable' }).click();
    await expect(page.getByText('Running', { exact: true })).toBeVisible();
  });

  test('keeps one church app choice out of another church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    const first = `North ${faker.string.alphanumeric(6)}`;

    await addChurch(page, first);
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await addChurch(page, `South ${faker.string.alphanumeric(6)}`);
    await expect(page.getByText('Running', { exact: true })).toBeVisible();

    await page
      .getByRole('listitem')
      .filter({ hasText: first })
      .getByRole('button', { name: 'Switch to this church' })
      .click();

    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
  });
});
