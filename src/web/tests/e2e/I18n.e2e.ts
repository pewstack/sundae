import { expect, test } from '@playwright/test';

test.describe('I18n', () => {
  test.describe('Language Switching', () => {
    test('should switch language from English to French using dropdown and verify text on the about page', async ({
      page,
    }) => {
      await page.goto('/about');

      await expect(page.getByText('Welcome to our About page', { exact: false })).toBeVisible();

      // The switcher only navigates once React has hydrated it, which the
      // server-rendered English text above does not guarantee.
      await expect(async () => {
        await page.getByLabel('Change language').click();
        await page.getByRole('option', { name: 'FR' }).click();

        await expect(page).toHaveURL(/\/fr\/about$/u);
      }).toPass();

      await expect(
        page.getByText('Bienvenue sur notre page À propos', { exact: false }),
      ).toBeVisible();
    });

    test('should switch language from English to French using URL and verify text on the sign-in page', async ({
      page,
    }) => {
      await page.goto('/sign-in');

      await expect(page.getByText('Email address')).toBeVisible();

      await page.goto('/fr/sign-in');

      await expect(page.getByText('Adresse e-mail')).toBeVisible();
      await page.getByLabel('Adresse e-mail').fill('unknown@example.org');
      await page.getByLabel('Mot de passe').fill('incorrect');
      await page.getByRole('button', { name: 'Se connecter' }).click();
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(
        'Adresse e-mail ou mot de passe incorrect.',
      );
    });
  });
});
