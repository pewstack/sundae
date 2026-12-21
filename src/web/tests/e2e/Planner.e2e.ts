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
  await page.getByLabel('Church time zone').selectOption('America/New_York');
  const save = page.getByRole('button', { name: 'Save time zone' });
  await save.click();
  await expect(save).toBeDisabled();
  await expect(page.getByLabel('Church time zone')).toBeEnabled();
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
  await expect(dialog.getByLabel('Service time zone')).toHaveValue('America/New_York');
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

async function publishSong(page: Page, root: string, chart = '[G]Rehearsed words') {
  const settings = await page.context().newPage();
  await settings.goto(`${root}/churches`);
  await settings.getByRole('link', { name: 'North', exact: true }).click();
  await settings.getByRole('button', { name: 'Enable Songs' }).click();
  await expect(settings.getByRole('button', { name: 'Disable Songs' })).toBeVisible();

  await page.goto(`${root}/songs`);
  await page.getByRole('button', { name: 'New song' }).click();
  const create = page.getByRole('form', { name: 'New song' });
  await create.getByLabel('Title', { exact: true }).fill('Daybreak');
  await create.getByRole('button', { name: 'ChordPro source editor' }).click();
  await create.getByLabel('Lyrics and chords').fill(chart);
  await create.getByRole('button', { name: 'Save song' }).click();
  await expect(page.getByRole('heading', { name: 'Daybreak', exact: true })).toBeVisible();

  return settings;
}

async function approve(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog', { name }).getByRole('button', { name }).click();
  await expect(page.getByRole('article')).toContainText('Published by Owner');
  await expect(page.getByRole('button', { name: 'Share plan' })).toBeVisible();
}

