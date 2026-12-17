import { expect, test } from '@playwright/test';

test.describe('Sign up', () => {
  test('describes invalid fields and clears errors as the user edits', async ({ page }) => {
    await page.goto('/sign-up');
    const email = page.getByLabel('Email address');
    const password = page.getByLabel('Password');

    await page.getByLabel('Name').fill('Alex');
    await email.fill('alex');
    await password.fill('short');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription('Enter a valid email address.');
    await expect(password).toHaveAccessibleDescription('Use at least 8 characters.');

    await email.fill('alex@example.org');
    await expect(email).toHaveAttribute('aria-invalid', 'false');
    await expect(email).toHaveAccessibleDescription('');
    await expect(password).toHaveAttribute('aria-invalid', 'true');
  });
});
