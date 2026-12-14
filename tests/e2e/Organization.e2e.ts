import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Organization', () => {
  test('signs up, creates an organization, and invites a member', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name').fill('Owner');
    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(/dashboard$/u);

    await page.getByRole('link', { name: 'Organization' }).click();
    await expect(page).toHaveURL(/dashboard\/organization$/u);

    const organizationName = `Acme ${faker.string.alphanumeric(6)}`;

    await page.getByLabel('Name').fill(organizationName);
    await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
    await page.getByRole('button', { name: 'Create organization' }).click();

    await expect(page.getByText(organizationName, { exact: true })).toBeVisible();
    await expect(page.getByText('Active', { exact: true })).toBeVisible();

    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Role').selectOption('member');
    await page.getByRole('button', { name: 'Send invitation' }).click();

    await expect(page.getByText('Invitation sent.')).toBeVisible();
  });
});
