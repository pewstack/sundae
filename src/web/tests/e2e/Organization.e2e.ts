import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Organization', () => {
  test('signs up, creates an organization, and invites a member', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name').fill('Owner');
    const owner = faker.internet.email();
    await page.getByLabel('Email address').fill(owner);
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(/dashboard$/u);

    await page.getByRole('link', { name: 'Organization' }).click();
    await expect(page).toHaveURL(/dashboard\/organization$/u);

    const organizationName = `Acme ${faker.string.alphanumeric(6)}`;

    await page.getByLabel('Name').fill(organizationName);
    const slug = `acme-${faker.string.alphanumeric(10).toLowerCase()}`;
    await page.getByLabel('Slug').fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();

    const organization = page.getByRole('listitem').filter({ hasText: organizationName });
    await expect(organization.getByText('Active', { exact: true })).toBeVisible();

    await page.getByLabel('Name').fill(organizationName);
    await page.getByLabel('Slug').fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();
    await expect(page.getByLabel('Slug')).toHaveAccessibleDescription(
      'This slug is already in use.',
    );

    const email = page.getByLabel('Email address');
    const invite = page.getByRole('button', { name: 'Send invitation' });
    await email.fill(owner);
    await invite.click();
    await expect(email).toHaveAccessibleDescription('This person is already a member.');

    const guest = faker.internet.email();
    await email.fill(guest);
    await page.getByLabel('Role').selectOption('member');
    await invite.click();

    await expect(page.getByText('Invitation sent.')).toBeVisible();
    await email.fill(guest);
    await invite.click();
    await expect(email).toHaveAccessibleDescription(
      'This person already has a pending invitation.',
    );
  });
});
