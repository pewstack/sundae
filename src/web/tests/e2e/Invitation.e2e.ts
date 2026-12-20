import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const password = 'password123';

const signUp = async (page: Page, options: { name: string; email: string }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(options.name);
  await page.getByLabel('Email address').fill(options.email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign up' }).click();

  await expect(page).toHaveURL(/dashboard\/organization$/u);
};

const createOrganization = async (page: Page) => {
  const organizationName = `Acme ${faker.string.alphanumeric(6)}`;

  await page.getByLabel('Name', { exact: true }).fill(organizationName);
  await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(
    page.getByRole('button', { name: `Switch organization — ${organizationName}` }),
  ).toBeVisible();

  return organizationName;
};

// The invitation link is emailed, so the test asks the API for the invitation
// the owner would have sent from the Users page
const inviteMember = async (page: Page, email: string) => {
  const invited = await page.request.post('/api/auth/organization/invite-member', {
    // Better Auth refuses a write without an origin it recognises
    headers: { origin: new URL(page.url()).origin },
    data: { email, role: 'member' },
  });

  expect(invited.ok(), await invited.text()).toBeTruthy();

  const { id }: { id: string } = await invited.json();

  return id;
};

test.describe('Invitation', () => {
  test('creates an account from an invitation link and joins the organization', async ({
    page,
  }) => {
    await signUp(page, { name: 'Owner', email: faker.internet.email() });

    const organizationName = await createOrganization(page);
    const guest = faker.internet.email().toLowerCase();
    const invitationId = await inviteMember(page, guest);

    await page.context().clearCookies();
    await page.goto(`/accept-invitation/${invitationId}`);

    // An address that has never signed up has no password to sign in with
    await expect(page).toHaveURL(`/sign-up?invitation=${invitationId}`);
    await expect(page.getByText(`${organizationName} invited you.`)).toBeVisible();
    await expect(page.getByLabel('Email address')).toHaveValue(guest);
    await expect(page.getByLabel('Email address')).toHaveAttribute('readonly', '');

    await page.getByLabel('Name').fill('Guest');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(`/accept-invitation/${invitationId}`);
    await page.getByRole('button', { name: 'Accept invitation' }).click();

    await expect(page).toHaveURL(/dashboard\/organization$/u);
    await expect(
      page.getByRole('button', { name: `Switch organization — ${organizationName}` }),
    ).toBeVisible();
  });

  test('signs an invited address that already has an account in to accept', async ({ page }) => {
    const guest = faker.internet.email().toLowerCase();

    await signUp(page, { name: 'Guest', email: guest });
    await page.context().clearCookies();

    await signUp(page, { name: 'Owner', email: faker.internet.email() });

    const organizationName = await createOrganization(page);
    const invitationId = await inviteMember(page, guest);

    await page.context().clearCookies();
    await page.goto(`/accept-invitation/${invitationId}`);

    await expect(page).toHaveURL(`/sign-in?invitation=${invitationId}`);
    await expect(page.getByText(`${organizationName} invited you.`)).toBeVisible();
    await expect(page.getByLabel('Email address')).toHaveValue(guest);
    await expect(page.getByRole('link', { name: 'Create an account' })).toBeHidden();

    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(`/accept-invitation/${invitationId}`);
    await page.getByRole('button', { name: 'Accept invitation' }).click();

    await expect(page).toHaveURL(/dashboard\/organization$/u);
    await expect(
      page.getByRole('button', { name: `Switch organization — ${organizationName}` }),
    ).toBeVisible();
  });
});
