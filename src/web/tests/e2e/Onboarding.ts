import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

// Keep invitation recipients on a reserved domain and distinct across parallel tests.
export const exampleEmail = () => `${faker.string.alphanumeric(16).toLowerCase()}@example.com`;

export async function signUp(page: Page, options: { name: string; email: string }) {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(options.name);
  await page.getByLabel('Email address').fill(options.email);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page).toHaveURL('/onboarding');
}

export async function createFirstOrganization(
  page: Page,
  name = `Acme ${faker.string.alphanumeric(6)}`,
) {
  await page.getByLabel('Organization name').fill(name);
  await page.getByRole('button', { name: 'Create organization' }).click();
  await page.getByRole('link', { name: 'Add a church later' }).click();
  await expect(page.getByLabel('Organization name', { exact: true })).toHaveValue(name);
  await expect(page).toHaveURL(`/${await page.getByLabel('Slug').inputValue()}`);
  return name;
}
