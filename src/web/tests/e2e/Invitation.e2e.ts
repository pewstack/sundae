import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { createFirstOrganization, exampleEmail, signUp } from './Onboarding';

const password = 'password123';

// Set up an existing invitation for scenarios focused on the recipient.
const inviteMember = async (page: Page, data: { email: string; role: 'member' | 'admin' }) => {
  const invited = await page.request.post('/api/auth/organization/invite-member', {
    // Better Auth refuses a write without an origin it recognises
    headers: { origin: new URL(page.url()).origin },
    data,
  });

  expect(invited.ok(), await invited.text()).toBeTruthy();

  const { id }: { id: string } = await invited.json();

  return id;
};

test.describe('Invitation', () => {
  test('creates an account from an invitation link and joins the organization', async ({
    page: owner,
    browser,
  }) => {
    await signUp(owner, { name: 'Owner', email: exampleEmail() });
    const organizationName = await createFirstOrganization(owner);
    const guest = exampleEmail();
    await owner.getByRole('link', { name: 'Users' }).click();
    await owner.getByRole('tab', { name: 'Invitations' }).click();
    await owner.getByLabel('Email address').fill(guest);
    await owner.getByRole('button', { name: 'Send invitation' }).click();
    const invitationLink = owner.getByRole('textbox', { name: 'Invitation link' });
    const link = await invitationLink.inputValue();
    await expect(owner.getByRole('button', { name: `Cancel invitation ${guest}` })).toBeVisible();
    await owner.getByRole('tabpanel', { name: 'Invitations' }).screenshot({
      path: test.info().outputPath('invitation-fallback.png'),
      mask: [invitationLink, owner.getByText(guest, { exact: true })],
      maskColor: '#d1d5db',
    });
    await owner.reload();
    await owner.getByRole('tab', { name: 'Invitations' }).click();
    await owner.getByText('Invitation link', { exact: true }).click();
    await expect(invitationLink).toHaveValue(link);
    const invitationId = new URL(link).pathname.split('/').at(-1);
    expect(new URL(link).origin).toBe(new URL(owner.url()).origin);
    const page = await browser.newPage({ baseURL: new URL(owner.url()).origin });
    await page.goto(link);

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

    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+$/u);
    await expect(page.getByRole('heading', { name: organizationName })).toBeVisible();
    await expect(page.getByRole('button', { name: /Switch organization/u })).toHaveCount(0);

    const home = page.url();
    await page.goto('/onboarding');
    await expect(page).toHaveURL(home);
    await page.close();
  });

  test('opens the only church after accepting an admin invitation and signing back in', async ({
    page,
  }) => {
    await signUp(page, { name: 'Owner', email: exampleEmail() });
    await createFirstOrganization(page);
    const organization = page.url();
    await page.getByRole('link', { name: 'Churches' }).click();
    await page.getByRole('button', { name: 'Add a church' }).click();
    await page.getByLabel('Name', { exact: true }).fill('North');
    await page.getByRole('button', { name: 'Add church' }).click();
    await expect(page).toHaveURL(`${organization}/churches`);

    const email = exampleEmail();
    const invitationId = await inviteMember(page, { email, role: 'admin' });
    await page.context().clearCookies();
    await page.goto(`/accept-invitation/${invitationId}`);
    await page.getByLabel('Name').fill('Guest');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await page.getByRole('button', { name: 'Accept invitation' }).click();
    // The church runs no app of its own yet, so its own landing explains that.
    const churchRoot = `${new URL(organization).pathname}/north`;
    await expect(page).toHaveURL(churchRoot);
    await expect(page.getByText('No apps enabled yet')).toBeVisible();

    await page.context().clearCookies();
    await page.goto('/');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(churchRoot);
    await expect(
      page.getByRole('button', { name: /Switch organization|Church —|Choose a church/u }),
    ).toHaveCount(0);
  });

  test('signs an invited address that already has an account in to accept', async ({ page }) => {
    const guest = exampleEmail();

    await signUp(page, { name: 'Guest', email: guest });
    await page.context().clearCookies();

    await signUp(page, { name: 'Owner', email: exampleEmail() });

    const organizationName = await createFirstOrganization(page);
    const invitationId = await inviteMember(page, { email: guest, role: 'member' });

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

    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/acme-[a-z0-9]+$/u);
    await expect(page.getByRole('heading', { name: organizationName })).toBeVisible();
    await expect(page.getByRole('button', { name: /Switch organization/u })).toHaveCount(0);
  });
});
