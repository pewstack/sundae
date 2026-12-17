import { expect, test } from '@playwright/test';

test.describe('I18n', () => {
  test.describe('Language Switching', () => {
    test('should switch language from English to French using dropdown and verify text on the homepage', async ({
      page,
    }) => {
      await page.goto('/');

      await expect(
        page.getByText('Welcome! This is where your homepage content goes.'),
      ).toBeVisible();

      // The switcher only navigates once React has hydrated it, which the
      // server-rendered English text above does not guarantee.
      await expect(async () => {
        await page.getByLabel('Change language').selectOption('fr');

        await expect(page).toHaveURL(/\/fr$/u);
      }).toPass();

      await expect(
        page.getByText("Bienvenue ! C'est ici que le contenu de votre page d'accueil s'affiche."),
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
