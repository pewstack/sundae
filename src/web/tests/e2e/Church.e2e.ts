import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const createOrganization = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'Create an organization' })).toBeVisible();
  const name = `Acme ${faker.string.alphanumeric(6)}`;
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
  await page.getByRole('button', { name: 'Create organization' }).click();

  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row.getByText('Active', { exact: true })).toBeVisible();
  return name;
};

const signUpAndCreateOrganization = async (page: Page) => {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Owner');
  await page.getByLabel('Email address').fill(faker.internet.email());
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign up' }).click();

  await expect(page).toHaveURL(/dashboard\/organization$/u);

  return await createOrganization(page);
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
  await expect(options.page).toHaveURL(/dashboard\/organization$/u);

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

  test('confirms unsaved edits before switching churches in the mobile header', async ({
    page,
  }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
    await addChurch(page, 'South');
    const active = page.getByRole('button', { name: 'Church — South' });
    await expect(active).toBeVisible();
    await page.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    const pinned = page.getByRole('list', { name: 'Pinned' });
    await expect(pinned.getByRole('link', { name: 'Users' })).toBeVisible();

    await page.setViewportSize({ width: 320, height: 720 });
    const name = page.getByLabel('Name', { exact: true });
    await name.fill('Unfinished draft');
    await active.click();
    await page.getByRole('menuitemradio', { name: 'North' }).click();
    await page.getByRole('button', { name: 'Stay here' }).click();
    await expect(name).toHaveValue('Unfinished draft');
    await expect(active).toBeVisible();
    await name.clear();

    const permission = page.getByRole('checkbox', { name: 'Read Church settings' });
    await permission.check();
    await active.click();
    await page.getByRole('menuitemradio', { name: 'North' }).click();
    await page.getByRole('button', { name: 'Discard and switch' }).click();
    await expect(page.getByRole('button', { name: 'Church — North' })).toBeVisible();
    await expect(permission).not.toBeChecked();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
    const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
    await expect(drawer.getByRole('button', { name: 'Church — North' })).toBeVisible();
    await expect(pinned.getByRole('link')).toHaveCount(0);
    await drawer.getByRole('link', { name: 'General' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your organizations');
    await expect(page.getByRole('button', { name: 'Church — North' })).toBeVisible();
  });

  test('switches both church and organization when church names match', async ({ page }) => {
    const first = await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'Central');
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'General' }).click();
    const second = await createOrganization(page);
    await openChurches(page);
    await addChurch(page, 'Central');
    const north = page.getByRole('button', { name: 'Switch to this church North' });
    await expect(north).toHaveCount(0);
    const trigger = page.getByRole('button', { name: 'Church — Central' });
    await expect(trigger).toHaveAccessibleName(`Church — Central · ${second}`);
    await trigger.click();
    const firstGroup = page.getByRole('group', { name: first });
    const secondGroup = page.getByRole('group', { name: second });
    await expect(firstGroup.getByRole('menuitemradio')).toHaveText(['North', 'Central']);
    await expect(secondGroup.getByRole('menuitemradio', { name: 'Central' })).toBeChecked();
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveCount(0);
    await firstGroup.getByRole('menuitemradio', { name: 'Central' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
    await expect(north).toBeVisible();

    await page.reload();
    await expect(trigger).toHaveAccessibleName(`Church — Central · ${first}`);
    await trigger.click();
    await expect(firstGroup.getByRole('menuitemradio', { name: 'Central' })).toBeChecked();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'General' }).click();
    const active = page
      .getByRole('listitem')
      .filter({ has: page.getByText('Active', { exact: true }) });
    await expect(active).toContainText(first);
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page.getByRole('heading', { name: `Members of ${first}` })).toBeVisible();

    await page.setViewportSize({ width: 320, height: 720 });
    await trigger.click();
    await secondGroup.getByRole('menuitemradio', { name: 'Central' }).click();
    await expect(page.getByRole('heading', { name: `Members of ${second}` })).toBeVisible();
    await expect(trigger).toHaveAccessibleName(`Church — Central · ${second}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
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
      const cleared = await adminPage.request.post('/api/auth/organization/set-active', {
        headers: { Origin: baseURL ?? '' },
        data: { organizationId: null },
      });
      expect(cleared.ok()).toBe(true);
      await adminPage.goto('/dashboard/churches');
      await adminPage.getByRole('button', { name: 'Choose a church' }).click();
      await adminPage.getByRole('menuitemradio', { name: church }).click();
      await expect(adminPage.getByRole('button', { name: `Church — ${church}` })).toBeVisible();
      await expect(adminPage.getByRole('listitem').filter({ hasText: church })).toHaveCount(1);

      await ownerContext.close();
      await adminContext.close();
    });

    test('rejects a church switch after revoked access in another organization', async ({
      browser,
      page,
      baseURL,
    }) => {
      await signUpAndCreateOrganization(page);
      await openChurches(page);
      await addChurch(page, 'Visiting church');
      const guest = await browser.newPage();
      await joinOrganization({ page: guest, ownerPage: page, baseURL, role: 'admin' });
      await guest.goto('/dashboard/organization');
      const home = await createOrganization(guest);
      await openChurches(guest);
      await addChurch(guest, 'Home church');

      const header = guest.getByRole('button', { name: 'Church — Home church' });
      await header.click();
      const visiting = guest.getByRole('menuitemradio', { name: 'Visiting church' });
      await expect(visiting).toBeVisible();

      await page.goto('/dashboard/users');
      const member = page.getByRole('listitem').filter({ hasText: 'Guest' });
      await member.getByRole('button', { name: 'Remove' }).click();
      await expect(member).toHaveCount(0);
      await visiting.click();
      await expect(
        guest.getByRole('alertdialog', { name: 'Could not switch churches' }),
      ).toBeVisible();
      await guest.reload();
      await header.click();
      await expect(visiting).toHaveCount(0);
      await guest.keyboard.press('Escape');
      await guest.getByRole('link', { name: 'General' }).click();
      await expect(
        guest.getByRole('listitem').filter({ hasText: home }).getByText('Active'),
      ).toBeVisible();
      await guest.close();
    });

    test('separates viewing users from inviting and removing them', async ({
      browser,
      page,
      baseURL,
    }) => {
      await signUpAndCreateOrganization(page);
      const role = await page.request.post('/api/auth/organization/create-role', {
        headers: { Origin: baseURL ?? '' },
        data: { role: 'reader', permission: { 'organizations.members': ['read'] } },
      });
      expect(role.ok()).toBe(true);

      const reader = await browser.newPage();
      await joinOrganization({ page: reader, ownerPage: page, baseURL, role: 'reader' });
      await reader.goto('/dashboard/organization');
      await reader.getByRole('link', { name: 'Users' }).click();
      await expect(reader.getByText('Guest', { exact: true })).toBeVisible();
      await expect(reader.getByRole('button', { name: 'Send invitation' })).toHaveCount(0);
      await expect(reader.getByRole('button', { name: 'Remove' })).toHaveCount(0);

      await page.goto('/dashboard/users');
      await page.setViewportSize({ width: 320, height: 720 });
      const guest = page.getByRole('listitem').filter({ hasText: 'Guest' });
      await expect(guest).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      await guest.getByRole('button', { name: 'Remove' }).click();
      await expect(guest).toHaveCount(0);
      await reader.close();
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
      await expect(memberPage.getByRole('link', { name: 'Users' })).toHaveCount(0);
      await expect(memberPage.getByRole('button', { name: 'Add church' })).toHaveCount(0);
      await expect(memberPage.getByRole('button', { name: 'Choose a church' })).toHaveCount(0);
      await memberPage.getByRole('button', { name: 'Search workspace' }).click();
      await memberPage.getByRole('searchbox').fill('users');
      await expect(memberPage.getByText('No matching pages.')).toBeVisible();
      await memberPage.goto('/dashboard/users');
      await expect(memberPage).toHaveURL(/dashboard\/organization$/u);
      await expect(memberPage.getByRole('heading', { name: 'Your organizations' })).toBeVisible();

      await ownerContext.close();
      await memberContext.close();
    });
  });
});
