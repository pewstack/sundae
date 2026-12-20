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
