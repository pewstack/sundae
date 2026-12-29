import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { sundaeConfig } from '../../../../sundae.config';
import { addChurch, openChurches, signUpAndCreateOrganization } from './ChurchSetup';

async function editInTwoTabs(page: Page, link: string) {
  const other = await page.context().newPage();
  await other.goto(link);
  await other.getByRole('button', { name: 'Edit plan' }).click();
  await other.getByLabel('Title (optional)').fill('Stale title');
  await page.getByRole('button', { name: 'Edit plan' }).click();
  await page.getByLabel('Title (optional)').fill('Easter morning');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Easter morning' })).toBeVisible();
  await expect(page).toHaveURL(link);
  await other.getByRole('button', { name: 'Save changes' }).click();
  await expect(other.getByRole('alert').filter({ hasText: 'newer version' })).toBeVisible();
  await expect(other.getByLabel('Title (optional)')).toHaveValue('Stale title');
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Easter morning' })).toBeVisible();
  await other.close();
}

async function exerciseServices(page: Page) {
  await page
    .getByRole('navigation', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Services', exact: true })
    .click();
  await expect(page).toHaveURL(/\/north\/planner$/u);
  const home = page.url();
  await page.getByRole('button', { name: 'New plan' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Venue')).toHaveValue('Chapel');
  await expect(dialog.getByLabel('Service time', { exact: true })).toHaveValue('09:30');
  await dialog.getByLabel('Title (optional)').fill('Easter Sunday');
  await dialog.getByLabel('Service date').fill('2096-04-15');
  await dialog.getByLabel('Scripture').fill('John 20');
  await dialog.getByRole('button', { name: 'Add rehearsal' }).click();
  await dialog.getByLabel('Rehearsal', { exact: true }).fill('08:30');
  await dialog.getByRole('button', { name: 'Create plan' }).click();
  await expect(page.getByRole('heading', { name: 'Easter Sunday' })).toBeVisible();
  await expect(page).toHaveURL(/\?plan=[\da-f-]+$/u);
  const link = page.url();
  await editInTwoTabs(page, link);
  await page.getByRole('link', { name: 'Back to services' }).click();
  await expect(page.getByRole('link', { name: /Easter morning/u })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('planner-services.png') });
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.goto(`${home}?layout=calendar&day=2096-04-14`);
  await page.getByRole('button', { name: /scheduled events/u }).click();
  await expect(page.getByRole('link', { name: /08:30.*Rehearsal/u })).toBeVisible();
  await page.getByRole('button', { name: /scheduled events/u }).press('PageDown');
  const nextMonth = page.getByRole('button', { name: /May 15, 2096/u });
  await expect(nextMonth).toBeFocused();
  await nextMonth.press('PageUp');
  await expect(page.getByRole('button', { name: /scheduled events/u })).toBeFocused();
  await expect(page.getByRole('link', { name: /08:30.*Rehearsal/u })).toBeVisible();
  const start = page.getByRole('link', { name: /09:30.*Easter morning/u });
  await expect(start).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('planner-calendar.png'),
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(start).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('planner-mobile-calendar.png'),
    animations: 'disabled',
  });
  await start.click();
  await expect(page.getByRole('heading', { name: 'Easter morning' })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('planner-mobile-details.png'),
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Archive plan' }).click();
  await dialog.getByRole('button', { name: 'Archive plan' }).click();
  await expect(page.getByRole('button', { name: 'Restore plan' })).toBeVisible();
  await page.goto(home);
  await expect(page.getByRole('link', { name: /Easter morning/u })).toHaveCount(0);
  await page.getByLabel('Plan dates').selectOption('archived');
  await page.getByRole('link', { name: /Easter morning/u }).click();
  await page.getByRole('button', { name: 'Restore plan' }).click();
  await dialog.getByRole('button', { name: 'Restore plan' }).click();
  await expect(page.getByRole('button', { name: 'Edit plan' })).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Easter morning' })).toBeVisible();
}

test.describe('Planner', () => {
  test('keeps church time zones independent of Planner availability', async ({ page }) => {
    test.setTimeout(60_000);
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
      const unavailable = await page.request.get(`${root}/north/planner`);
      expect(unavailable.status()).toBe(404);
      return;
    }
    await enable.click();
    const disable = page.getByRole('button', { name: 'Disable Planner' });
    await expect(disable).toBeVisible();
    const settings = page.url();
    await page.getByRole('link', { name: 'Go to the workspace' }).click();
    await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Workspace navigation' })
      .getByRole('link', { name: 'Service types' })
      .click();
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
    await test.step('Creates, edits, archives and restores a service from two tabs', async () => {
      await exerciseServices(page);
    });
    await page.goto(settings);
    await disable.click();
    await expect(enable).toBeVisible();
    const revoked = await page.request.get(destination);
    expect(revoked.status()).toBe(404);
  });
});
