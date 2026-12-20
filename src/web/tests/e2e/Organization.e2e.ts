import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Organization', () => {
  test('signs up, creates an organization, and invites a member', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name').fill('Owner');
    const owner = faker.internet.email();
    await page.getByLabel('Email address').fill(owner);
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(/dashboard\/organization$/u);

    const organizationName = `Acme ${faker.string.alphanumeric(6)}`;

    await page.getByLabel('Name', { exact: true }).fill(organizationName);
    const slug = `acme-${faker.string.alphanumeric(10).toLowerCase()}`;
    await page.getByLabel('Slug').fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();

    const organization = page.getByRole('button', {
      name: `Switch organization — ${organizationName}`,
    });
    await expect(organization).toBeVisible();
    const logo = page.getByLabel('Organization logo', { exact: true });
    await logo.setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await expect(page.getByRole('button', { name: 'Remove logo' })).toBeVisible();
    await expect(page.getByText('Unsaved changes', { exact: true })).toBeVisible();

    await page.getByLabel('Time zone').selectOption('Europe/Paris');
    await page.getByLabel('First day of the week').selectOption('monday');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Paris');
    await expect(page.getByLabel('First day of the week')).toHaveValue('monday');
    await page.getByRole('button', { name: 'Remove logo' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Upload logo' })).toBeVisible();
    await organization.click();
    await page.getByRole('menuitem', { name: 'Create an organization' }).click();
    await page.getByLabel('Name', { exact: true }).fill(organizationName);
    await page.getByLabel('Slug').last().fill(slug);
    await page.getByRole('button', { name: 'Create organization' }).click();
    await expect(page.getByLabel('Slug').last()).toHaveAccessibleDescription(
      'This slug is already in use.',
    );

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Send invitation' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page).toHaveURL(/dashboard\/users$/u);
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: `Members of ${organizationName}` }),
    ).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: owner })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(0);
    const search = page.getByRole('searchbox', { name: 'Search by name or email' });
    await search.fill('no-such-user');
    await expect(page.getByText('No matching users')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByRole('row').filter({ hasText: owner }).getByRole('button').click();
    await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to users' }).click();
    const addMember = page.getByRole('tab', { name: 'Add member' });
    const invitations = page.getByRole('tab', { name: 'Invitations' });
    await expect(page.getByRole('button', { name: 'Send invitation' })).toHaveCount(0);
    await addMember.click();
    const email = page.getByLabel('Email address');
    const invite = page.getByRole('button', { name: 'Send invitation' });
    await email.fill(owner);
    await invite.click();
    await expect(email).toHaveAccessibleDescription('This person is already a member.');

    const guest = faker.internet.email();
    await email.fill(guest);
    await invitations.click();
    await expect(invite).toHaveCount(0);
    await expect(page.getByText('No outstanding invitations')).toBeVisible();
    await addMember.click();
    await expect(email).toHaveValue(guest);
    await page.getByLabel('Role', { exact: true }).selectOption('member');
    await invite.click();

    await expect(page.getByText('Invitation sent.')).toBeVisible();
    await email.fill(guest);
    await invite.click();
    await expect(email).toHaveAccessibleDescription(
      'This person already has a pending invitation.',
    );
    await invitations.click();
    const cancellation = page.getByRole('button', { name: `Cancel invitation ${guest}` });
    await cancellation.click();
    await expect(page.getByText('No outstanding invitations')).toBeVisible();
    await page.getByRole('link', { name: 'Apps', exact: true }).click();
    await expect(page.getByText('Available', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Enable|Disable)/u })).toHaveCount(0);
    await page.getByText('Select or add a church in').getByRole('link').click();
    await expect(page).toHaveURL(/dashboard\/churches$/u);
  });

  test('discards edits only after confirming an organization switch', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto('/sign-up');
    await page.getByLabel('Name', { exact: true }).fill('Owner');
    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/dashboard\/organization$/u);

    const first = 'A very long organization name for a small screen';
    const second = 'Second organization';
    const field = page.getByLabel('Organization name', { exact: true });
    const create = async (name: string) => {
      await page.getByLabel('Name', { exact: true }).fill(name);
      await page
        .getByLabel('Slug')
        .last()
        .fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
      await page.getByRole('button', { name: 'Create organization' }).click();
      const switcher = page.getByRole('button', { name: `Switch organization — ${name}` });
      await expect(switcher).toBeVisible();
      await expect(field).toHaveValue(name);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    };
    await create(first);
    await page.getByRole('button', { name: `Switch organization — ${first}` }).click();
    await page.getByRole('menuitem', { name: 'Create an organization' }).click();
    await create(second);

    await field.fill('Temporary');
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(field).toHaveValue(second);
    await field.fill('Unsaved');
    const switcher = page.getByRole('button', { name: `Switch organization — ${second}` });
    const target = page.getByRole('menuitemradio', { name: first });
    await switcher.click();
    await target.click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(field).toHaveValue('Unsaved');
    await switcher.click();
    await target.click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(field).toHaveValue(first);
    await expect(page.getByText('Unsaved changes', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: `Switch organization — ${first}` }).click();
    await page.getByRole('menuitemradio', { name: second }).click();
    await expect(field).toHaveValue(second);
  });

  test('shows the add member form in French on a narrow screen', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name', { exact: true }).fill('Owner');
    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/dashboard\/organization$/u);
    await page.getByLabel('Name', { exact: true }).fill('Riverside');
    await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
    await page.getByRole('button', { name: 'Create organization' }).click();
    await expect(page.getByLabel('Organization name')).toHaveValue('Riverside');

    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto('/fr/dashboard/users');
    await page.getByRole('tab', { name: 'Ajouter un membre' }).click();
    await expect(page.getByRole('textbox', { name: 'Adresse e-mail', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: "Envoyer l'invitation" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });

  test('configures the default member role and adds a custom one', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Name', { exact: true }).fill('Owner');
    await page.getByLabel('Email address').fill(faker.internet.email());
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page).toHaveURL(/dashboard\/organization$/u);

    await page.getByLabel('Name', { exact: true }).fill(`Acme ${faker.string.alphanumeric(6)}`);
    await page.getByLabel('Slug').fill(`acme-${faker.string.alphanumeric(10).toLowerCase()}`);
    await page.getByRole('button', { name: 'Create organization' }).click();

    await page.getByRole('link', { name: 'Roles & permissions' }).click();
    const roleName = page.getByLabel('Role name');

    await page.getByRole('tab', { name: 'Admin' }).click();
    const churches = page.getByRole('button', { name: /^Churches /u });
    await expect(churches).toHaveAttribute('aria-expanded', 'false');
    await churches.click();
    await expect(page.getByRole('checkbox', { name: 'Write Church settings' })).toBeDisabled();
    await page.getByRole('tab', { name: 'Member' }).click();
    const member = page.getByRole('tabpanel', { name: 'member' });

    await expect(
      member.getByText('Members hold this role unless they are given another.'),
    ).toBeVisible();
    await expect(member.getByRole('button', { name: 'Delete role' })).toBeHidden();

    await churches.click();
    await member.getByRole('checkbox', { name: 'Read Church settings' }).check();
    await expect(member.getByText('Unsaved changes')).toBeVisible();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await roleName.fill('director');
    await page.getByRole('button', { name: 'Add role' }).click();

    const director = page.getByRole('tabpanel', { name: 'director' });

    await director.getByRole('button', { name: /^Churches /u }).click();
    await director.getByRole('checkbox', { name: 'Write Church settings' }).check();
    await director.getByRole('button', { name: 'Save role' }).click();

    await expect(director.getByText('Saved', { exact: true })).toBeVisible();
    await expect(director.getByRole('button', { name: 'Delete role' })).toBeVisible();
  });
});
