import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import {
  addChurch,
  createOrganization,
  joinOrganization,
  openChurches,
  signUpAndCreateOrganization,
} from './ChurchSetup';

// A church is managed from its organization, so its URL names no other church.
const openDetails = async (page: Page, name: string) => {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/churches\/[^/]+$/u);
};

// The church's own settings: where its apps and other sections are managed.
const churchSettings = (organization: string) =>
  new RegExp(`${new URL(organization).pathname}/churches/[^/]+$`, 'u');

// A church with no workspace app of its own lands on its bare slug instead.
const churchLanding = (organization: string) =>
  new RegExp(`${new URL(organization).pathname}/[^/]+$`, 'u');

const switchChurch = async (page: Page, name: string) => {
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill(name);
  return page.getByRole('dialog').getByRole('option', { name });
};

test.describe('Church', () => {
  test('keeps two tabs independent and restores the last selection after sign-in', async ({
    page,
    browser,
  }) => {
    const email = faker.internet.email();
    await signUpAndCreateOrganization(page, email);
    const organization = page.url();
    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'South');
    await openDetails(page, 'South');
    const southDetails = page.url();
    // Managing one church offers that church's own sections, not the rest of settings.
    const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(sidebar.getByRole('link', { name: 'Preferences' })).toHaveCount(1);
    await expect(sidebar.getByRole('link', { name: 'Users' })).toHaveCount(1);
    await expect(sidebar.getByRole('button', { name: 'Edit pins' })).toHaveCount(0);

    // The URL names the church, so a second tab can hold a different one.
    const other = await page.context().newPage();
    await other.goto(southDetails);
    await other.getByRole('link', { name: 'Back to churches' }).click();
    await openDetails(other, 'North');
    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(southDetails);
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await other.reload();
    await expect(other.getByRole('button', { name: 'Disable Counter' })).toBeVisible();
    await other.getByRole('link', { name: 'Back to churches' }).click();
    await other
      .getByRole('listitem')
      .filter({ hasText: 'North' })
      .getByRole('button', { name: 'Switch to this church' })
      .click();
    await expect(other).toHaveURL(`${organization}/churches`);

    const fresh = await browser.newPage();
    await fresh.goto(`${southDetails}?filter=active`);
    await fresh.getByLabel('Email address').fill(email);
    await fresh.getByLabel('Password').fill('password123');
    await fresh.getByRole('button', { name: 'Sign in' }).click();
    await expect(fresh).toHaveURL(`${southDetails}?filter=active`);
    await expect(fresh.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    // The explicit switch in the other tab is the selection to restore.
    await fresh.goto('/');
    await expect(fresh).toHaveURL(churchLanding(organization));
    await expect(fresh.getByText('No apps enabled yet')).toBeVisible();
    await fresh.close();
  });

  test('creates a church in the organization shown in the original tab', async ({ page }) => {
    const first = await signUpAndCreateOrganization(page);
    const firstRoot = page.url();
    await openChurches(page);

    const other = await page.context().newPage();
    await other.goto(firstRoot);
    const second = await createOrganization(other);
    await addChurch(page, 'Original church');
    await expect(page.getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'href',
      new URL(firstRoot).pathname,
    );
    await other.reload();
    await other.getByRole('button', { name: 'Account menu' }).click();
    await expect(
      other.getByRole('button', { name: `Switch organization — ${second}` }),
    ).toBeVisible();
    await other.keyboard.press('Escape');
    await openChurches(other);
    await expect(other.getByText('You do not belong to a church yet.')).toBeVisible();
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page.getByRole('heading', { name: `Members of ${first}` })).toBeVisible();
  });

  test('keeps a church with a section’s name off the section’s URL', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    const organization = page.url();
    const root = new URL(organization).pathname;
    await openChurches(page);
    await addChurch(page, 'Users');
    await expect(page).toHaveURL(`${organization}/churches`);
    await page.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    await page.keyboard.press('Escape');
    const pinned = page.getByRole('list', { name: 'Pinned' });
    await expect(pinned.getByRole('link', { name: 'Users' })).toHaveAttribute(
      'href',
      `${root}/users`,
    );
    await page.getByRole('link', { name: 'Preferences' }).click();
    await expect(page).toHaveURL(organization);
    await expect(page.getByRole('button', { name: /Church —/u })).toHaveCount(0);

    // The church keeps its escaped slug, so it cannot claim the directory.
    await page.goto(`${root}/~users`);
    await expect(page).toHaveURL(`${root}/~users`);
    await expect(page.getByText('No apps enabled yet')).toBeVisible();
    await page.goto(`${root}/users`);
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('starts a new church with Songs available for opt-in', async ({ page }) => {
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
    await expect(page.getByRole('button', { name: 'Disable Counter' })).toBeVisible();
    const details = page.url();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(320);

    // Switching an app on is what gives the church a workspace of its own.
    await page.getByRole('button', { name: 'Enable Songs' }).click();
    await expect(page.getByRole('button', { name: 'Disable Songs' })).toBeVisible();
    await page.goto('/');
    await expect(page).toHaveURL(/\/songs$/u);
    const library = page.url();
    await page.goto(details);
    await page.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(page.getByRole('button', { name: 'Enable Songs' })).toBeVisible();
    const denied = await page.request.get(library);
    expect(denied.status()).toBe(404);
  });

  test('copies the organization time zone on creation and saves changes per church', async ({
    page,
  }) => {
    await signUpAndCreateOrganization(page);
    await page.getByLabel('Time zone').click();
    await page.getByRole('option', { name: 'Europe/Paris' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();

    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'South');
    await openDetails(page, 'North');
    const zone = page.getByRole('combobox', { name: 'Church time zone' });
    const save = page.getByRole('button', { name: 'Save time zone' });
    await expect(zone).toHaveValue('Europe/Paris');
    await expect(save).toBeDisabled();
    await zone.selectOption('America/New_York');
    await save.click();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(zone).toHaveValue('America/New_York');
    await page.screenshot({
      path: test.info().outputPath('church-time-zone.png'),
      animations: 'disabled',
    });

    await page.getByRole('link', { name: 'Back to churches' }).click();
    await openDetails(page, 'South');
    await expect(zone).toHaveValue('Europe/Paris');
  });

  test('switches an app off and on for the active church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    const name = `Riverside ${faker.string.alphanumeric(6)}`;
    await addChurch(page, name);
    await openDetails(page, name);

    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();

    await page.getByRole('button', { name: 'Enable Counter' }).click();
    await expect(page.getByText('Running', { exact: true })).toBeVisible();
  });

  test('keeps one church app choice out of another church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);

    const first = `North ${faker.string.alphanumeric(6)}`;

    await addChurch(page, first);
    await openDetails(page, first);
    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();

    await page.getByRole('link', { name: 'Back to churches' }).click();
    const second = `South ${faker.string.alphanumeric(6)}`;
    await addChurch(page, second);
    await openDetails(page, second);
    await expect(page.getByText('Running', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Back to churches' }).click();
    // The URL names the church, so the active one does not change what is shown.
    await openDetails(page, first);
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to churches' }).click();
    const entry = page.getByRole('listitem').filter({ hasText: first });
    await entry.getByRole('button', { name: 'Switch to this church' }).click();
    await expect(entry.getByText('Active', { exact: true })).toBeVisible();
    await openDetails(page, first);
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
  });

  test('confirms unsaved edits before switching churches from the palette', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    const organization = page.url();
    await openChurches(page);
    await addChurch(page, 'North');
    await openDetails(page, 'North');
    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to churches' }).click();
    await addChurch(page, 'South');

    // Pins live in the general settings area, not a specific church's own.
    await page.getByRole('button', { name: 'Edit pins' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Users' }).click();
    await page.keyboard.press('Escape');
    const pinned = page.getByRole('list', { name: 'Pinned' });
    await expect(pinned.getByRole('link', { name: 'Users' })).toBeVisible();

    await openDetails(page, 'South');
    await page.getByRole('link', { name: 'Roles & permissions' }).click();
    await expect(page).toHaveURL(/\/permissions$/u);
    const south = page.url();

    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('tab', { name: 'Add role' }).click();
    const name = page.getByLabel('Role name', { exact: true });
    await name.fill('Unfinished draft');
    const north = await switchChurch(page, 'North');
    await north.click();
    await page.getByRole('button', { name: 'Stay here' }).click();
    await expect(name).toHaveValue('Unfinished draft');
    await expect(page).toHaveURL(south);
    await name.clear();
    await page.getByRole('tab', { name: 'Member' }).click();

    await page.getByRole('button', { name: /^Churches /u }).click();
    const permission = page.getByRole('checkbox', { name: 'Read Church settings' });
    await permission.check();
    const again = await switchChurch(page, 'North');
    await again.click();
    await page.getByRole('button', { name: 'Discard and switch' }).click();
    // The page names the church it edits, so a switch leaves it where it was.
    await expect(page).toHaveURL(south);
    await page.getByRole('button', { name: /^Churches /u }).click();
    await expect(permission).not.toBeChecked();
    // Roles & permissions carries no breadcrumb of its own back to the list.
    await page.goto(`${organization}/churches`);
    await expect(
      page.getByRole('listitem').filter({ hasText: 'North' }).getByText('Active', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
    const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
    // Settings span every church, so their pins survive the switch.
    await expect(
      drawer.getByRole('list', { name: 'Pinned' }).getByRole('link', { name: 'Users' }),
    ).toBeVisible();
    await drawer.getByRole('link', { name: 'Preferences' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Preferences');
    await expect(page).toHaveURL(organization);
  });

  test('switches both church and organization when church names match', async ({ page }) => {
    const first = await signUpAndCreateOrganization(page);
    const origin = page.url();
    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'Central');
    await openDetails(page, 'Central');
    await page.getByRole('button', { name: 'Disable Counter' }).click();
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();

    await page.getByRole('link', { name: 'Preferences' }).click();
    const second = await createOrganization(page);
    await openChurches(page);
    await addChurch(page, 'Central');
    const home = page.url().replace(/\/churches$/u, '');
    await expect(page.getByRole('button', { name: 'Switch to this church North' })).toHaveCount(0);

    // Two churches share a name, so the palette names their organizations too.
    const central = await switchChurch(page, 'Central');
    await expect(central).toHaveText(`Central · ${first}`);
    await central.click();
    // Choosing a church elsewhere moves the whole workspace to its organization.
    await expect(page).toHaveURL(churchLanding(origin));
    await expect(page.getByText('No apps enabled yet')).toBeVisible();
    await page.getByRole('link', { name: 'Enable apps for Central' }).click();
    await expect(page).toHaveURL(churchSettings(origin));
    await expect(page.getByRole('button', { name: 'Enable Counter' })).toBeVisible();
    await page.goto(`${origin}/users`);
    await expect(page.getByRole('heading', { name: `Members of ${first}` })).toBeVisible();
    await page.getByLabel('Filter by church').selectOption({ label: 'North' });
    await expect(page.getByRole('row').filter({ hasText: 'Owner' })).toContainText('All churches');

    await page.setViewportSize({ width: 320, height: 720 });
    const back = await switchChurch(page, `Central · ${second}`);
    await back.click();
    await expect(page).toHaveURL(churchLanding(home));
    await expect(page.getByText('No apps enabled yet')).toBeVisible();
    await page.getByRole('link', { name: 'Enable apps for Central' }).click();
    await expect(page).toHaveURL(churchSettings(home));
    await expect(page.getByRole('button', { name: 'Disable Counter' })).toBeVisible();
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

      const organization = await signUpAndCreateOrganization(ownerPage);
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
      const organizationRoot = ownerPage.url().replace(/\/churches$/u, '');
      await adminPage.goto('/');
      // The one accessible church runs no app yet, so its own landing explains that.
      await expect(adminPage).toHaveURL(churchLanding(organizationRoot));
      await expect(adminPage.getByText('No apps enabled yet')).toBeVisible();
      await expect(
        adminPage.getByRole('button', { name: /Church —|Choose a church|Switch organization/u }),
      ).toHaveCount(0);

      // The switcher stays visible everywhere, naming the one accessible church.
      await adminPage.goto(`${organizationRoot}/users`);
      await expect(adminPage).toHaveURL(`${organizationRoot}/users`);
      await adminPage.setViewportSize({ width: 320, height: 720 });
      await expect(
        adminPage.locator('[data-slot="workspace-context"]').getByText(church),
      ).toBeVisible();
      await adminPage.getByRole('button', { name: 'Toggle sidebar' }).click();
      await expect(
        adminPage.getByRole('dialog').getByText(organization, { exact: true }),
      ).toBeVisible();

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
      const admin = await browser.newPage();
      await joinOrganization({ page: admin, ownerPage: page, baseURL, role: 'admin' });
      await admin.goto('/');
      await expect(admin).toHaveURL(churchLanding(organization));
      await expect(admin.getByText('No apps enabled yet')).toBeVisible();

      await addChurch(page, 'South');
      await admin.goto('/');
      // A second accessible church turns the entrance into a choice.
      await expect(admin).toHaveURL(`${organization}/churches`);
      await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Your churches');
      const north = admin.getByRole('listitem').filter({ hasText: 'North' });
      await north.getByRole('button', { name: 'Switch to this church' }).click();
      await expect(north.getByText('Active', { exact: true })).toBeVisible();
      await admin.goto('/');
      await expect(admin).toHaveURL(churchLanding(organization));
      await expect(admin.getByText('No apps enabled yet')).toBeVisible();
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
      const home = await createOrganization(guest);
      await openChurches(guest);
      await addChurch(guest, 'Home church');

      // No church runs an app, so the palette is where one is switched.
      const visiting = await switchChurch(guest, 'Visiting church');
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
      await expect(guest).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/churches$/u);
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
      await expect(guest.getByRole('button', { name: 'Songs', exact: true })).toHaveCount(0);
      await expect(guest.getByRole('button', { name: /^(Enable|Disable)/u })).toHaveCount(0);
      await expect(guest.getByRole('combobox', { name: 'Church time zone' })).toHaveCount(0);
      const root = path.slice(0, path.lastIndexOf('/churches/'));
      // A single accessible church is where a plain member lands directly, same as an admin.
      await guest.goto('/');
      await expect(guest).toHaveURL(`${root}/riverside`);
      await expect(guest.getByText('No apps enabled yet')).toBeVisible();
      // The church runs no app it may open, so its own address stays closed.
      const denied = await guest.request.get(`${root}/riverside/songs`);
      expect(denied.status()).toBe(404);
      await expect(
        guest.getByRole('button', { name: /Switch organization|Church —|Choose a church/u }),
      ).toHaveCount(0);
      await expect(guest.getByText('Other church')).toHaveCount(0);
      await guest.goto(path);
      await membership.click();
      await expect(membership).not.toBeChecked();
      await guest.reload();
      await expect(guest).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/churches$/u);
      await guest.goto('/');
      await expect(guest).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+$/u);
      await page.getByRole('button', { name: 'Change role' }).click();
      await page.getByRole('radio', { name: 'Admin' }).click();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(
        page.getByText('This role includes access to every church in the organization.'),
      ).toBeVisible();
      await guest.goto(path);
      await expect(guest.getByRole('button', { name: 'Disable Counter' })).toBeVisible();
      await expect(guest.getByRole('combobox', { name: 'Church time zone' })).toBeVisible();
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
      await memberPage.getByRole('combobox').fill('users');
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
