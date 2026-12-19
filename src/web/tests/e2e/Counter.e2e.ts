import assert from 'node:assert';
import { faker } from '@faker-js/faker';
import { expect, test } from '@playwright/test';

test.describe('Counter', () => {
  test('opens Counter from the localized app link', async ({ page }) => {
    await page.goto('/fr/about');
    const link = page.getByRole('link', { name: 'Compteur' });

    await expect(link).toHaveAttribute('href', '/fr/counter');
    await expect(link).toHaveAttribute(
      'title',
      'Ajoutez un, deux ou trois à la valeur enregistrée.',
    );
    await link.click();
    await expect(page).toHaveURL(/\/fr\/counter$/u);
    await expect(page).toHaveTitle('Compteur');
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compteur');
  });

  test.describe('Increment operation', () => {
    for (const value of ['1.5', '-1', '']) {
      test(`rejects an increment of ${value || 'nothing'} without changing the count`, async ({
        page,
      }) => {
        await page.goto('/counter');

        const count = page.getByText('Count:');
        const countText = await count.textContent();

        assert.ok(countText !== null, 'Count should not be null');

        const increment = page.getByLabel('Increment by');
        await expect(increment).toHaveValue('1');
        await increment.fill(value);
        await page.getByRole('button', { name: 'Increment' }).click();
        await expect(increment).toBeFocused();
        await expect(increment).toHaveAccessibleDescription('Enter 1, 2 or 3.');
        await expect(page.getByText('Count:')).toHaveText(countText);
      });
    }

    test('should increment the counter and validate the count', async ({ page }) => {
      // `x-e2e-random-id` is used for end-to-end testing to make isolated requests
      // The default value is 0 when there is no `x-e2e-random-id` header
      const e2eRandomId = faker.number.int({ max: 1_000_000 });
      await page.setExtraHTTPHeaders({
        'x-e2e-random-id': e2eRandomId.toString(),
      });
      await page.goto('/counter');

      const count = page.getByText('Count:');
      const countText = await count.textContent();

      assert.ok(countText !== null, 'Count should not be null');

      const countNumber = Number(countText.split(' ')[1]);

      const increment = page.getByLabel('Increment by');
      await expect(increment).toHaveValue('1');
      await increment.fill('2');
      await page.getByRole('button', { name: 'Increment' }).click();

      await expect(page.getByText('Count:')).toHaveText(`Count: ${countNumber + 2}`);

      await increment.fill('3');
      await page.getByRole('button', { name: 'Increment' }).click();

      await expect(page.getByText('Count:')).toHaveText(`Count: ${countNumber + 5}`);
    });
  });
});
