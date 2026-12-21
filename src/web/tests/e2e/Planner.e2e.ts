import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import {
  addChurch,
  joinOrganization,
  openChurches,
  signUpAndCreateOrganization,
} from './ChurchSetup';

async function enablePlanner(page: Page, name: string) {
  await addChurch(page, name);
  await page.getByRole('link', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Enable Planner' }).click();
  await expect(page.getByRole('button', { name: 'Disable Planner' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to churches' }).click();
  await expect(page.getByRole('button', { name: 'Add a church' })).toBeVisible();
}

async function startPlanning(page: Page) {
  await signUpAndCreateOrganization(page);
  await openChurches(page);
  await enablePlanner(page, 'North');
  const root = page.url().replace(/\/churches$/u, '');
  await page.getByRole('button', { name: 'Planner', exact: true }).click();
  await page.getByRole('button', { name: 'New service type' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Sunday worship');
  await dialog.getByLabel('Church time zone').selectOption('America/New_York');
  await dialog.getByLabel('Venue').fill('Main hall');
  await dialog.getByRole('button', { name: 'Save service type' }).click();
  await page.getByRole('button', { name: 'New plan' }).click();
  await dialog.getByLabel('Service date').fill('2030-03-03');
  await dialog.getByLabel('Theme').fill('Grace');
  await dialog.getByLabel('Notes').fill('Private rehearsal notes');
  return root;
}

async function saveDraft(page: Page) {
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page).toHaveURL(/[?&]plan=/u);
}

test.describe('Planner', () => {
  test('reopens a draft on a phone and copies the local schedule across daylight saving', async ({
    page,
  }) => {
    test.slow();
    await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Venue')).toHaveValue('Main hall');
    await dialog.getByLabel('Title (optional)').fill('Family Sunday');
    await dialog.getByLabel('Scripture').fill('Romans 5');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    const second = dialog.getByLabel('Service time', { exact: true }).last();
    await expect(second).toBeFocused();
    await second.fill('11:30');
    const rehearsal = dialog.getByRole('button', { name: 'Add rehearsal' });
    await rehearsal.press('Enter');
    await expect(dialog.getByLabel('Date', { exact: true })).toBeFocused();
    await dialog.getByRole('button', { name: 'Remove Rehearsal' }).click();
    await expect(rehearsal).toBeFocused();
    await rehearsal.press('Enter');
    await dialog.getByLabel('Date', { exact: true }).fill('2030-02-27');
    await dialog.getByLabel('Rehearsal', { exact: true }).fill('19:00');
    await dialog.getByRole('button', { name: 'Add arrival' }).click();
    await dialog.getByLabel('Arrival', { exact: true }).fill('09:00');
    await saveDraft(page);
    const original = page.url();
    const phone = await page.context().newPage();
    await phone.setViewportSize({ width: 320, height: 720 });
    await phone.goto(original);
    await expect(phone.getByRole('heading', { name: 'Family Sunday' })).toBeVisible();
    await expect(phone.getByText('Private rehearsal notes')).toBeVisible();
    await expect(phone.getByText('Romans 5')).toBeVisible();
    await phone.getByRole('button', { name: 'Copy plan' }).click();
    const copy = phone.getByRole('dialog');
    await expect(copy.getByLabel('New service date')).toHaveValue('2030-03-10');
    await copy.getByRole('button', { name: 'Copy plan' }).click();
    await expect(phone).not.toHaveURL(original);
    const article = phone.getByRole('article');
    const expectedTimes = [
      '2030-03-06T19:00',
      '2030-03-10T09:00',
      '2030-03-10T10:00',
      '2030-03-10T11:30',
    ];
    await Promise.all(
      expectedTimes.map(async (value) => {
        await expect(article.locator(`time[datetime="${value}"]`)).toBeVisible();
      }),
    );
    await phone.getByRole('button', { name: 'Edit plan' }).click();
    const editor = phone.getByRole('dialog');
    expect(
      await editor.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await editor.getByLabel('Title (optional)').clear();
    await saveDraft(phone);
    await expect(article.getByRole('heading', { name: 'Sunday worship' })).toBeVisible();
    await phone.getByRole('button', { name: 'Cancel service' }).click();
    await editor.getByRole('button', { name: 'Cancel service' }).click();
    await expect(article.getByText('Cancelled')).toBeVisible();
    await phone.getByRole('button', { name: 'Archive plan' }).click();
    await editor.getByRole('button', { name: 'Archive plan' }).click();
    await expect(phone).toHaveURL(/tab=archived/u);
    await phone.getByRole('button', { name: 'Back to plans' }).click();
    await expect(phone.getByRole('tab', { name: 'Archived' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(phone.getByRole('button', { name: /Sunday worship/u })).toBeVisible();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await phone.close();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Family Sunday' })).toBeVisible();
    await expect(page.getByRole('article').getByText('Cancelled')).toHaveCount(0);
  });

  test('retains a stale edit and keeps type defaults separate from existing plans', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await saveDraft(page);
    const original = page.url();
    const other = await page.context().newPage();
    await other.goto(original);
    await other.getByRole('button', { name: 'Edit plan' }).click();
    await other.getByLabel('Theme').fill('Still writing');
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await page.getByLabel('Theme').fill('A new theme');
    await saveDraft(page);
    await other.getByRole('button', { name: 'Save draft' }).click();
    await expect(other.getByRole('alert')).toContainText('Someone saved a newer version');
    await expect(other.getByLabel('Theme')).toHaveValue('Still writing');
    await other.close();
    await page.getByRole('link', { name: 'Service types' }).click();
    await page.getByRole('button', { name: 'Edit Sunday worship' }).click();
    await page.getByLabel('Venue').fill('Chapel');
    await page.getByRole('button', { name: 'Save service type' }).click();
    await expect(page.getByText(/Chapel/u)).toBeVisible();
    await page.getByRole('link', { name: 'Plans', exact: true }).click();
    await page.getByRole('button', { name: 'New plan' }).click();
    await expect(page.getByLabel('Venue')).toHaveValue('Chapel');
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Upcoming' }).press('ArrowRight');
    await expect(page).toHaveURL(/tab=past/u);
    await page.goto(`${root}/planner`);
    await page
      .getByLabel('Service type', { exact: true })
      .selectOption({ label: 'Sunday worship' });
    await expect(page).toHaveURL(/type=/u);
    await expect(page.getByRole('article')).toContainText('Main hall');
    await expect(page.getByRole('article')).toContainText('A new theme');
    await page.setViewportSize({ width: 320, height: 720 });
    const localized = new URL(original);
    localized.pathname = `/fr${localized.pathname}`;
    await page.goto(localized.href);
    await page.getByRole('button', { name: 'Modifier le plan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Fuseau horaire de l’église')).toHaveValue('America/New_York');
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
  });

  test('protects drafts from readers, other churches and disabled workspaces', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await saveDraft(page);
    const link = page.url();
    const reader = await browser.newPage();
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const settings = await page.context().newPage();
    await settings.goto(`${root}/users`);
    await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
    await settings.getByRole('switch', { name: 'North' }).click();
    await expect(settings.getByRole('switch', { name: 'North' })).toBeChecked();
    const ungranted = await reader.request.get(link);
    expect(ungranted.status()).toBe(404);
    await settings.goto(`${root}/churches`);
    await settings.getByRole('link', { name: 'North', exact: true }).click();
    await settings.getByRole('tab', { name: 'Member', exact: true }).click();
    const member = settings.getByRole('tabpanel', { name: 'member' });
    await member.getByRole('button', { name: /^Planner /u }).click();
    await member.getByRole('checkbox', { name: 'Read Service plans' }).check();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.goto(`${root}/planner`);
    await expect(reader.getByText('No published plans yet')).toBeVisible();
    await expect(reader.getByRole('button', { name: 'New plan' })).toHaveCount(0);
    const denied = await reader.request.get(link);
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain('Private rehearsal notes');
    await reader.close();
    await settings.getByRole('link', { name: 'Back to churches' }).click();
    await enablePlanner(settings, 'South');
    const south = link.replace('/north/', '/south/');
    const otherChurch = await settings.request.get(south);
    expect(otherChurch.status()).toBe(404);
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await settings.goto(`${root}/churches`);
    await settings.getByRole('link', { name: 'North', exact: true }).click();
    await settings.getByRole('button', { name: 'Disable Planner' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Planner' })).toBeVisible();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Planner or this plan is unavailable.')).toBeVisible();
    const disabled = await page.request.get(`${root}/planner/service-types`);
    expect(disabled.status()).toBe(404);
  });
});