async function readTranslations(page: Page, link: string) {
  const translations = [
    { locale: 'fr', change: 'Tonalité modifiée de G à D', print: 'Imprimer tout le déroulement' },
    { locale: 'sv', change: 'Tonarten ändrad från G till D', print: 'Skriv ut hela ordningen' },
    { locale: 'ru', change: 'Тональность изменена с G на D', print: 'Распечатать весь порядок' },
    { locale: 'en', change: 'Key changed from G to D', print: 'Print full order' },
  ];
  // Navigate the same reader tab through each localized link in turn.
  /* oxlint-disable no-await-in-loop */
  for (const { locale, change, print } of translations) {
    const url = new URL(link);
    url.pathname = `/${locale}${url.pathname}`;
    await page.goto(url.href);
    const article = page.getByRole('article');
    await expect(article).toContainText(change);
    await expect(article.getByRole('button', { name: print })).toBeVisible();
    await expect(article.getByText('D', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  }
  /* oxlint-enable no-await-in-loop */
}

test.describe('Planner', () => {
  test('confirms, corrects and recalls a performance without changing the order or chart', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await page.getByLabel('Service date').fill('2025-03-02');
    await saveDraft(page);
    const draft = page.url();
    const settings = await publishSong(
      page,
      root,
      '# Verse\n[G]Rehearsed words\n# Chorus\n[G]Finish together',
    );
    await page.goto(draft);
    await page.getByRole('button', { name: 'Edit order' }).click();
    const order = page.getByRole('dialog', { name: 'Edit order' });
    await order.getByRole('button', { name: 'Add from library' }).click();
    const library = page.getByRole('dialog', { name: 'Add from library' });
    await library.getByRole('button', { name: /Daybreak/u }).click();
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    const editor = page.getByRole('dialog', { name: 'Edit item' });
    await editor.getByRole('button', { name: '2 · Chorus' }).press('Enter');
    await editor.getByRole('button', { name: '2 · Chorus' }).press('Enter');
    await editor.getByLabel('Song leader').selectOption({ label: 'Owner' });
    await editor.getByLabel('Transition to next song').fill('Hold the last chord');
    await editor.getByLabel('Reference recording').fill('http://example.org/song');
    await expect(editor.getByRole('button', { name: 'Apply changes' })).toBeDisabled();
    await editor.getByLabel('Reference recording').fill('https://example.org/song');
    await editor.getByLabel('Rehearsal resource').fill('https://example.org/part');
    await editor.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();
    await page.getByRole('button', { name: 'Member preview' }).click();
    await approve(page, 'Publish plan');
    const published = page.url();
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Hold the last chord');
    await expect(music.getByRole('link', { name: /Reference recording/u })).toHaveAttribute(
      'rel',
      /noreferrer/u,
    );
    await expect(music.getByRole('heading', { name: 'Chorus' })).toHaveCount(2);
    await expect(music).not.toContainText('Rehearsed words');
    await music.getByRole('button', { name: 'Stage mode' }).click();
    const stage = page.getByRole('dialog');
    await expect(stage.getByRole('heading', { name: 'Chorus' })).toHaveCount(2);
    await page.keyboard.press('ArrowDown');
    await expect(stage.getByRole('heading', { name: 'Chorus' })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Mark service completed/u }).click();
    const report = page.getByRole('dialog');
    await report.getByLabel('Key', { exact: true }).selectOption('D');
    await report.getByRole('button', { name: 'Add unlisted song' }).click();
    await report.getByLabel('Title', { exact: true }).fill('Unplanned hymn');
    await report.getByRole('button', { name: 'Confirm performances' }).click();
    await page.getByRole('button', { name: /Correct completed service/u }).click();
    await expect(report.getByText('Unplanned hymn')).toBeVisible();
    await report.getByLabel('Key', { exact: true }).first().selectOption('E');
    await report.getByRole('button', { name: 'Confirm performances' }).click();
    await expect(report).toBeHidden();
    await page.getByRole('tab', { name: 'Order', exact: true }).click();
    await expect(page.getByRole('article').getByText('G', { exact: true })).toBeVisible();
    await expect(page.getByRole('article')).not.toContainText('Unplanned hymn');
    await page.getByRole('link', { name: 'Music history' }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByText('Out of rotation', { exact: true }).last()).toBeVisible();
    await page.getByText('Past appearances, keys and leaders').press('Enter');
    await expect(page.getByText(/· E · Owner/u)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(`${root}/songs`);
    await page.getByRole('button', { name: 'Music history' }).click();
    await page.getByText('Past appearances, keys and leaders').click();
    await expect(page.getByText(/· E · Owner/u)).toBeVisible();
    await expect(page.getByText('[G]Rehearsed words')).toBeAttached();
    await page.goto(draft);
    await page.getByRole('button', { name: 'Edit order' }).click();
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await expect(editor.getByText(/last performed this arrangement in E/u)).toBeVisible();
    await expect(editor.getByLabel('Key', { exact: true })).toHaveValue('G');
    await editor.getByRole('button', { name: 'Use E', exact: true }).press('Enter');
    await expect(editor.getByLabel('Key', { exact: true })).toHaveValue('E');
    await editor.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();
    await page.goto(published);
    await expect(page.getByRole('article').getByText('G', { exact: true })).toBeVisible();
    await settings.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Songs' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByRole('link', { name: /Reference recording/u })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('link', { name: /Rehearsal resource/u })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Correct completed service/u })).toHaveCount(0);
    const response = await page.request.get(`${root}/planner/music-history`);
    expect(response.status()).toBe(404);
    await settings.close();
  });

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
    await phone.getByRole('button', { name: 'More actions' }).click();
    await phone.getByRole('button', { name: 'Copy plan' }).click();
    const copy = phone.getByRole('dialog', { name: 'Copy plan' });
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
    await phone.getByRole('button', { name: 'More actions' }).click();
    await phone.getByRole('button', { name: 'Cancel service' }).click();
    await editor.getByRole('button', { name: 'Cancel service' }).click();
    await expect(article.getByText('Cancelled')).toBeVisible();
    await phone.getByRole('button', { name: 'More actions' }).click();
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
    await other.getByRole('button', { name: 'Close', exact: true }).click();
    await other.getByRole('button', { name: 'Edit order' }).click();
    await other.getByLabel(/Target length/u).fill('60');
    await other.getByRole('button', { name: 'Save order' }).click();
    await expect(other.getByRole('alert')).toContainText('Someone saved a newer version');
    await expect(other.getByLabel(/Target length/u)).toHaveValue('60');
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
    await expect(page.getByRole('tab', { name: 'Past' })).toBeFocused();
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
    await expect(dialog.getByLabel('Fuseau horaire du culte')).toHaveValue('America/New_York');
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
    await expect(reader.getByRole('link', { name: 'Templates' })).toHaveCount(0);
    const templates = await reader.request.get(`${root}/planner/templates`);
    expect(templates.status()).toBe(404);
    const denied = await reader.request.get(link);
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain('Private rehearsal notes');

    const publish = member.getByRole('checkbox', { name: 'Write Plan publishing' });
    const saveRole = async () => {
      await member.getByRole('button', { name: 'Save role' }).click();
      await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    };
    await member.getByRole('checkbox', { name: 'Write Service plans' }).check();
    await saveRole();
    await reader.goto(link);
    await reader.getByRole('button', { name: 'Member preview' }).click();
    await expect(reader.getByText('First publication')).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Publish plan' })).toHaveCount(0);
    await publish.check();
    await saveRole();
    await reader.reload();
    await reader.getByRole('button', { name: 'Member preview' }).click();
    await reader.getByRole('button', { name: 'Publish plan' }).click();
    await publish.uncheck();
    await saveRole();
    await reader.getByRole('dialog').getByRole('button', { name: 'Publish plan' }).click();
    await expect(reader.getByText('Planner or this plan is unavailable.')).toBeVisible();
    const unpublished = await reader.request.get(`${link}&published=1`);
    expect(unpublished.status()).toBe(404);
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

  test('shares one approved order and keeps an open Stage chart through a key change', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await saveDraft(page);
    const draft = page.url();
    const settings = await publishSong(page, root);
    await page.getByRole('button', { name: 'Add to plan' }).click();
    await dialog.getByRole('button', { name: 'Add to plan' }).click();
    await expect(page.getByText('Song added to the plan')).toBeVisible();
    await page.goto(draft);
    await page.getByRole('button', { name: 'Edit order' }).click();
    const order = page.getByRole('dialog', { name: 'Edit order' });
    const edit = page.getByRole('dialog', { name: 'Edit item' });
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await edit.getByLabel(/Duration/u).fill('4:30');
    await edit.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Add item' }).click();
    const item = page.getByRole('dialog', { name: 'Add item' });
    await item.getByLabel('Title', { exact: true }).fill('Second welcome');
    await item.getByLabel(/Duration/u).fill('2');
    await item.getByLabel('Technical notes').fill('Mic on');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await item.getByRole('button', { name: 'Add item' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();
    await page.getByRole('button', { name: 'Member preview' }).click();
    await expect(page.getByRole('button', { name: 'Edit order' })).toHaveCount(0);
    await expect(page.getByText('First publication')).toBeVisible();
    await approve(page, 'Publish plan');
    await page.getByRole('button', { name: 'Share plan' }).click();
    const message = dialog.getByLabel('Message for members');
    const body = await message.inputValue();
    const link = body.split('\n').at(-1) ?? '';
    expect(link).toBe(`${draft}&published=1`);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();

    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    await joinOrganization({ page: reader, ownerPage: page, baseURL, role: 'member' });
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
    await member.getByRole('button', { name: /^Songs /u }).click();
    await member.getByRole('checkbox', { name: 'Read Song library' }).check();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Open draft' }).click();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await dialog.getByLabel('Notes').fill('Unpublished note');
    await saveDraft(page);
    await page.getByRole('button', { name: 'Edit order' }).click();
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await edit.getByLabel('Key', { exact: true }).selectOption('D');
    await edit.getByLabel('Transition cue').fill('Begin after the reading');
    await edit.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();
    await page.getByRole('button', { name: 'Member preview' }).click();
    await expect(page.getByText(/Key changed from G to D/u)).toBeVisible();

    await Promise.all(
      [link, draft, `${root}/planner`].map(async (url) => {
        const response = await reader.request.get(url);
        expect(response.status()).toBe(200);
        const html = await response.text();
        expect(html).toContain('Private rehearsal notes');
        expect(html).not.toContain('Unpublished note');
        expect(html).not.toContain('Begin after the reading');
      }),
    );
    await reader.goto(link);
    const article = reader.getByRole('article');
    await expect(article).toContainText('Private rehearsal notes');
    await expect(article.getByRole('button', { name: 'Open draft' })).toHaveCount(0);
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[G]Rehearsed words');
    await article.getByRole('button', { name: 'Stage mode' }).click();
    const stage = reader.getByRole('dialog');
    await expect(stage).toContainText('Sounds in G');
    await approve(page, 'Republish plan');
    await reader.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(stage).toContainText('This plan has changed');
    await expect(stage).toContainText('Sounds in G');
    await reader.keyboard.press('Escape');
    await reader.reload();
    await expect(article).toContainText('Key changed from G to D');
    await expect(article).toContainText('Unpublished note');
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await reader.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined }),
    );
    await article.getByRole('button', { name: 'Share plan' }).click();
    const share = reader.getByRole('dialog');
    const summary = await share.getByLabel('Message for members').inputValue();
    expect(summary).toContain('Key changed from G to D');
    expect(summary.endsWith(link)).toBeTruthy();
    await share.getByRole('button', { name: 'Copy link' }).click();
    await expect(share).toContainText('Copy the selected text manually.');
    await reader.keyboard.press('Escape');
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[D]Rehearsed words');
    await reader.evaluate(() => {
      window.print = () => {
        document.title = 'Print requested';
      };
    });
    await article.getByRole('button', { name: 'Print full order' }).click();
    await expect(reader).toHaveTitle('Print requested');
    await reader.emulateMedia({ media: 'print' });
    await expect(article.getByText('Second welcome', { exact: true })).toBeVisible();
    await expect(article.getByText('Mic on')).toBeVisible();
    await expect(
      article.getByText('Begin after the reading').filter({ visible: true }),
    ).toHaveCount(1);
    await expect(article.getByText('11:34:30', { exact: true })).toBeVisible();
    await expect(article.getByText('11:30 – 11:36:30')).toBeVisible();
    await expect(article.getByText('10:00 – 10:04:30')).toBeVisible();
    await expect(article.getByText('D', { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(article.getByText('Unpublished note')).toBeVisible();
    await expect(article.getByRole('button', { name: 'Stage mode' })).toBeHidden();
    await reader.emulateMedia({ media: 'screen' });
    await page.goto(`${root}/songs`);
    await page.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('button', { name: 'Archive song' }).click();
    await dialog.getByRole('button', { name: 'Archive song' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
    await readTranslations(reader, link);
    await expect(reader).toHaveURL(link);
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[D]Rehearsed words');
    await member.getByRole('checkbox', { name: 'Read Song library' }).uncheck();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(article).not.toContainText('Rehearsed words');
    const manual = article.getByRole('button', { name: /Daybreak/u });
    await expect(manual.getByText('D', { exact: true })).toBeVisible();
    await expect(article.getByLabel('Capo', { exact: true })).toHaveCount(0);
    await member.getByRole('checkbox', { name: 'Read Service plans' }).uncheck();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Print full order' }).click();
    await expect(reader.getByText('Planner or this plan is unavailable.')).toBeVisible();
    await reader.close();
    await settings.close();
  });

  test('times a second-service baptism and reuses an independent order from a template', async ({
    page,
  }) => {
    test.slow();
    await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await saveDraft(page);
    const original = page.url();
    await page.getByRole('button', { name: 'Edit order' }).click();
    const order = page.getByRole('dialog', { name: 'Edit order' });
    await order.getByLabel(/Target length/u).fill('10');
    const item = page.getByRole('dialog', { name: 'Add item' });
    async function add(kind: string, title: string) {
      await order.getByRole('button', { name: 'Add item' }).click();
      await item.getByLabel('Item type').selectOption(kind);
      if (title) {
        await item
          .getByLabel(kind === 'reading' ? 'Scripture reference' : 'Title', { exact: true })
          .fill(title);
      }
    }
    const apply = item.getByRole('button', { name: 'Add item' });
    await add('general', 'Sound check');
    await item.getByLabel('Section').selectOption('before');
    await item.getByLabel(/Duration/u).fill('5');
    await apply.click();
    await add('heading', 'Gathering');
    await apply.click();
    await add('reading', 'John 3');
    await item.getByLabel(/Duration/u).fill('2');
    await apply.click();
    await add('song', 'Amazing Grace');
    await item.getByLabel('Key').fill('G');
    await item.getByLabel(/Duration/u).fill('3:30');
    await item.getByLabel('Person or role').fill('Worship leader');
    await item.getByLabel('Music notes').fill('Piano intro');
    await item.getByLabel('Transition cue').fill('Lights up');
    await item.getByLabel('Technical notes').fill('Mic 1');
    await apply.click();
    const song = order.getByRole('button', { name: 'Edit item Amazing Grace' });
    await order.getByRole('button', { name: 'Move Amazing Grace up' }).press('Enter');
    await expect(song).toBeFocused();
    const rows = order.getByRole('button', { name: /^Edit item /u });
    await expect(rows.nth(2)).toHaveAccessibleName('Edit item Amazing Grace');
    await song.dragTo(order.getByRole('button', { name: 'Edit item John 3' }));
    await expect(rows.nth(2)).toHaveAccessibleName('Edit item John 3');
    await order.getByRole('button', { name: 'Options for Amazing Grace' }).click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    await expect(song).toHaveCount(2);
    await order.getByRole('button', { name: 'Options for Amazing Grace' }).last().click();
    await page.getByRole('menuitem', { name: 'Remove item' }).click();
    await expect(song).toHaveCount(1);
    await add('placeholder', '');
    await item.getByLabel('Section').selectOption('after');
    await item.getByLabel(/Duration/u).fill('1');
    await apply.click();
    await add('general', 'Baptism');
    await item.getByLabel(/Duration/u).fill('8');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await apply.click();
    await expect(order.getByText('10:00 – 10:05:30')).toBeVisible();
    await expect(order.getByText('11:30 – 11:43:30')).toBeVisible();
    await expect(order.getByText('3:30 over target')).toBeVisible();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(dialog).toBeHidden();
    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: 'Gathering' })).toBeVisible();
    await expect(detail.getByText('09:55').filter({ visible: true })).toBeVisible();
    await expect(detail.getByText('Baptism')).toBeHidden();
    await detail.getByRole('button', { name: /11:30/u }).click();
    await expect(detail.getByText('Baptism')).toBeVisible();
    await expect(
      detail.getByText('11:43:30', { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await detail.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Save as template' }).click();
    await dialog.getByLabel('Template name').fill('Family worship');
    await dialog.getByRole('button', { name: 'Save as template' }).click();
    await expect(page).toHaveURL(/planner\/templates$/u);
    await page.getByRole('button', { name: 'Use template Family worship' }).click();
    await dialog.getByLabel('New service date').fill('2030-03-10');
    await saveDraft(page);
    await expect(page).not.toHaveURL(original);
    await expect(detail.getByText('Private rehearsal notes')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 720 });
    await detail.getByRole('button', { name: /11:30/u }).click();
    await expect(detail.getByText('Baptism')).toBeVisible();
    await detail.getByRole('button', { name: 'Edit order' }).click();
    await expect(order.getByRole('button', { name: /11:30/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      await order.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await song.click();
    const editor = page.getByRole('dialog', { name: 'Edit item' });
    expect(
      await editor.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await editor.getByLabel('Key').fill('D');
    await editor.getByLabel(/Duration/u).fill('4');
    await editor.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(detail.getByText('D', { exact: true })).toBeVisible();
    await expect(detail.getByText('10:00 – 10:06')).toBeVisible();
    await detail.getByRole('button', { name: 'Edit plan' }).click();
    await dialog.getByRole('button', { name: 'Remove Service time 11:30' }).click();
    await dialog.getByRole('button', { name: 'Save draft' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Assign it to another service');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await detail.getByRole('button', { name: 'Edit plan' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('08:00');
    await saveDraft(page);
    await detail.getByRole('button', { name: /08:00/u }).click();
    await expect(detail.getByText('Only 08:00')).toBeVisible();
    await expect(detail.getByText('08:00 – 08:14')).toBeVisible();
    await page.goto(original);
    await expect(detail.getByText('G', { exact: true })).toBeVisible();
    await expect(detail.getByText('Piano intro')).toBeVisible();
    await expect(detail.getByText('Worship leader')).toBeVisible();
    await expect(detail.getByText('Lights up')).toBeVisible();
    await expect(detail.getByText('Mic 1')).toBeVisible();
    await expect(detail.getByText('10:00 – 10:05:30')).toBeVisible();
    const localized = new URL(original);
    localized.pathname = `/fr${localized.pathname}`;
    await page.goto(localized.href);
    await detail.getByRole('button', { name: 'Modifier le déroulement' }).click();
    await expect(dialog.getByText('Dépassement de 3:30')).toBeVisible();
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await dialog.getByRole('button', { name: /Modifier l’élément Amazing Grace/u }).click();
    const french = page.getByRole('dialog', { name: 'Modifier l’élément' });
    await expect(french.getByLabel('Tonalité')).toHaveValue('G');
    expect(
      await french.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
  });

  test('rehearses two keys around a service-specific cue and hides charts when Songs closes', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await saveDraft(page);
    const draft = page.url();
    const settings = await publishSong(page, root);
    await page.goto(draft);
    await page.getByRole('button', { name: 'Edit order' }).click();
    const order = page.getByRole('dialog', { name: 'Edit order' });
    await order.getByRole('button', { name: 'Add from library' }).click();
    const library = page.getByRole('dialog', { name: 'Add from library' });
    await library.getByRole('searchbox').fill('Rehearsed');
    await library.getByRole('button', { name: /Daybreak/u }).click();
    await order.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    await order.getByRole('button', { name: 'Edit item Daybreak' }).last().click();
    const editor = page.getByRole('dialog', { name: 'Edit item' });
    await editor.getByLabel('Key', { exact: true }).selectOption('D');
    await expect(editor.getByRole('region', { name: 'Preview' })).toContainText(
      '[D]Rehearsed words',
    );
    await editor.getByRole('button', { name: 'Apply changes' }).click();
    await order.getByRole('button', { name: 'Add item' }).click();
    const item = page.getByRole('dialog', { name: 'Add item' });
    await item.getByLabel('Title', { exact: true }).fill('Baptism');
    await item.getByLabel('Transition cue').fill('Lower lights');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await item.getByRole('button', { name: 'Add item' }).click();
    await order.getByRole('button', { name: 'Move Baptism up' }).click();
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();

    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Rehearsed words');
    await expect(music).not.toContainText('Baptism');
    await page.getByRole('article').getByRole('button', { name: /11:30/u }).click();
    await expect(music).toContainText('Baptism');
    await music.getByLabel('Capo', { exact: true }).selectOption('2');
    await music.getByRole('button', { name: 'Stage mode' }).click();
    await expect(dialog).toContainText('Capo 2 · Sounds in G');
    await expect(dialog).toContainText('Next · Baptism · Lower lights');
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toContainText('Lower lights');
    await expect(dialog).not.toContainText('Rehearsed words');
    await dialog.getByRole('button', { name: 'Next item' }).click();
    await expect(dialog).toContainText('Capo 0 · Sounds in D');
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect(music).toContainText('[D]Rehearsed words');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await settings.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Songs' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(music).not.toContainText('Rehearsed words');
    await page.reload();
    const detail = page.getByRole('article');
    await expect(detail.getByText('Daybreak', { exact: true })).toHaveCount(2);
    await expect(detail.getByText('G', { exact: true })).toBeVisible();
    await expect(detail.getByText('D', { exact: true })).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Import collection' })).toHaveCount(0);
    await settings.close();
  });

  test('adds a chart from Songs, imports a collection and adopts a new revision once', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await saveDraft(page);
    const draft = page.url();
    const settings = await publishSong(page, root);
    await settings.close();
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Add to plan' }).click();
    await expect(dialog.getByLabel('Upcoming')).toContainText('Sunday worship');
    await dialog.getByRole('button', { name: 'Add to plan' }).click();
    await expect(page.getByText('Song added to the plan')).toBeVisible();
    await page.getByRole('link', { name: 'Collections' }).click();
    await page.getByRole('button', { name: 'New collection' }).click();
    await dialog.getByLabel('Collection name').fill('Rehearsal');
    await dialog.getByRole('button', { name: 'Create collection' }).click();
    await page.getByRole('button', { name: 'Add from library' }).click();
    await dialog.getByRole('button', { name: /Daybreak/u }).click();
    await expect(dialog).toBeHidden();
    const collection = page.url();
    await page.goto(draft);
    await page.getByRole('button', { name: 'Import collection' }).click();
    await expect(dialog.getByLabel('Collection', { exact: true })).toContainText('Rehearsal');
    await dialog.getByRole('button', { name: 'Import collection' }).click();
    await expect(page.getByRole('article').getByText('Daybreak', { exact: true })).toHaveCount(2);

    await page.goto(collection);
    await page.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('menuitem', { name: 'Remove from collection' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
    await page.goto(`${root}/songs`);
    await page.getByRole('button', { name: 'Edit song' }).click();
    const edit = page.getByRole('form', { name: 'Edit song' });
    await edit.getByRole('button', { name: 'ChordPro source editor' }).click();
    await edit.getByLabel('Lyrics and chords').fill('[G]Updated lyrics');
    await edit.getByRole('button', { name: 'Publish revision' }).click();
    await expect(edit).toBeHidden();

    await page.goto(draft);
    await expect(page.getByRole('article').getByText('Daybreak', { exact: true })).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('button', { name: 'Edit order' }).click();
    await dialog.getByRole('button', { name: 'Edit item Daybreak' }).first().click();
    const item = page.getByRole('dialog', { name: 'Edit item' });
    await expect(item).toContainText('Rehearsed words');
    await item.getByLabel('Arrangement and version').selectOption({ label: 'Acoustic · v2 · G' });
    await expect(item).toContainText('Updated lyrics');
    expect(
      await item.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await item.getByRole('button', { name: 'Use this version' }).click();
    await item.getByRole('button', { name: 'Apply changes' }).click();
    await page.getByRole('button', { name: 'Save order' }).click();
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Updated lyrics');
    await music
      .getByRole('button', { name: /Daybreak/u })
      .last()
      .click();
    await expect(music).toContainText('Rehearsed words');
  });
});

test.describe('Planner without Songs', () => {
  test.use({ hasTouch: true });

  test('follows a manual order by keyboard and prints every service from Music', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Title (optional)').fill('A new beginning');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await saveDraft(page);
    const article = page.getByRole('article');
    await expect(page.locator('[data-palette="pine"] [data-private] article')).toBeVisible();
    await expect(article.getByRole('button', { name: 'Import collection' })).toHaveCount(0);
    await article.getByRole('button', { name: 'Edit order' }).press('Enter');
    const order = page.getByRole('dialog', { name: 'Edit order' });
    const add = order.getByRole('button', { name: 'Add item' });
    await expect(order.getByRole('button', { name: 'Add from library' })).toHaveCount(0);
    await add.press('Enter');
    const item = page.getByRole('dialog', { name: 'Add item' });
    const title = 'Sing together in the morning light and give thanks for another day';
    const cue = 'Wait for the reading to finish, then bring in the choir and the full band.';
    await item.getByLabel('Item type').selectOption('song');
    await item.getByLabel('Title', { exact: true }).fill(title);
    await item.getByLabel('Transition cue').fill(cue);
    await item.getByLabel('Key').fill('F♯');
    await item.getByLabel(/Duration/u).fill('4:30');
    const apply = item.getByRole('button', { name: 'Add item' });
    await apply.press('Enter');
    const readings = ['Psalm 23', 'Psalm 24', 'John 10', 'John 11', 'Romans 8', 'Romans 9'];
    // Each item is added through the same dialog to the preceding order.
    /* oxlint-disable no-await-in-loop */
    for (const reading of readings) {
      await add.click();
      await item.getByLabel('Item type').selectOption('reading');
      await item.getByLabel('Scripture reference').fill(reading);
      await item.getByLabel('Person or role').fill('Reader');
      await item.getByLabel(/Duration/u).fill('3');
      await item.getByLabel('Transition cue').fill('Pause for reflection before the response.');
      await item
        .getByLabel('Technical notes')
        .fill('Open the lectern microphone and show the passage.');
      if (reading === 'Romans 9') {
        await item.getByRole('checkbox', { name: '10:00' }).uncheck();
      }
      await apply.click();
    }
    /* oxlint-enable no-await-in-loop */
    await order.getByRole('button', { name: 'Save order' }).click();
    await expect(order).toBeHidden();
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`${root}/planner`);
    const row = page.getByRole('button', { name: /A new beginning/u });
    await row.press('Enter');
    const back = page.getByRole('button', { name: 'Back to plans' });
    await expect(back).toBeFocused();
    await back.press('Enter');
    await expect(row).toBeFocused();
    await row.press('Enter');
    await expect(article.getByRole('heading', { name: 'A new beginning' })).toBeVisible();
    await article.getByRole('button', { name: 'Member preview' }).press('Enter');
    await approve(page, 'Publish plan');
    await article.getByRole('tab', { name: 'Order' }).press('ArrowRight');
    const music = article.getByRole('tabpanel', { name: 'Music' });
    const song = music.getByRole('button', { name: /Sing together/u });
    await expect(song).toContainText(cue);
    await expect(song).toContainText('F♯');
    await expect(music).not.toContainText('Romans 9');
    expect(await song.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await music.getByRole('button', { name: 'Stage mode' }).press('Enter');
    await expect(dialog).toContainText(cue);
    await expect(dialog).toContainText('Next · Psalm 23');
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('heading', { name: 'Psalm 23' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: 'print' });
    await expect(music).toBeHidden();
    await Promise.all(
      readings.map(async (reading) => {
        await expect(
          article.getByText(reading, { exact: true }).filter({ visible: true }),
        ).toHaveCount(1);
      }),
    );
    await expect(article.getByText('Only 11:30')).toBeVisible();
    await expect(article.getByText('11:49:30', { exact: true })).toBeVisible();
    await expect(article.getByText('11:30 – 11:52:30')).toBeVisible();
    await expect(article.getByText('10:00 – 10:19:30')).toBeVisible();
    await expect(article.getByText(cue, { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Open draft' })).toBeHidden();
  });
});

test.describe('Volunteer scheduling', () => {
  test('requests help before publication and replaces a decline on a phone without Songs', async ({
    page,
    browser,
    request,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Title (optional)').fill('Private draft title');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await dialog.getByRole('button', { name: 'Add rehearsal' }).click();
    await dialog.getByLabel('Date', { exact: true }).fill('2030-02-27');
    await dialog.getByLabel('Rehearsal', { exact: true }).fill('19:00');
    await saveDraft(page);
    const draft = page.url();
    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const settings = await page.context().newPage();
    await settings.goto(`${root}/users`);
    await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
    await settings.getByRole('switch', { name: 'North' }).click();
    await expect(settings.getByRole('switch', { name: 'North' })).toBeChecked();
    await settings.goto(`${root}/churches`);
    await settings.getByRole('link', { name: 'North', exact: true }).click();
    await settings.getByRole('tab', { name: 'Member', exact: true }).click();
    const role = settings.getByRole('tabpanel', { name: 'member' });
    await role.getByRole('button', { name: /^Planner /u }).click();
    await role.getByRole('checkbox', { name: 'Read Service plans' }).check();
    await role.getByRole('button', { name: 'Save role' }).click();
    await expect(role.getByText('Saved', { exact: true })).toBeVisible();
    await settings.close();
    const inbox = `${root}/planner/my-schedule`;
    const forbidden = await reader.request.get(`${root}/planner/openings`);
    expect(forbidden.status()).toBe(404);
    const overviewResponse = await reader.goto(
      `${root}/planner/overview?from=2030-03-01&to=2030-03-30`,
    );
    await expect(reader.getByText('No services in this range')).toBeVisible();
    expect(await overviewResponse?.text()).not.toMatch(
      /Private draft title|Private rehearsal notes|musician@/u,
    );
    await expect(reader.getByRole('button', { name: 'Plan multiple services' })).toHaveCount(0);
    await expect(reader.getByRole('heading', { name: 'Volunteer workload' })).toHaveCount(0);
    await reader.goto(inbox);
    await reader.getByLabel('Date', { exact: true }).fill('2030-02-27');
    await reader.getByRole('button', { name: 'Add date' }).press('Enter');
    await expect(reader.getByRole('button', { name: 'Remove 2030-02-27' })).toBeVisible();
    await page.goto(draft);
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByLabel('Position', { exact: true }).fill('Keys');
    await page.getByLabel('Service time', { exact: true }).selectOption({ label: '11:30' });
    await page.getByRole('button', { name: 'Add position' }).press('Enter');
    const picker = page.getByLabel('Volunteer for Keys');
    await picker.selectOption({ label: 'Guest' });
    await page.getByRole('button', { name: 'Assign', exact: true }).press('Enter');
    await expect(page.getByText('Availability conflict')).toBeVisible();
    await reader.reload();
    await expect(reader.getByText('No upcoming requests')).toBeVisible();
    await page.getByRole('button', { name: 'Send request' }).press('Enter');
    await expect(page.getByText(/In app only · Email address unverified/u)).toBeVisible();
    await page.getByRole('button', { name: 'Send reminder' }).press('Enter');
    await expect(page.getByText(/Reminder · .*Email address unverified/u)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const response = await reader.goto(inbox);
    expect(await response?.text()).not.toMatch(/Private draft title|Private rehearsal notes/u);
    await expect(reader.getByRole('heading', { name: 'Keys' })).toBeVisible();
    await expect(reader.getByText('19:00', { exact: true })).toBeVisible();
    await expect(reader.getByText('11:30', { exact: true })).toBeVisible();
    await expect(reader.getByText('10:00', { exact: true })).toHaveCount(0);
    await expect(reader.getByText(/Reminder ·/u)).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Send verification email' })).toHaveCount(0);
    await expect(reader.getByRole('button', { name: 'View published plan' })).toHaveCount(0);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const localized = new URL(inbox);
    const translations = [
      ['fr', 'Accepter'],
      ['sv', 'Tacka ja'],
      ['ru', 'Принять'],
      ['en', 'Accept'],
    ] as const;
    // Keep the same authenticated volunteer and exercise each locale in sequence.
    /* oxlint-disable no-await-in-loop */
    for (const [locale, accept] of translations) {
      localized.pathname = `/${locale}${new URL(inbox).pathname}`;
      await reader.goto(localized.href);
      await expect(reader.getByRole('button', { name: accept, exact: true })).toBeVisible();
      expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
    }
    /* oxlint-enable no-await-in-loop */
    await reader.getByRole('button', { name: 'Decline' }).press('Enter');
    await expect(reader.getByText('Declined', { exact: true })).toBeVisible();
    await page.goto(`${root}/planner/openings`);
    await page.getByRole('button', { name: /Keys.*Declined/u }).click();
    await picker.selectOption({ label: 'Owner' });
    await page.getByRole('button', { name: 'Replace volunteer' }).click();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText('Awaiting response', { exact: true })).toBeVisible();
    await reader.reload();
    await expect(reader.getByText('No upcoming requests')).toBeVisible();
    await reader.close();
    await page.goto(inbox);
    await page.getByRole('button', { name: 'Accept', exact: true }).press('Enter');
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Create private link' }).press('Enter');
    const field = page.getByLabel('Private subscription URL');
    await expect(field).toBeVisible();
    const privateLink = await field.inputValue();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const feed = await request.get(privateLink);
    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toContain('text/calendar');
    expect(feed.headers()['cache-control']).toContain('private, no-store');
    const ics = await feed.text();
    expect(ics.match(/BEGIN:VEVENT/gu)).toHaveLength(2);
    expect(ics).toContain('DTSTART:20300303T163000Z');
    expect(ics).not.toMatch(/Private|notes|Guest|Owner|Grace|token=/u);
    await page.getByRole('button', { name: 'Replace private link' }).press('Enter');
    await expect(field).not.toHaveValue(privateLink);
    const replacement = await field.inputValue();
    const obsolete = await request.get(privateLink);
    expect(obsolete.status()).toBe(404);
    await page.getByRole('button', { name: 'Revoke link' }).press('Enter');
    await expect(page.getByText('Subscription revoked')).toBeVisible();
    const revoked = await request.get(replacement);
    expect(revoked.status()).toBe(404);
    expect(revoked.headers()['cache-control']).toContain('no-store');
    await page.goto(draft);
    await expect(page.getByText('1 of 1 confirmed')).toBeVisible();
    await page.getByRole('button', { name: 'Edit order' }).click();
    await dialog.getByRole('button', { name: 'Add item', exact: true }).click();
    const add = page.getByRole('dialog', { name: 'Add item' });
    await add.getByLabel('Title', { exact: true }).fill('Prelude');
    await add.getByLabel('Leader position').selectOption({ label: 'Keys · 11:30 · Owner' });
    await expect(add.getByLabel('Person or role')).toHaveValue('Owner');
    await add.getByRole('button', { name: 'Add item' }).click();
    await page.getByRole('button', { name: 'Save order' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Member preview' }).click();
    await approve(page, 'Publish plan');
    await page.getByRole('button', { name: /^11:30 –/u }).click();
    await expect(page.getByRole('article').getByText('Owner', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Volunteer for Keys')).toHaveCount(0);
    await page.goto(`${root}/planner/openings`);
    await expect(page.getByText('No unfilled positions')).toBeVisible();
  });
});

test.describe('Multi-week planning', () => {
  test('reviews a series, copies one item and rotates volunteers by keyboard on a phone', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Speaker').fill('Anna');
    await dialog.getByLabel('Worship leader').fill('Eli');
    await saveDraft(page);
    await page.getByLabel('Position', { exact: true }).fill('Piano');
    await page.getByRole('button', { name: 'Add position' }).press('Enter');
    await expect(page.getByLabel('Volunteer for Piano')).toBeVisible();
    await page.getByRole('button', { name: 'Edit order' }).press('Enter');
    const order = page.getByRole('dialog', { name: 'Edit order' });
    await order.getByRole('button', { name: 'Add item', exact: true }).press('Enter');
    const item = page.getByRole('dialog', { name: 'Add item' });
    await item.getByLabel('Item type').selectOption('song');
    await item.getByLabel('Title', { exact: true }).fill('Dawn');
    await item.getByLabel('Key').fill('G');
    await item.getByRole('button', { name: 'Add item' }).press('Enter');
    await order.getByRole('button', { name: 'Save order' }).press('Enter');
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Save as template' }).click();
    await dialog.getByLabel('Template name').fill('Early');
    await dialog.getByRole('button', { name: 'Save as template' }).click();
    await expect(page).toHaveURL(/planner\/templates$/u);
    await page.getByRole('link', { name: 'Overview', exact: true }).press('Enter');
    await expect(page).toHaveURL(`${root}/planner/overview`);
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByRole('button', { name: 'Plan multiple services' }).press('Enter');
    await dialog.getByLabel('Templates').selectOption({ label: 'Early' });
    await dialog.getByLabel('First service date').fill('2030-03-03');
    await dialog.getByLabel('Dates to review').fill('3');
    await dialog.getByLabel('Sermon series').fill('Freedom');
    await dialog.getByLabel('Season').fill('Lent');
    await dialog.getByRole('button', { name: 'Review dates' }).press('Enter');
    await expect(dialog.getByText('Already planned')).toBeVisible();
    await dialog.getByLabel('Theme').first().fill('Exodus');
    await dialog.getByLabel('Scripture').last().fill('Exodus 12');
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await dialog.getByRole('button', { name: 'Create drafts' }).press('Enter');
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText('Anna');
    await expect(cards.first()).toContainText('Eli');
    await expect(cards.nth(1)).toContainText('Exodus');
    await expect(cards.last()).toContainText('Exodus 12');
    await expect(cards.last()).toContainText('Music · Ready');
    const currentPeriod = new URL(page.url());
    const titles = [
      ['fr', 'Musique · Prête'],
      ['ru', 'Музыка · Готово'],
      ['sv', 'Musik · Klar'],
      ['en', 'Music · Ready'],
    ] as const;
    // Keep the period and authenticated editor while navigating between locales.
    /* oxlint-disable no-await-in-loop */
    for (const [locale, status] of titles) {
      const localized = new URL(currentPeriod);
      localized.pathname = `/${locale}${currentPeriod.pathname}`;
      await page.goto(localized.href);
      await expect(cards.last()).toContainText(status);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
    }
    /* oxlint-enable no-await-in-loop */
    await page.getByRole('button', { name: 'Rotate volunteers' }).press('Enter');
    await dialog.getByRole('checkbox', { name: 'Owner' }).press('Space');
    await dialog.getByRole('button', { name: 'Review dates' }).press('Enter');
    await expect(dialog.getByText('Planned changes · 3')).toBeVisible();
    await dialog.getByRole('button', { name: 'Assign volunteers' }).press('Enter');
    await expect(page.getByText('Volunteers assigned · No requests sent')).toBeVisible();
    await expect(page.getByText(/Assigned 3 · Pending 0/u)).toBeVisible();
    await page.getByRole('button', { name: 'Copy selected items' }).press('Enter');
    await dialog.getByLabel('Copy from').selectOption({ index: 1 });
    await dialog.getByLabel('Append to').selectOption({ index: 1 });
    await dialog.getByRole('checkbox', { name: /Dawn/u }).press('Space');
    await dialog.getByRole('button', { name: 'Append items · 1' }).press('Enter');
    await expect(cards.nth(1)).toContainText('Keys set · 2/2');
    await page.getByRole('button', { name: 'Next period' }).press('Enter');
    await expect(cards).toHaveCount(0);
    await page.getByRole('button', { name: 'Compare with previous period' }).press('Enter');
    await expect(cards).toHaveCount(3);
    await page.getByLabel('Sermon series').selectOption({ label: 'Freedom' });
    await expect(cards).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.setViewportSize({ width: 1200, height: 800 });
    const left = await cards.first().boundingBox();
    const right = await cards.last().boundingBox();
    expect(left?.y).toBe(right?.y);
    await cards.first().getByRole('link').press('Enter');
    await expect(page.getByLabel('Volunteer for Piano')).toBeVisible();
    await expect(page.getByText('Not requested')).toBeVisible();
  });
});
