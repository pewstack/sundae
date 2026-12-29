import { expect, test } from '@playwright/test';
import { sundaeConfig } from '../../../../sundae.config';
import { addChurch, openChurches, signUpAndCreateOrganization } from './ChurchSetup';

test.describe('Planner', () => {
  test('keeps church time zones independent of Planner availability', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    const root = new URL(page.url()).pathname.replace(/\/churches$/u, '');
    const destination = `${root}/north/planner/service-types`;
    await addChurch(page, 'North');
    await page.getByRole('link', { name: 'North', exact: true }).click();
    const zone = page.getByRole('combobox', { name: 'Church time zone' });
    await zone.selectOption('America/New_York');
    const saveZone = page.getByRole('button', { name: 'Save time zone' });
    await saveZone.click();
    await expect(saveZone).toBeDisabled();
    await page.reload();
    await expect(zone).toHaveValue('America/New_York');

    const enable = page.getByRole('button', { name: 'Enable Planner' });
    const disabled = await page.request.get(destination);
    expect(disabled.status()).toBe(404);
    if (!sundaeConfig.settings.apps.includes('planner')) {
      await expect(enable).toHaveCount(0);
      return;
    }
    await enable.click();
    const disable = page.getByRole('button', { name: 'Disable Planner' });
    await expect(disable).toBeVisible();
    const settings = page.url();
    await page.getByRole('link', { name: 'Go to the workspace' }).click();
    await expect(page).toHaveURL(destination);
    await page.getByRole('button', { name: 'New service type' }).click();
    const editor = page.getByRole('dialog');
    await expect(editor.getByLabel('Service time zone')).toHaveValue('America/New_York');
    await editor.getByLabel('Name', { exact: true }).fill('Sunday worship');
    await editor.getByLabel('Venue').fill('Sanctuary');
    await editor.getByLabel('Time', { exact: true }).fill('09:30');
    const save = editor.getByRole('button', { name: 'Save service type' });
    await save.click();
    await expect(page.getByText('09:30 · America/New York · Sanctuary')).toBeVisible();
    await page.getByRole('button', { name: 'Edit Sunday worship' }).click();
    await editor.getByLabel('Venue').fill('Chapel');
    await save.click();
    await expect(editor).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('09:30 · America/New York · Chapel')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('planner-service-types.png') });
    await page.goto(settings);
    await disable.click();
    await expect(enable).toBeVisible();
    const revoked = await page.request.get(destination);
    expect(revoked.status()).toBe(404);
  });
});
