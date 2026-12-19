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

    await expect(page).toHaveURL(/dashboard\/organization$/u);

    const organizationName = `Acme ${faker.string.alphanumeric(6)}`;

    // The roles section adds a second name field once an organization exists
    await page.getByLabel('Name', { exact: true }).fill(organizationName);
    const slug = `acme-${faker.string.alphanumeric(10).toLowerCase()}`;
    await page.getByLabel('Slug').fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();

    const organization = page.getByRole('listitem').filter({ hasText: organizationName });
    await expect(organization.getByText('Active', { exact: true })).toBeVisible();

    await page.getByLabel('Name', { exact: true }).fill(organizationName);
    await page.getByLabel('Slug').fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();
    await expect(page.getByLabel('Slug')).toHaveAccessibleDescription(
      'This slug is already in use.',
    );

    await expect(page.getByRole('button', { name: 'Send invitation' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page).toHaveURL(/dashboard\/users$/u);
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: `Members of ${organizationName}` }),
    ).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: owner })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(0);
    const email = page.getByLabel('Email address');
    const invite = page.getByRole('button', { name: 'Send invitation' });
    await email.fill(owner);
    await invite.click();
    await expect(email).toHaveAccessibleDescription('This person is already a member.');

    const guest = faker.internet.email();
    await email.fill(guest);
    await page.getByLabel('Role', { exact: true }).selectOption('member');
    await invite.click();

    await expect(page.getByText('Invitation sent.')).toBeVisible();
    await email.fill(guest);
    await invite.click();
    await expect(email).toHaveAccessibleDescription(
      'This person already has a pending invitation.',
    );
  });

  test('configures the default member role and adds a custom one', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name', { exact: true }).fill('Owner');
    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(/dashboard\/organization$/u);

    await page.getByLabel('Name', { exact: true }).fill(`Acme ${faker.string.alphanumeric(6)}`);
    await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
    await page.getByRole('button', { name: 'Create organization' }).click();

    const roleName = page.getByLabel('Role name');

    await expect(page.getByText('No roles to configure yet.')).toBeVisible();

    // `member` is built in, and configuring it is how a plain member gains
    // permissions, so it is written like any other role
    await roleName.fill('member');
    await page.getByRole('button', { name: 'Add role' }).click();

    const member = page
      .getByRole('listitem')
      .filter({ has: page.getByText('member', { exact: true }) });

    await expect(
      member.getByText('Members hold this role unless they are given another.'),
    ).toBeVisible();
    await expect(member.getByRole('button', { name: 'Delete role' })).toBeHidden();

    await roleName.fill('director');
    await page.getByRole('button', { name: 'Add role' }).click();

    const director = page
      .getByRole('listitem')
      .filter({ has: page.getByText('director', { exact: true }) });

    await director.getByRole('checkbox', { name: 'Write Church settings' }).check();
    await director.getByRole('button', { name: 'Save role' }).click();

    await expect(director.getByRole('button', { name: 'Delete role' })).toBeVisible();
  });
});
