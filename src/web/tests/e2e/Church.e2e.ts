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
  // The roles section adds a second name field once an organization exists
  await page.getByLabel('Name', { exact: true }).fill(`Acme ${faker.string.alphanumeric(6)}`);
  await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
  await page.getByRole('button', { name: 'Create organization' }).click();

  await expect(page.getByText('Active', { exact: true })).toBeVisible();
};

const openChurches = async (page: Page) => {
  await page.getByRole('link', { name: 'Churches' }).click();
  await expect(page).toHaveURL(/dashboard\/churches$/u);
};

const addChurch = async (page: Page, name: string) => {
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Slug').fill(faker.string.alphanumeric(10).toLowerCase());
  await page.getByRole('button', { name: 'Add church' }).click();

  const church = page.getByRole('listitem').filter({ hasText: name });
  await expect(church.getByText('Active', { exact: true })).toBeVisible();
};

// The deployment offers more than one switchable app, so the app list is
// addressed by the app each row names rather than by being the only row.
const appRow = (page: Page, app: string) => page.getByRole('listitem').filter({ hasText: app });

// Joining through the API keeps the browser session the invitation is
// accepted in, which is what the church pages are then read with.
const joinOrganization = async (options: {
  page: Page;
  ownerPage: Page;
  baseURL: string | undefined;
  role: string;
}) => {
  const origin = { Origin: options.baseURL ?? '' };
  // `faker` draws addresses from a small pool, and these tests run in parallel
  const email = `${faker.string.alphanumeric(16).toLowerCase()}@example.com`;

  await options.page.goto('/sign-up');
  await options.page.getByLabel('Name', { exact: true }).fill('Guest');
  await options.page.getByLabel('Email address').fill(email);
  await options.page.getByLabel('Password').fill('password123');
  await options.page.getByRole('button', { name: 'Sign up' }).click();
  await expect(options.page).toHaveURL(/dashboard$/u);

  const invite = await options.ownerPage.request.post('/api/auth/organization/invite-member', {
    headers: origin,
    data: { email, role: options.role },
  });

  expect(invite.ok()).toBe(true);
  const invitation = await invite.json();

  const accept = await options.page.request.post('/api/auth/organization/accept-invitation', {
    headers: origin,
    data: { invitationId: invitation.id },
  });

  expect(accept.ok()).toBe(true);

  await options.page.request.post('/api/auth/organization/set-active', {
    headers: origin,
    data: { organizationId: invitation.organizationId },
  });
};

test.describe('Church', () => {
  test('adds a church, which starts with the deployment apps running', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await page.getByRole('button', { name: 'Add church' }).click();
    await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
    await expect(page.getByLabel('Name', { exact: true })).toHaveAccessibleDescription(
      'Enter a name',
    );
    await expect(page.getByText('You do not belong to a church yet.')).toBeVisible();
    await addChurch(page, `Hillside ${faker.string.alphanumeric(6)}`);

    await expect(appRow(page, 'Counter').getByText('Running', { exact: true })).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(320);
  });

  test('switches an app off and on for the active church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, `Riverside ${faker.string.alphanumeric(6)}`);

    const counter = appRow(page, 'Counter');

    await counter.getByRole('button', { name: 'Disable' }).click();
    await expect(counter.getByText('Not running', { exact: true })).toBeVisible();

    await counter.getByRole('button', { name: 'Enable' }).click();
    await expect(counter.getByText('Running', { exact: true })).toBeVisible();
  });

  test('keeps one church app choice out of another church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    const first = `North ${faker.string.alphanumeric(6)}`;

    const counter = appRow(page, 'Counter');

    await addChurch(page, first);
    await counter.getByRole('button', { name: 'Disable' }).click();
    await expect(counter.getByText('Not running', { exact: true })).toBeVisible();

    await addChurch(page, `South ${faker.string.alphanumeric(6)}`);
    await expect(counter.getByText('Running', { exact: true })).toBeVisible();

    await page
      .getByRole('listitem')
      .filter({ hasText: first })
      .getByRole('button', { name: 'Switch to this church' })
      .click();

    await expect(counter.getByText('Not running', { exact: true })).toBeVisible();
  });

  test.describe('Reach from the organization', () => {
    test('lets an organization admin open a church they never joined', async ({
      browser,
      baseURL,
    }) => {
      const ownerContext = await browser.newContext();
      const ownerPage = await ownerContext.newPage();
      const church = `Lakeside ${faker.string.alphanumeric(6)}`;

      await signUpAndCreateOrganization(ownerPage);
      await openChurches(ownerPage);
      await addChurch(ownerPage, church);

      const adminContext = await browser.newContext();
      const adminPage = await adminContext.newPage();

      await joinOrganization({ page: adminPage, ownerPage, baseURL, role: 'admin' });
      await adminPage.goto('/dashboard/churches');

      await expect(adminPage.getByRole('listitem').filter({ hasText: church })).toHaveCount(1);

      await ownerContext.close();
      await adminContext.close();
    });

    test('keeps a church out of sight of a plain organization member', async ({
      browser,
      baseURL,
    }) => {
      const ownerContext = await browser.newContext();
      const ownerPage = await ownerContext.newPage();
      const church = `Eastgate ${faker.string.alphanumeric(6)}`;

      await signUpAndCreateOrganization(ownerPage);
      await openChurches(ownerPage);
      await addChurch(ownerPage, church);

      const memberContext = await browser.newContext();
      const memberPage = await memberContext.newPage();

      await joinOrganization({ page: memberPage, ownerPage, baseURL, role: 'member' });
      await memberPage.goto('/dashboard/churches');

      await expect(memberPage.getByText('You do not belong to a church yet.')).toBeVisible();
      await expect(memberPage.getByRole('listitem').filter({ hasText: church })).toHaveCount(0);

      await ownerContext.close();
      await memberContext.close();
    });
  });
});
