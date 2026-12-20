import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const createOrganization = async (page: Page) => {
  const name = `Acme ${faker.string.alphanumeric(6)}`;
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create organization' }).click();

  await expect(page.getByLabel('Organization name', { exact: true })).toHaveValue(name);
  return name;
};

const signUpAndCreateOrganization = async (page: Page, email = faker.internet.email()) => {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Owner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign up' }).click();

  await expect(page).toHaveURL('/organization');

  return await createOrganization(page);
};

const openChurches = async (page: Page) => {
  await page.getByRole('link', { name: 'Churches' }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+(?:\/[a-z0-9-]+)?\/churches$/u);
};

const openDetails = async (page: Page, name: string) => {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/[a-z0-9-]+\/churches\/[^/]+$/u);
};

const addChurch = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Add a church' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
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
  await expect(options.page).toHaveURL('/organization');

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
  test('keeps two tabs independent and restores the last selection after sign-in', async ({
    page,
    browser,
  }) => {
    const email = faker.internet.email();
    await signUpAndCreateOrganization(page, email);
    await openChurches(page);
    await addChurch(page, 'North');
    const north = page.url().replace(/\/churches$/u, '');
    await addChurch(page, 'South');
    await openDetails(page, 'South');
    const southDetails = page.url();

    const other = await page.context().newPage();
    await other.goto(southDetails);
    await other.getByRole('button', { name: 'Church — South' }).click();
    await other.getByRole('menuitemradio', { name: 'North' }).click();
    await expect(other).toHaveURL(`${north}/churches`);
    await openDetails(other, 'North');
    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(southDetails);
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await other.reload();
    await expect(other.getByRole('button', { name: 'Disable Counter' })).toBeVisible();

    const fresh = await browser.newPage();
    await fresh.goto(`${southDetails}?filter=active`);
    await fresh.getByLabel('Email address').fill(email);
    await fresh.getByLabel('Password').fill('password123');
    await fresh.getByRole('button', { name: 'Sign in' }).click();
    await expect(fresh).toHaveURL(`${southDetails}?filter=active`);
    await expect(fresh.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await fresh.goto('/');
    await expect(fresh).toHaveURL(north);
    await expect(fresh.getByRole('button', { name: 'Church — North' })).toBeVisible();
    await fresh.close();
  });

  test('creates a church in the organization shown in the original tab', async ({ page }) => {
    const first = await signUpAndCreateOrganization(page);
    const firstRoot = page.url();
    await openChurches(page);

    const other = await page.context().newPage();
    await other.goto(firstRoot);
    await other.getByRole('button', { name: 'Create an organization' }).click();
    const second = await createOrganization(other);
    await addChurch(page, 'Original church');
    await expect(page.getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'href',
      new RegExp(`^${new URL(firstRoot).pathname}/`, 'u'),
    );
    await other.reload();
    await expect(
      other.getByRole('button', { name: `Switch organization — ${second}` }),
    ).toBeVisible();
    await openChurches(other);
    await expect(other.getByText('You do not belong to a church yet.')).toBeVisible();
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page.getByRole('heading', { name: `Members of ${first}` })).toBeVisible();
  });

  test('keeps the church and pins scoped when its name matches a section', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    const original = page.url();
    await openChurches(page);
    await addChurch(page, 'Users');
    await expect(page).toHaveURL(`${original}/~users/churches`);
    await page.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Preferences' }).click();
    await expect(page).toHaveURL(`${original}/~users`);
    await page.goto('/');
    await expect(page).toHaveURL(`${original}/~users`);
    await expect(page.getByRole('banner').getByText('Users', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Church —/u })).toHaveCount(0);
    const pinned = page.getByRole('list', { name: 'Pinned' });
    await expect(pinned.getByRole('link', { name: 'Users' })).toHaveAttribute(
      'href',
      `${new URL(original).pathname}/~users/users`,
    );
  });

  test('adds a church, which starts with the deployment apps running', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your churches');
    await expect(page.getByText('You do not belong to a church yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Add a church' }).click();
    await page.getByRole('button', { name: 'Add church' }).click();
    await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
    await expect(page.getByLabel('Name', { exact: true })).toHaveAccessibleDescription(
      'Enter a name',
    );
    await page.getByRole('button', { name: 'Cancel' }).click();
    const name = `Hillside ${faker.string.alphanumeric(6)}`;
    await addChurch(page, name);
    await expect(page.getByText('1 member', { exact: true })).toBeVisible();
    await expect(page.getByText('Running', { exact: true })).toHaveCount(0);
    await openDetails(page, name);

    await expect(page.getByText('Running', { exact: true })).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(320);
  });

  test('switches an app off and on for the active church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    const name = `Riverside ${faker.string.alphanumeric(6)}`;
    await addChurch(page, name);
    await openDetails(page, name);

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
    await openDetails(page, first);
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Back to churches' }).click();
    const second = `South ${faker.string.alphanumeric(6)}`;
    await addChurch(page, second);
    await openDetails(page, second);
    await expect(page.getByText('Running', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Back to churches' }).click();
    await openDetails(page, first);
    await expect(page.getByRole('button', { name: `Church — ${second}` })).toBeVisible();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Back to churches' }).click();
    await page
      .getByRole('listitem')
      .filter({ hasText: first })
      .getByRole('button', { name: 'Switch to this church' })
      .click();
    await expect(page.getByRole('button', { name: `Church — ${first}` })).toBeVisible();
    await openDetails(page, first);
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
  });

  test('confirms unsaved edits before switching churches in the mobile header', async ({
    page,
  }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');
    await openDetails(page, 'North');
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Back to churches' }).click();
    await addChurch(page, 'South');
    await openDetails(page, 'South');
    const active = page.getByRole('button', { name: 'Church — South' });
    await expect(active).toBeVisible();
    await page.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    const pinned = page.getByRole('list', { name: 'Pinned' });
    await expect(pinned.getByRole('link', { name: 'Users' })).toBeVisible();

    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('tab', { name: 'Add role' }).click();
    const name = page.getByLabel('Role name', { exact: true });
    await name.fill('Unfinished draft');
    await active.click();
    await page.getByRole('menuitemradio', { name: 'North' }).click();
    await page.getByRole('button', { name: 'Stay here' }).click();
    await expect(name).toHaveValue('Unfinished draft');
    await expect(active).toBeVisible();
    await name.clear();
    await page.getByRole('tab', { name: 'Member' }).click();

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
    await drawer.getByRole('link', { name: 'Preferences' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Preferences');
    await expect(page.getByRole('button', { name: 'Church — North' })).toBeVisible();
  });

  test('switches both church and organization when church names match', async ({ page }) => {
    const first = await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'Central');
    await openDetails(page, 'Central');
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Preferences' }).click();
    await page.getByRole('button', { name: 'Create an organization' }).click();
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
    await expect(north).toBeVisible();
    await openDetails(page, 'Central');
    await expect(page.getByText('Not running', { exact: true })).toBeVisible();

    await page.reload();
    await expect(trigger).toHaveAccessibleName(`Church — Central · ${first}`);
    await trigger.click();
    await expect(firstGroup.getByRole('menuitemradio', { name: 'Central' })).toBeChecked();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Preferences' }).click();
    await expect(
      page.getByRole('button', { name: `Switch organization — ${first}` }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page.getByRole('heading', { name: `Members of ${first}` })).toBeVisible();
    await page.getByLabel('Filter by church').selectOption({ label: 'North' });
    await expect(page.getByRole('row').filter({ hasText: 'Owner' })).toContainText('All churches');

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
    test('opens the only accessible church for an admin and respects organization links', async ({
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
      const churchRoot = ownerPage.url().replace(/\/churches$/u, '');
      const organizationRoot = churchRoot.slice(0, churchRoot.lastIndexOf('/'));
      await adminPage.goto('/');
      await expect(adminPage).toHaveURL(churchRoot);
      await expect(adminPage.getByRole('banner').getByText(church, { exact: true })).toBeVisible();
      await expect(
        adminPage.getByRole('button', { name: /Church —|Choose a church|Switch organization/u }),
      ).toHaveCount(0);
      await expect(adminPage.getByLabel('Organization name', { exact: true })).toBeVisible();

      await adminPage.goto(`${organizationRoot}/users`);
      await expect(adminPage).toHaveURL(`${organizationRoot}/users`);
      await adminPage.getByRole('button', { name: `Open ${church}` }).click();
      await expect(adminPage).toHaveURL(`${churchRoot}/users`);
      await adminPage.setViewportSize({ width: 320, height: 720 });
      await expect(
        adminPage.locator('[data-slot="workspace-context"]').getByText(church),
      ).toBeVisible();
      await adminPage.getByRole('button', { name: 'Toggle sidebar' }).click();
      await expect(adminPage.getByRole('dialog').getByText(church, { exact: true })).toBeVisible();

      await ownerContext.close();
      await adminContext.close();
    });

    test('asks for a church when a second becomes available and restores an explicit choice', async ({
      browser,
      page,
      baseURL,
    }) => {
      await signUpAndCreateOrganization(page);
      const organization = page.url();
      await openChurches(page);
      await addChurch(page, 'North');
      const north = page.url().replace(/\/churches$/u, '');
      const admin = await browser.newPage();
      await joinOrganization({ page: admin, ownerPage: page, baseURL, role: 'admin' });
      await admin.goto('/');
      await expect(admin).toHaveURL(north);

      await addChurch(page, 'South');
      await admin.goto('/');
      await expect(admin).toHaveURL(`${organization}/churches`);
      await expect(admin.getByRole('button', { name: 'Choose a church' })).toBeVisible();
      await admin.getByRole('button', { name: 'Switch to this church North' }).click();
      await expect(admin).toHaveURL(`${north}/churches`);
      await admin.goto('/');
      await expect(admin).toHaveURL(north);
      await admin.close();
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
      await guest.goto('/organization');
      await guest.getByRole('button', { name: 'Create an organization' }).click();
      const home = await createOrganization(guest);
      await openChurches(guest);
      await addChurch(guest, 'Home church');

      const header = guest.getByRole('button', { name: 'Church — Home church' });
      await header.click();
      const visiting = guest.getByRole('menuitemradio', { name: 'Visiting church' });
      await expect(visiting).toBeVisible();

      await page.goto('/users');
      const member = page.getByRole('row').filter({ hasText: 'Guest' });
      await member.getByRole('button').click();
      await page.getByRole('button', { name: 'Remove' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remove user' }).click();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(member).toHaveCount(0);
      await visiting.click();
      await expect(
        guest.getByRole('alertdialog', { name: 'Could not switch churches' }),
      ).toBeVisible();
      await guest.reload();
      await expect(guest.getByRole('banner').getByText('Home church')).toBeVisible();
      await expect(header).toHaveCount(0);
      await guest.getByRole('link', { name: 'Preferences' }).click();
      await expect(guest.getByLabel('Organization name', { exact: true })).toHaveValue(home);
      await expect(guest.getByRole('button', { name: /Switch organization/u })).toHaveCount(0);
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
      await reader.goto('/organization');
      await reader.getByRole('link', { name: 'Users' }).click();
      await expect(reader.getByText('Guest', { exact: true })).toBeVisible();
      await expect(reader.getByRole('tab', { name: 'Invitations' })).toHaveCount(0);
      await expect(reader.getByRole('tab', { name: 'Add member' })).toHaveCount(0);
      await reader.getByRole('row').filter({ hasText: 'Owner' }).getByRole('button').click();
      await expect(reader.getByRole('button', { name: 'Change role' })).toHaveCount(0);
      await expect(reader.getByRole('button', { name: 'Remove' })).toHaveCount(0);

      await page.goto('/users');
      await page.setViewportSize({ width: 320, height: 720 });
      const guest = page.getByRole('row').filter({ hasText: 'Guest' });
      await expect(guest).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      await guest.getByRole('button').click();
      await page.getByRole('button', { name: 'Remove' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByRole('heading', { name: 'Guest', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Remove' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remove user' }).click();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(guest).toHaveCount(0);
      await reader.close();
    });

    test('changes church assignments and organization roles from a user profile', async ({
      browser,
      page,
      baseURL,
    }) => {
      await signUpAndCreateOrganization(page);
      await openChurches(page);
      await addChurch(page, 'Other church');
      await addChurch(page, 'Riverside');
      const path = await page
        .getByRole('link', { name: 'Riverside', exact: true })
        .getAttribute('href');
      if (!path) {
        throw new Error('Missing church path');
      }
      const guest = await browser.newPage();
      await joinOrganization({ page: guest, ownerPage: page, baseURL, role: 'member' });
      await guest.goto(path);
      await expect(guest).toHaveURL(
        /^https?:\/\/[^/]+\/acme-[a-z0-9]+(?:\/[a-z0-9-]+)?\/churches$/u,
      );
      await page.getByRole('link', { name: 'Users' }).click();
      const filter = page.getByLabel('Filter by church');
      const guestRow = page.getByRole('row').filter({ hasText: 'Guest' });
      await expect(guestRow).toBeVisible();
      await filter.selectOption({ label: 'Riverside' });
      await expect(guestRow).toHaveCount(0);
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await guestRow.getByRole('button').click();
      const membership = page.getByRole('switch', { name: 'Riverside' });
      await membership.click();
      await expect(membership).toBeChecked();
      await guest.goto(path);
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Riverside');
      await expect(guest.getByText('Running', { exact: true })).toBeVisible();
      await expect(guest.getByRole('button', { name: /^(Enable|Disable)/u })).toHaveCount(0);
      await guest.goto('/');
      const root = path.slice(0, path.lastIndexOf('/churches/'));
      await expect(guest).toHaveURL(root);
      await expect(
        guest.getByRole('button', { name: /Switch organization|Church —|Choose a church/u }),
      ).toHaveCount(0);
      await guest.goto('/churches');
      await expect(guest).toHaveURL(`${root}/churches`);
      await expect(
        guest
          .getByRole('listitem')
          .filter({ hasText: 'Riverside' })
          .getByText('Active', { exact: true }),
      ).toBeVisible();
      await expect(guest.getByText('Other church')).toHaveCount(0);
      await guest.goto(path);
      await membership.click();
      await expect(membership).not.toBeChecked();
      await guest.reload();
      await expect(guest).toHaveURL(
        /^https?:\/\/[^/]+\/acme-[a-z0-9]+(?:\/[a-z0-9-]+)?\/churches$/u,
      );
      await guest.goto('/');
      await expect(guest).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+$/u);
      await expect(guest.getByRole('banner').getByText('Riverside')).toHaveCount(0);
      await page.getByRole('button', { name: 'Change role' }).click();
      await page.getByRole('radio', { name: 'Admin' }).click();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(
        page.getByText('This role includes access to every church in the organization.'),
      ).toBeVisible();
      await guest.goto(path);
      await expect(guest.getByRole('button', { name: 'Disable' })).toBeVisible();
      await page.getByRole('button', { name: 'Back to users' }).click();
      await filter.selectOption({ label: 'Riverside' });
      await expect(guestRow).toContainText('All churches');
      await guest.close();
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
      await memberPage.goto('/churches');

      await expect(memberPage.getByText('You do not belong to a church yet.')).toBeVisible();
      await expect(memberPage.getByRole('listitem').filter({ hasText: church })).toHaveCount(0);
      await expect(memberPage.getByRole('link', { name: 'Users' })).toHaveCount(0);
      await expect(memberPage.getByRole('button', { name: 'Add a church' })).toHaveCount(0);
      await expect(memberPage.getByRole('button', { name: 'Choose a church' })).toHaveCount(0);
      await memberPage.getByRole('button', { name: 'Search workspace' }).click();
      await memberPage.getByRole('searchbox').fill('users');
      await expect(memberPage.getByText('No matching pages.')).toBeVisible();
      await memberPage.goto('/users');
      await expect(memberPage).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+$/u);
      await expect(
        memberPage.getByRole('heading', { name: 'Preferences', exact: true }),
      ).toBeVisible();

      await ownerContext.close();
      await memberContext.close();
    });
  });
});
