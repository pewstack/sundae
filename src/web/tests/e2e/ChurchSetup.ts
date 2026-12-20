import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { createFirstOrganization, signUp } from './Onboarding';

export const createOrganization = async (page: Page) => {
  const name = `Acme ${faker.string.alphanumeric(6)}`;
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create organization' }).click();

  await expect(page.getByLabel('Organization name', { exact: true })).toHaveValue(name);
  return name;
};

export const signUpAndCreateOrganization = async (page: Page, email = faker.internet.email()) => {
  await signUp(page, { name: 'Owner', email });
  return await createFirstOrganization(page);
};

export const openChurches = async (page: Page) => {
  await page.getByRole('link', { name: 'Churches' }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+(?:\/[a-z0-9-]+)?\/churches$/u);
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
