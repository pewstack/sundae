import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { createFirstOrganization, signUp } from './Onboarding';

// Creating another organization while already signed in goes through the
// avatar menu and the onboarding flow, not an inline dialog.
export const createOrganization = async (page: Page, name?: string) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: /^Switch organization/u }).click();
  await page.getByRole('menuitem', { name: 'Create an organization' }).click();
  // The soft navigation can still show the previous page for a moment, which
  // carries a field of the same name the form below must not fill instead.
  await expect(page.getByRole('heading', { name: 'Create your organization' })).toBeVisible();
  return await createFirstOrganization(page, name);
};

export const signUpAndCreateOrganization = async (page: Page, email = faker.internet.email()) => {
  await signUp(page, { name: 'Owner', email });
  return await createFirstOrganization(page);
};

// Churches belong to the organization, so the list never carries a church slug.
export const openChurches = async (page: Page) => {
  await page.getByRole('link', { name: 'Churches' }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/churches$/u);
};

// A church is managed from its organization, so its URL names no other church.
export const openDetails = async (page: Page, name: string) => {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+\/churches\/[^/]+$/u);
};

export const openChurchMemberRole = async (page: Page, name: string) => {
  await openDetails(page, name);
  const permissions = page.getByRole('link', { name: 'Roles & permissions' });
  await expect(permissions).toHaveAttribute('href', `${new URL(page.url()).pathname}/permissions`);
  await permissions.click();
  await page.getByRole('tab', { name: 'Member', exact: true }).click();
  return page.getByRole('tabpanel', { name: 'member' });
};

export const addChurch = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Add a church' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Add church' }).click();

  const church = page.getByRole('listitem').filter({ hasText: name });
  await expect(church.getByText('Active', { exact: true })).toBeVisible();
};

// Joining through the API keeps the browser session the invitation is
// accepted in, which is what the church pages are then read with.
export const joinOrganization = async (options: {
  page: Page;
  ownerPage: Page;
  baseURL: string | undefined;
  role: string;
}) => {
  const origin = { Origin: options.baseURL ?? '' };
  // `faker` draws addresses from a small pool, and these tests run in parallel
  const email = `${faker.string.alphanumeric(16).toLowerCase()}@example.com`;

  await signUp(options.page, { name: 'Guest', email });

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
