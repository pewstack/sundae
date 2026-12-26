import { readFile } from 'node:fs/promises';
import type { Page, Request } from '@playwright/test';
import { expect, test } from '@playwright/test';
import {
  addChurch,
  joinOrganization,
  openChurches,
  signUpAndCreateOrganization,
} from './ChurchSetup';

const chart =
  '{start_of_verse: Verse 1}\n[G]Morning [D/F#]light\n{end_of_verse}\n{start_of_chorus: Final chorus}\n[Em7]Sing with [C]me\n{end_of_chorus}';

async function addPilotChurch(page: Page, name: string) {
  await addChurch(page, name);
  await page.getByRole('link', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Enable Songs' }).click();
  await expect(page.getByRole('button', { name: 'Disable Songs' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to churches' }).click();
  await expect(page.getByRole('button', { name: 'Add a church' })).toBeVisible();
}

// Settings keep their own URL regardless of which church is active, so
// entering its workspace takes a deliberate hop through the home link.
async function enterWorkspace(page: Page) {
  await page.getByRole('link', { name: 'Go to the workspace' }).click();
}

async function openLibrary(page: Page) {
  await signUpAndCreateOrganization(page);
  await openChurches(page);
  await addPilotChurch(page, 'North');
  const root = page.url().replace(/\/churches$/u, '');
  await enterWorkspace(page);
  const songs = page.getByRole('button', { name: 'Songs', exact: true });
  await expect(songs).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('No songs yet')).toBeVisible();
  return root;
}

async function publish(page: Page, title: string) {
  await page.getByRole('button', { name: 'New song' }).click();
  const editor = page.getByRole('form', { name: 'New song' });
  await editor.getByLabel('Title', { exact: true }).fill(title);
  await editor.getByLabel('Writer', { exact: true }).fill('Jo Reed');
  await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
  await editor.getByLabel('Lyrics and chords').fill(chart);
  await editor.getByRole('button', { name: 'Save song' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

async function prepareCollection(page: Page, titles: string[]) {
  await page.getByRole('link', { name: 'Collections' }).click();
  await expect(page.getByRole('heading', { name: 'Collections', exact: true })).toBeVisible();
  await expect(page.getByText('No collections yet')).toBeVisible();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'New collection' }).click();
  await expect(dialog.getByRole('radio', { name: 'Private' })).toBeChecked();
  await dialog.getByLabel('Collection name').fill('Friday');
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  // Each selection updates the collection version required by the next one.
  /* oxlint-disable no-await-in-loop */
  for (const title of titles) {
    await page.getByRole('button', { name: 'Add from library' }).click();
    await dialog.getByRole('button', { name: title }).click();
    await expect(dialog).toBeHidden();
  }
  /* oxlint-enable no-await-in-loop */
}

async function grantSongsRead(options: { page: Page; reader: Page; root: string; link: string }) {
  const { page, reader, root, link } = options;
  const settings = await page.context().newPage();
  await settings.goto(`${root}/users`);
  await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
  const membership = settings.getByRole('switch', { name: 'North' });
  await membership.click();
  await expect(membership).toBeChecked();
  const beforeGrant = await reader.request.get(link);
  expect(beforeGrant.status()).toBe(404);

  await settings.goto(`${root}/churches`);
  await settings.getByRole('link', { name: 'North', exact: true }).click();
  // The sidebar's roles link edits the organization. Songs reads the church's grant.
  await expect(settings).toHaveURL(/\/churches\/[^/]+$/u);
  await settings.goto(`${settings.url()}/permissions`);
  await settings.getByRole('tab', { name: 'Member', exact: true }).click();
  const member = settings.getByRole('tabpanel', { name: 'member' });
  await member.getByRole('button', { name: /^Songs /u }).click();
  const read = member.getByRole('checkbox', { name: 'Read Song library' });
  const save = member.getByRole('button', { name: 'Save role' });
  await read.check();
  await save.click();
  await expect(member.getByText('Saved', { exact: true })).toBeVisible();
  return { member, read, save, settings };
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
}

// A real two-page PDF, including byte offsets, so the offline test exercises the renderer.
function scorePdf() {
  const page =
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << >> /Contents 5 0 R >>';
  const content = '40 250 320 2 re f';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    page,
    page,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.6\n';
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (const [index, object] of objects.entries()) {
    xref += `${String(pdf.length).padStart(10, '0')} 00000 n \n`;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  return Buffer.from(
    `${pdf}${xref}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`,
  );
}

async function attachPdf(page: Page) {
  await page.getByRole('button', { name: 'Add file or link' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Display name').fill('Piano part');
  await dialog.getByLabel('File', { exact: true }).setInputFiles({
    name: 'part.pdf',
    mimeType: 'application/pdf',
    buffer: scorePdf(),
  });
  await dialog.getByRole('button', { name: 'Add file or link' }).click();
  const part = page.getByRole('link', { name: /Piano part/u });
  await expect(part).toBeVisible();
  const url = await part.getAttribute('href');
  if (!url) {
    throw new Error('Missing PDF path');
  }
  return url;
}

test.describe('Private annotations', () => {
  test('keeps private notes with a section across keys, layouts, stage and print', async ({
    page,
  }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Add private note' }).click();
    await dialog.getByLabel('Note location').selectOption('1');
    await dialog.getByLabel('Performance note').fill('Mute strings');
    await dialog.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await page.getByLabel('Key', { exact: true }).selectOption('A');
    await page.getByLabel('Capo', { exact: true }).selectOption('2');
    await page.getByRole('button', { name: 'Large text' }).click();
    const chorus = page.locator('article section').filter({ hasText: 'Final chorus' });
    await expect(chorus.getByText('Mute strings')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(chorus.getByText('Mute strings')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await dialog.getByRole('button', { name: /Verse 1/u }).click();
    await expect(dialog.getByText('Mute strings')).toBeHidden();
    await dialog.getByRole('button', { name: /Final chorus/u }).click();
    await dialog.getByText('Mute strings').click();
    await page.getByLabel('Performance note').fill('Let it ring');
    await page.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog.getByText('Let it ring')).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await chorus.getByText('Let it ring').click();
    await dialog.getByRole('button', { name: 'Delete mark' }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Add private note' })).toBeVisible();
    await expect(page.getByText('Let it ring')).toHaveCount(0);
  });

  test('reopens private PDF markup offline and syncs edits from stage', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachPdf(page);
    const markup = page.getByRole('button', { name: 'Mark up Piano part' });
    const dialog = page.getByRole('dialog', { name: 'Piano part' });
    const next = dialog.getByRole('button', { name: 'Next page' });
    await markup.click();
    await next.click();
    await expect(dialog.locator('canvas')).toBeVisible();
    await dialog.getByRole('button', { name: 'Text', exact: true }).click();
    await dialog.getByLabel('Performance note').fill('Solo');
    await dialog
      .getByRole('button', { name: /Tap to place/u })
      .click({ position: { x: 120, y: 120 } });
    await dialog.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog.getByRole('button', { name: /Edit mark 1/u })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await prepareCollection(page, ['Daybreak']);
    await page.getByRole('button', { name: 'Download for offline use' }).click();
    await expect(page.getByText('Available offline')).toBeVisible();
    await page.context().setOffline(true);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.reload();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await markup.click();
    await expect(dialog.locator('canvas')).toBeVisible();
    await expect(dialog.getByText('Solo')).toHaveCount(0);
    await next.click();
    await expect(dialog.getByText('Solo', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Zoom in' }).click();
    await dialog.getByRole('button', { name: /Edit mark 1/u }).click();
    await dialog.getByLabel('Performance note').fill('Duet');
    await dialog.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog.getByRole('button', { name: /Edit mark 1.*Duet/u })).toBeVisible();
    await dialog.getByRole('button', { name: 'Highlight' }).click();
    const surface = dialog.getByRole('button', { name: /Tap to place/u });
    await surface.press('ArrowRight');
    await surface.press('ArrowRight');
    await dialog.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog.locator('polyline')).toHaveCount(1);
    await checkWidth(page);
    await page.reload();
    await expect(page.getByText(/Private edits saved/u)).toBeVisible();
    await markup.click();
    await next.click();
    await expect(dialog.getByText('Duet', { exact: true })).toBeVisible();
    await expect(dialog.locator('polyline')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.context().setOffline(false);
    await expect(page.getByText(/Private edits saved/u)).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Open online' }).click();
    await expect(page.getByRole('button', { name: 'Refresh download' })).toBeVisible();
    await markup.click();
    await next.click();
    await expect(dialog.getByText('Duet', { exact: true })).toBeVisible();
    await expect(dialog.locator('polyline')).toHaveCount(1);
    await dialog.getByRole('button', { name: /Edit mark .*Highlight/u }).click();
    await dialog.getByRole('button', { name: 'Delete mark' }).click();
    await expect(dialog.locator('polyline')).toHaveCount(0);
    await expect(dialog.getByText('Duet', { exact: true })).toBeVisible();
  });
});

test.describe('Offline collections', () => {
  test('reopens downloaded pins and files after a reload and keeps stage mode steady on reconnect', async ({
    page,
    browser,
  }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachPdf(page);
    await publish(page, 'Evening');
    await prepareCollection(page, ['Daybreak', 'Evening', 'Daybreak']);
    const first = page.getByRole('button', { name: /^1 Daybreak/u });
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('combobox', { name: 'Key', exact: true }).selectOption('A');
    await page.getByRole('button', { name: 'Save to this collection' }).click();
    await expect(page.getByRole('button', { name: 'Save to this collection' })).toBeHidden();
    await page.getByRole('combobox', { name: 'Capo' }).selectOption('2');
    const prepare = page.getByRole('button', { name: 'Download for offline use' });
    await prepare.click();
    const available = page.getByText('Available offline', { exact: true });
    await expect(available).toBeVisible();

    const context = page.context();
    const leader = await browser.newPage({ storageState: await context.storageState() });
    await leader.goto(page.url());
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Offline collections' })).toBeVisible();
    await expect(page.getByText('G shapes · Capo 2 · Sounds in A')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit collection' })).toHaveCount(0);
    await page.getByText('Different key from A (1)').click();
    const file = page.getByRole('link', { name: /Piano part/u });
    await expect(file).toHaveAttribute('href', /^blob:/u);
    const contents = await file.evaluate(async (link: HTMLAnchorElement) => {
      const response = await fetch(link.href);
      return await response.text();
    });
    expect(contents).toContain('%PDF-');
    await page.setViewportSize({ width: 320, height: 720 });
    await checkWidth(page);
    await page.getByRole('button', { name: 'Stage mode' }).click();
    const stage = page.getByRole('dialog');
    await expect(stage).toContainText('Next · Evening');
    await leader.getByRole('button', { name: 'Options for Evening' }).click();
    await leader.getByRole('menuitem', { name: 'Move up' }).click();
    await expect(leader.getByRole('button', { name: /^1 Evening/u })).toBeVisible();
    await leader.close();
    await context.setOffline(false);
    await expect(page.getByText('Download out of date')).toBeAttached();
    await expect(stage).toContainText('Next · Evening');
    await page.keyboard.press('ArrowRight');
    await expect(stage.getByRole('heading', { name: 'Evening' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(stage).toContainText('G shapes · Capo 0 · Sounds in G');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Open online' }).click();
    await page.getByRole('button', { name: 'Refresh download' }).click();
    await expect(available).toBeVisible();
    await page.getByRole('button', { name: 'Remove download' }).click();
    await expect(prepare).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(/No download available/u)).toBeVisible();
    await expect(page.getByText(/Daybreak/u)).toHaveCount(0);
  });

  test('reports missing uploads and clears downloaded charts on sign out', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachPdf(page);
    await prepareCollection(page, ['Daybreak']);
    await page.route(
      '**/api/storage/**',
      async (route) => {
        await route.fulfill({ status: 404 });
      },
      { times: 1 },
    );
    await page.getByRole('button', { name: 'Download for offline use' }).click();
    await expect(page.getByText('Incomplete download')).toBeVisible();
    await expect(page.getByText('Missing files — Piano part')).toBeVisible();
    await page.getByRole('button', { name: 'Refresh download' }).click();
    await expect(page.getByText('Available offline')).toBeVisible();

    const context = page.context();
    const reader = await context.newPage();
    await context.setOffline(true);
    await reader.goto(page.url());
    await expect(reader.getByRole('heading', { name: 'Daybreak' })).toBeVisible();
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(reader.getByText(/No download available/u)).toBeVisible();
    await context.setOffline(true);
    await reader.reload();
    await expect(reader.getByText(/No download available/u)).toBeVisible();
    await expect(reader.getByText(/Daybreak/u)).toHaveCount(0);
  });

  test('removes offline access when a shared collection becomes private', async ({
    browser,
    page,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    await publish(page, 'Daybreak');
    await prepareCollection(page, ['Daybreak']);
    const edit = page.getByRole('button', { name: 'Edit collection' });
    const dialog = page.getByRole('dialog');
    await edit.click();
    await dialog.getByRole('radio', { name: 'Public' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    const link = page.url();
    const reader = await browser.newPage();
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const { settings } = await grantSongsRead({ page, reader, root, link });
    await reader.goto(link);
    await reader.getByRole('button', { name: 'Download for offline use' }).click();
    await expect(reader.getByText('Available offline')).toBeVisible();
    await reader.context().setOffline(true);
    await reader.reload();
    await reader.getByRole('button', { name: 'Stage mode' }).click();
    await expect(reader.getByRole('dialog')).toContainText('Daybreak');
    await edit.click();
    await dialog.getByRole('radio', { name: 'Private' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    await reader.context().setOffline(false);
    await expect(reader.getByText(/No download available/u)).toBeVisible();
    await expect(reader.getByRole('dialog')).toHaveCount(0);
    await reader.context().setOffline(true);
    await reader.reload();
    await expect(reader.getByText(/No download available/u)).toBeVisible();
    await reader.close();
    await settings.close();
  });
});

// Eight seconds of mono PCM silence. Each test creates its own recording.
function silentWav() {
  const size = 8 * 8000 * 2;
  const wav = Buffer.alloc(44 + size);
  wav.write('RIFF');
  wav.writeUInt32LE(size + 36, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16_000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(size, 40);
  return wav;
}

async function attachRecording(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add file or link' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Display name').fill(name);
  await dialog.getByLabel('File', { exact: true }).setInputFiles({
    name: 'silence.wav',
    mimeType: 'audio/wav',
    buffer: silentWav(),
  });
  await dialog.getByRole('button', { name: 'Add file or link' }).click();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

test.describe('Stage controls', () => {
  test('maps and tests keyboard pedals without playing or moving the chart', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachRecording(page, 'Guide');
    await prepareCollection(page, ['Daybreak', 'Daybreak']);
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    const stage = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await expect(stage.getByRole('button', { name: 'Start session' })).toHaveCount(0);
    await stage.getByRole('button', { name: 'Keyboard and pedals' }).click();
    const setup = page.getByRole('dialog', { name: 'Keyboard and pedals' });
    const probe = setup.getByRole('textbox', { name: 'Test mode' });
    await setup.getByRole('textbox', { name: 'Next song' }).press('PageDown');
    await expect(setup.getByRole('textbox', { name: 'Scroll down' })).toHaveValue('');
    await setup.getByRole('textbox', { name: 'Play or pause recording' }).press('Space');
    await setup.getByRole('textbox', { name: 'Metronome' }).press('k');
    await probe.press('Space');
    await expect(setup.getByRole('status')).toHaveText('Play or pause recording');
    await probe.press('PageDown');
    await expect(setup.getByRole('status')).toHaveText('Next song');
    expect(await setup.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await setup.getByRole('button', { name: 'Close' }).click();
    await expect(stage).toContainText('Song 1 of 2');
    await expect(stage.getByRole('button', { name: 'Play recording' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.reload();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await page.keyboard.press('Space');
    await expect(stage.getByRole('button', { name: 'Pause recording' })).toBeVisible();
    await page.keyboard.press('k');
    await expect(stage.getByRole('button', { name: 'Metronome' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('ArrowDown');
    await expect(stage.getByRole('heading', { name: 'Final chorus' })).toBeHidden();
    await stage.getByRole('spinbutton').press('ArrowUp');
    await expect(stage.getByRole('spinbutton')).toHaveValue('85');
    await stage.getByRole('button', { name: 'All sections' }).press('PageDown');
    await expect(stage).toContainText('Song 2 of 2');
    await checkWidth(page);
  });

  test('follows a live cue to the repeated chorus in the second appearance across accounts', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    await publish(page, 'Daybreak');
    await prepareCollection(page, ['Daybreak', 'Daybreak']);
    const leader = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Options for Daybreak' }).last().click();
    await page.getByRole('menuitem', { name: 'Edit section order' }).click();
    await leader.getByRole('button', { name: 'Repeat section · 2 · Final chorus' }).click();
    await leader.getByRole('button', { name: 'Save order' }).click();
    await expect(leader).toBeHidden();
    await page.getByRole('button', { name: 'Edit collection' }).click();
    await leader.getByRole('radio', { name: 'Public' }).click();
    await leader.getByRole('button', { name: 'Save changes' }).click();
    await expect(leader).toBeHidden();
    const link = page.url();
    const reader = await browser.newPage();
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const { read, save, member, settings } = await grantSongsRead({ page, reader, root, link });
    await reader.goto(link);
    const follower = reader.getByRole('dialog');
    await reader.getByRole('button', { name: /^2 Daybreak/u }).click();
    await reader.getByLabel('Key', { exact: true }).selectOption('A');
    await reader.getByLabel('Capo', { exact: true }).selectOption('2');
    await reader.getByRole('switch', { name: 'Large text' }).click();
    await reader.getByRole('button', { name: 'Add private note' }).click();
    await follower.getByLabel('Note location').selectOption('1');
    await follower.getByLabel('Performance note').fill('Mute strings');
    await follower.getByRole('button', { name: 'Save mark' }).click();
    await expect(follower).toBeHidden();
    await reader.getByRole('button', { name: 'Stage mode' }).click();
    await reader.setViewportSize({ width: 320, height: 720 });
    await expect(follower.getByRole('button', { name: 'Start session' })).toHaveCount(0);
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await leader.getByRole('button', { name: 'Start session' }).click();
    await expect(leader.getByText('Leading', { exact: true })).toBeVisible();
    const join = follower.getByRole('button', { name: 'Join session' });
    await join.click();
    await expect(follower).toContainText('Song 1 of 2');
    await page.keyboard.press('ArrowRight');
    await leader.getByRole('button', { name: 'Final chorus' }).last().click();
    const repeat = follower.getByRole('heading', { name: '3 Final chorus' });
    await expect(repeat).toBeVisible();
    await expect(follower).toContainText('Song 2 of 2');
    await expect(follower.getByRole('button', { name: 'Final chorus' }).last()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(follower.getByRole('heading', { name: '2 Final chorus' })).toBeHidden();
    await expect(follower).toContainText('G shapes · Capo 2 · Sounds in A');
    await expect(follower.getByText('Mute strings')).toBeVisible();
    const display = follower.getByRole('button', { name: 'My display settings' });
    await display.click();
    await expect(follower.getByRole('switch', { name: 'Large text' })).toBeChecked();
    await display.click();
    await expect(leader.getByText('Mute strings')).toHaveCount(0);
    await expect(leader).toContainText('G shapes · Capo 0 · Sounds in G');
    await checkWidth(reader);

    await reader.keyboard.press('ArrowLeft');
    await expect(follower).toContainText('Following paused');
    await page.keyboard.press('ArrowUp');
    await expect(leader.getByRole('heading', { name: '2 Final chorus' })).toBeVisible();
    await expect(follower).toContainText('Song 1 of 2');
    await follower.getByRole('button', { name: 'Resume following' }).click();
    await expect(follower.getByRole('heading', { name: '2 Final chorus' })).toBeVisible();
    await reader.context().setOffline(true);
    await expect(follower).toContainText('Connection lost');
    await page.keyboard.press('ArrowDown');
    await reader.context().setOffline(false);
    await expect(repeat).toBeVisible();
    await follower.getByRole('button', { name: 'Leave session' }).click();
    await expect(join).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await join.click();
    await expect(follower).toContainText('Song 1 of 2');
    await leader.getByRole('button', { name: 'End session' }).click();
    await expect(follower).toContainText('Session ended');

    await leader.getByRole('button', { name: 'Start session' }).click();
    await expect(leader).toContainText('Leading');
    await join.click();
    await expect(follower).toContainText('Following');
    await read.uncheck();
    await save.click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await expect(follower).toBeHidden();
    await expect(reader.getByText(/Songs is unavailable/u)).toBeVisible();
    await reader.close();
    await settings.close();
  });
});

test.describe('Chart practice', () => {
  test('seeks and repeats a saved passage on just the selected recording', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachRecording(page, 'Alto');
    await attachRecording(page, 'Tenor');
    const practice = page.getByRole('region', { name: 'Practice' });
    const tracks = practice.getByRole('combobox', { name: 'Recording' });
    const seek = practice.getByRole('slider', { name: 'Recording position' });
    const play = practice.getByRole('button', { name: 'Play recording' });
    const active = practice.getByRole('button', { name: 'Passage loop active' });
    await tracks.selectOption({ label: 'G · Alto' });
    await play.click();
    await expect(seek).toHaveAttribute('max', '8');
    await practice.getByRole('button', { name: 'Pause recording' }).click();
    await practice.getByRole('button', { name: 'Passage loop' }).click();
    await seek.fill('1');
    await practice.getByRole('button', { name: /Set loop start/u }).click();
    const save = practice.getByRole('button', { name: 'Save loop' });
    await expect(save).toBeDisabled();
    await seek.fill('2');
    await practice.getByRole('button', { name: /Set loop end/u }).click();
    await save.click();
    await expect(seek).toHaveValue('1');
    await play.click();
    const currentTime = async () => Number(await seek.inputValue());
    await expect.poll(currentTime, { intervals: [50] }).toBeGreaterThan(1.5);
    await expect.poll(currentTime, { intervals: [50] }).toBeLessThan(1.5);
    await tracks.selectOption({ label: 'G · Tenor' });
    await expect(play).toBeVisible();
    await play.click();
    await expect(seek).toBeVisible();
    await expect(active).toBeHidden();
    await page.reload();
    await tracks.selectOption({ label: 'G · Alto' });
    await play.click();
    await active.click();
    await expect(practice.getByText('Loop saved in this browser.')).toBeVisible();
    await practice.getByRole('button', { name: 'Clear loop' }).click();
    await expect(active).toBeHidden();
    await page.reload();
    await tracks.selectOption({ label: 'G · Alto' });
    await play.click();
    await expect(seek).toBeVisible();
    await expect(active).toBeHidden();
  });

  test('plays a downloaded take beside the stage chart and resets on the next song', async ({
    page,
  }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await attachRecording(page, 'Guide');
    await publish(page, 'Evening');
    await prepareCollection(page, ['Daybreak', 'Evening']);
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    const practice = page.getByRole('region', { name: 'Practice' });
    const play = practice.getByRole('button', { name: 'Play recording' });
    const seek = practice.getByRole('slider');
    const click = practice.getByRole('button', { name: 'Metronome' });
    const tempo = practice.getByRole('spinbutton');
    const request = page.waitForRequest(/\/api\/storage\/.+\.wav\?/u);
    await play.click();
    const recording = await request;
    expect(recording.url()).toMatch(/collectionId=.+&entryId=/u);
    await expect(seek).toBeVisible();
    await page.getByRole('button', { name: 'Download for offline use' }).click();
    await expect(page.getByText('Available offline', { exact: true })).toBeVisible();
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Offline collections' })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 640 });
    await play.click();
    await expect(seek).toBeVisible();
    await checkWidth(page);
    await page.getByRole('button', { name: 'Stage mode' }).click();
    const stage = page.getByRole('dialog');
    await expect(play).toBeVisible();
    await play.click();
    await expect(seek).toBeVisible();
    await seek.press('ArrowRight');
    await expect(tempo).toHaveValue('84');
    await expect(practice).toContainText('4/4');
    await tempo.fill('180');
    await tempo.press('ArrowUp');
    await expect(tempo).toHaveValue('181');
    await click.click();
    await expect(click).toHaveAttribute('aria-pressed', 'true');
    await expect(click).toHaveText(/[1-4]/u);
    await practice.getByRole('button', { name: 'Passage loop' }).click();
    await expect(stage.getByRole('heading', { name: 'Verse 1' })).toBeInViewport();
    expect(await practice.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBeTruthy();
    await page.keyboard.press('ArrowRight');
    await expect(stage.getByRole('heading', { name: 'Evening' })).toBeVisible();
    await expect(play).toBeHidden();
    await expect(click).toHaveAttribute('aria-pressed', 'false');
    await expect(tempo).toHaveValue('84');
    await click.click();
    await page.keyboard.press('Escape');
    await expect(stage).toBeHidden();
    await expect(click).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('Songs attachments', () => {
  test('matches fixed files by sounding key and removes the stored part', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    const pdf = await attachPdf(page);
    expect(pdf).toMatch(/^\/api\/storage\/org\/.+\/church\/.+\/song-file\/.+\.pdf\?revisionId=/u);
    const response = await page.request.get(pdf);
    expect(response.status()).toBe(200);
    expect(response.headers()).toMatchObject({
      'content-type': 'application/pdf',
      'cache-control': 'private, no-store',
    });
    expect(await response.text()).toContain('%PDF-');
    await page.getByLabel('Capo', { exact: true }).selectOption('2');
    const part = page.getByRole('link', { name: /Piano part/u });
    await expect(part).toBeVisible();
    await page.getByLabel('Key', { exact: true }).selectOption('A');
    await expect(part).toBeHidden();
    await page.getByText('Different key from A (1)').click();
    await expect(part).toContainText('PDF · G');

    await page.setViewportSize({ width: 320, height: 720 });
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Add file or link' }).click();
    await dialog.getByLabel('Display name').fill('Choir notes');
    await dialog.getByLabel('Type', { exact: true }).selectOption('link');
    await dialog.getByLabel('Sounding key').selectOption('');
    await dialog.getByLabel('HTTPS address').fill('http://example.org/choir');
    await dialog.getByRole('button', { name: 'Add file or link' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByLabel('HTTPS address').fill('https://example.org/choir');
    await dialog.getByRole('button', { name: 'Add file or link' }).click();
    const reference = page.getByRole('link', { name: /Choir notes/u });
    await expect(reference).toHaveAttribute('href', 'https://example.org/choir');
    await expect(reference).toHaveAttribute('rel', 'noopener noreferrer');
    await checkWidth(page);
    await page.reload();
    await page.getByRole('button', { name: 'Remove “Piano part”' }).click();
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(part).toBeHidden();
    const removed = await page.request.get(pdf);
    expect(removed.status()).toBe(404);
    await expect(reference).toBeVisible();
  });
});

test.describe('Collection section order', () => {
  test('repeats a chorus in one appearance through rehearsal, print and offline stage', async ({
    page,
  }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await prepareCollection(page, ['Daybreak', 'Daybreak']);
    const options = page.getByRole('button', { name: 'Options for Daybreak' }).first();
    const dialog = page.getByRole('dialog');
    const headings = page.locator('article section h3');
    const original = ['Verse 1', 'Final chorus'];
    const custom = ['1 Final chorus', '2 Verse 1', '3 Final chorus'];
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    await options.click();
    await page.getByRole('menuitem', { name: 'Edit section order' }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await dialog.getByRole('button', { name: 'Omit section · 1 · Verse 1' }).click();
    await expect(dialog.getByRole('button', { name: /Omit section/u })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Restore 1 · Verse 1' }).click();
    await dialog.getByRole('button', { name: 'Repeat section · 1 · Final chorus' }).click();
    await dialog.getByRole('button', { name: 'Move down · 2 · Final chorus' }).click();
    await expect(dialog.getByRole('region', { name: 'Preview' }).locator('section h3')).toHaveText(
      custom,
    );
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    await checkWidth(page);
    await dialog.getByRole('button', { name: 'Save order' }).click();
    await expect(dialog).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload();
    await expect(headings).toHaveText(custom);
    await page.getByRole('button', { name: /^2 Daybreak/u }).click();
    await expect(headings).toHaveText(original);
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    const choruses = dialog.getByRole('button', { name: 'Final chorus' });
    await choruses.last().click();
    await expect(choruses.last()).toHaveAttribute('aria-pressed', 'true');
    await dialog.getByRole('button', { name: 'Add private note' }).click();
    await expect(page.getByLabel('Note location')).toHaveValue('1');
    await page.getByLabel('Performance note').fill('Mute strings');
    await page.getByRole('button', { name: 'Save mark' }).click();
    await expect(dialog.getByRole('button', { name: /Mute strings/u })).toBeVisible();
    await choruses.last().press('ArrowUp');
    await expect(dialog.getByRole('heading', { name: '2 Verse 1' })).toBeVisible();
    await expect(dialog.getByText('Mute strings')).toBeHidden();
    await page.keyboard.press('ArrowUp');
    await expect(choruses.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByText('Mute strings')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Mute strings')).toHaveCount(2);
    await page.emulateMedia({ media: 'print' });
    await expect(headings).toHaveText(custom);
    await expect(page.getByText('Mute strings').first()).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Download for offline use' }).click();
    await expect(page.getByText('Available offline')).toBeVisible();
    await page.context().setOffline(true);
    await page.reload();
    await expect(headings).toHaveText(custom);
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await choruses.last().click();
    await expect(dialog.getByRole('heading', { name: '3 Final chorus' })).toBeVisible();
    await expect(dialog.getByText('Mute strings')).toBeVisible();
  });

  test('resets one copy and warns before adopting a changed chart', async ({ page }) => {
    test.slow();
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await prepareCollection(page, ['Daybreak']);
    const options = page.getByRole('button', { name: 'Options for Daybreak' });
    const dialog = page.getByRole('dialog');
    const edit = page.getByRole('menuitem', { name: 'Edit section order' });
    const save = dialog.getByRole('button', { name: 'Save order' });
    const headings = page.locator('article section h3');
    await options.click();
    await edit.click();
    await dialog.getByRole('button', { name: 'Omit section · 1 · Verse 1' }).click();
    await save.click();
    await expect(headings).toHaveText(['1 Final chorus']);
    await page.getByRole('button', { name: 'Duplicate collection' }).click();
    await dialog.getByRole('button', { name: 'Duplicate collection' }).click();
    const collection = page.getByRole('combobox', { name: 'Collection' });
    await expect(collection.locator('option:checked')).toHaveText('Copy of Friday · Private');
    await expect(headings).toHaveText(['1 Final chorus']);
    await options.click();
    await edit.click();
    await dialog.getByRole('button', { name: 'Reset to original' }).click();
    await save.click();
    await expect(headings).toHaveText(['Verse 1', 'Final chorus']);
    await page.getByRole('link', { name: 'Song library' }).click();
    await expect(headings).toHaveText(['Verse 1', 'Final chorus']);
    await page.getByRole('button', { name: 'Edit song' }).click();
    const editor = page.getByRole('form', { name: 'Edit song' });
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await editor.getByLabel('Lyrics and chords').fill('# Intro\nLight\n# Ending\nDaybreak');
    await editor.getByRole('button', { name: 'Publish revision' }).click();
    await expect(headings).toHaveText(['Intro', 'Ending']);
    await page.getByRole('link', { name: 'Collections' }).click();
    await collection.selectOption({ label: 'Friday · Private' });
    await expect(headings).toHaveText(['1 Final chorus']);
    await options.click();
    await page.getByRole('menuitem', { name: 'Change version' }).click();
    await dialog.getByRole('combobox').selectOption({ label: 'Acoustic · v2 · G' });
    await expect(dialog.getByText(/will reset the section order/u)).toBeVisible();
    await dialog.getByRole('button', { name: 'Apply to this collection' }).click();
    await expect(headings).toHaveText(['Intro', 'Ending']);
  });
});

test.describe('Songs usage', () => {
  test('saves a combined search and updates it after recording and correcting a use', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    const link = page.url();
    await publish(page, 'Daybreak');
    await page.getByRole('button', { name: 'Edit details' }).click();
    const editor = page.getByRole('form', { name: 'Edit song' });
    await editor.getByLabel('CCLI song number').fill('012345');
    await editor.getByLabel('Source', { exact: true }).fill('Notebook');
    await editor.getByRole('button', { name: 'Add tag' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Tag', { exact: true }).fill('Morning');
    await dialog.getByLabel('Tag', { exact: true }).press('Enter');
    await editor.getByRole('button', { name: 'Publish revision' }).click();
    await expect(page.getByRole('heading', { name: 'Daybreak' })).toBeVisible();
    const filters = page.getByRole('button', { name: 'Filter songs' });
    await page.getByRole('searchbox').fill('sing with me');
    await filters.click();
    await dialog.getByLabel('Tags (separate with commas)').fill('Morning');
    await dialog.getByLabel('Meter').fill('4/4');
    await dialog.getByLabel('Minimum bpm').fill('80');
    await dialog.getByRole('checkbox', { name: 'Never used' }).check();
    await dialog.getByLabel('Search name').fill('New songs');
    await dialog.getByRole('button', { name: 'Save search' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: /Filters \(4\)/u })).toBeVisible();
    await page.reload();
    await filters.click();
    await dialog.getByText('My saved searches').click();
    await dialog.getByRole('button', { name: 'New songs', exact: true }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('sing with me');
    expect(page.url()).not.toContain('Morning');
    await page.getByRole('button', { name: /^Daybreak/u }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('button', { name: 'Usage history' }).click();
    await expect(dialog.getByText('No uses recorded in this period.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Record use' }).click();
    await expect(dialog.getByLabel('CCLI song number')).toHaveValue('012345');
    await expect(dialog.getByLabel('Source')).toHaveValue('Notebook');
    await dialog.getByLabel('Date used').fill('2025-01-15');
    await dialog.getByLabel('Key used').selectOption('A');
    await dialog.getByLabel('Print copies').fill('10');
    await dialog.getByLabel('Projections').fill('1');
    await checkWidth(page);
    await dialog.getByRole('button', { name: 'Save use' }).click();
    await expect(dialog.getByText('Print copies 10', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Correct use' }).click();
    await dialog.getByLabel('Print copies').fill('12');
    await dialog.getByRole('button', { name: 'Save use' }).click();
    await expect(dialog.getByText('Print copies 12', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Back to list' }).click();
    await filters.click();
    await dialog.getByText('My saved searches').click();
    await dialog.getByRole('button', { name: 'New songs', exact: true }).click();
    await expect(page.getByText('No matching songs')).toBeVisible();
    await page.getByRole('button', { name: 'Licensing report' }).click();
    await dialog.getByLabel('From', { exact: true }).fill('2025-01-16');
    await expect(dialog.getByText('No uses recorded in this period.')).toBeVisible();
    await dialog.getByLabel('From', { exact: true }).fill('2025-01-15');
    await dialog.getByLabel('Through', { exact: true }).fill('2025-01-15');
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.url()).toMatch(/\/api\/storage\/org\/.+\/church\/.+\/song-report\/.+\.csv$/u);
    const csv = await readFile(await file.path(), 'utf-8');
    expect(csv).toContain('"2025-01-15","Daybreak","Acoustic","2","A","Jo Reed"');
    expect(csv).toContain('"012345","","Notebook","12","1","0","0"');
    await checkWidth(page);

    const reader = await browser.newPage();
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const { settings } = await grantSongsRead({ page, reader, root, link });
    await reader.goto(link);
    await reader.getByRole('button', { name: 'Usage history' }).click();
    const history = reader.getByRole('dialog');
    await expect(history.getByText('Print copies 12', { exact: false })).toBeVisible();
    await expect(history.getByRole('button', { name: 'Record use' })).toHaveCount(0);
    await expect(history.getByRole('button', { name: 'Correct use' })).toHaveCount(0);
    await reader.keyboard.press('Escape');
    await expect(reader.getByRole('button', { name: 'Licensing report' })).toHaveCount(0);
    const denied = await reader.request.get(file.url());
    expect(denied.status()).toBe(404);
    await settings.close();
    await reader.close();
  });
});

test.describe('Songs', () => {
  test('restores a chart outside the latest search on browser Back', async ({ page }) => {
    await openLibrary(page);
    await publish(page, 'Dawn');
    await publish(page, 'Evening');
    await page.getByRole('button', { name: /^Dawn/u }).click();
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
    await page.getByRole('button', { name: /^Evening/u }).click();
    await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
    const search = page.getByRole('searchbox');
    await search.fill('Evening');
    await expect(page.getByRole('button', { name: /^Dawn/u })).toBeHidden();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
    await expect(search).toHaveValue('');
    await page.goForward();
    await expect(search).toHaveValue('Evening');
    await expect(search).toBeFocused();
  });

  test('restores private searches and focus for separate visits to the same filtered URL', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'Dawn');
    const search = page.getByRole('searchbox');
    const recent = page.getByRole('tab', { name: 'Recent' });
    const order = page.getByRole('button', { name: 'Reverse order' });
    const dawn = page.getByRole('button', { name: /^Dawn/u });
    const library = new URL(page.url());
    const requests: Request[] = [];
    page.on('request', (request) => {
      requests.push(request);
    });
    await search.fill('sing with me');
    await recent.click();
    await order.click();
    await page.getByRole('button', { name: 'Filter songs' }).click();
    await page.getByRole('dialog').getByLabel('Original key').selectOption('G');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/songs\?key=G&tab=recent&order=desc$/u);
    const filtered = page.url();
    await dawn.click();
    await expect(page).toHaveURL(/\?song=/u);
    await search.fill('morning light');
    await expect(page).toHaveURL(filtered);
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-busy', 'false');
    const stored = await page.evaluate(() =>
      JSON.stringify([window.history.state, localStorage, sessionStorage]),
    );
    expect(stored).not.toContain('morning light');
    expect(stored).not.toContain('sing with me');

    await page.goBack();
    await expect(search).toHaveValue('sing with me');
    await expect(dawn).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/\/songs\?tab=recent&order=desc$/u);
    await expect(page.getByRole('button', { name: /Key G ×/u })).toBeHidden();
    await page.goBack();
    await expect(order).toHaveAttribute('aria-pressed', 'false');
    await expect(recent).toHaveAttribute('aria-selected', 'true');
    await page.goBack();
    await expect(page.getByRole('tab', { name: 'All songs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.goForward();
    await expect(recent).toHaveAttribute('aria-selected', 'true');
    await page.goForward();
    await page.goForward();
    await expect(page).toHaveURL(filtered);
    await expect(dawn).toBeFocused();
    await page.goForward();
    await expect(search).toHaveValue('morning light');
    await expect(search).toBeFocused();
    await page.getByRole('link', { name: 'Collections' }).click();
    await expect(page.getByText('No collections yet')).toBeVisible();
    await page.goBack();
    await expect(search).toHaveValue('morning light');
    await expect(search).toBeFocused();
    // Next can dispatch a queued read through Collections after the route changes.
    // The lyrics must travel only in the body of this church's library read action.
    const lyrics = /morning( |\+|%20)light|sing( |\+|%20)with/iu;
    const actions = new Set<string>();
    for (const request of requests) {
      const headers = request.headers();
      expect([request.url(), ...Object.values(headers)].join('\n')).not.toMatch(lyrics);
      const body = request.postData() ?? '';
      if (lyrics.test(body)) {
        const url = new URL(request.url());
        expect(request.method()).toBe('POST');
        expect(url.origin).toBe(library.origin);
        expect([library.pathname, `${library.pathname}/collections`]).toContain(url.pathname);
        expect(body).toContain('"section":"library"');
        expect(headers['next-action']).toBeTruthy();
        actions.add(headers['next-action'] ?? '');
      }
    }
    expect(actions.size).toBe(1);
    await page.reload();
    await expect(search).toHaveValue('');
    await expect(recent).toHaveAttribute('aria-selected', 'true');
    await expect(order).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /Key G ×/u })).toBeVisible();
  });

  test('closes the public collection editor when Back selects a private collection', async ({
    page,
  }) => {
    await openLibrary(page);
    await prepareCollection(page, []);
    const dialog = page.getByRole('dialog');
    const picker = page.getByRole('combobox', { name: 'Collection' });
    await page.getByRole('button', { name: 'New collection' }).click();
    await dialog.getByLabel('Collection name').fill('Sunday');
    await dialog.getByRole('radio', { name: 'Public' }).click();
    await dialog.getByRole('button', { name: 'Create collection' }).click();
    await expect(picker.locator('option:checked')).toHaveText('Sunday · Public');
    await picker.selectOption({ label: 'Friday · Private' });
    await expect(page.getByRole('button', { name: 'Share link' })).toBeHidden();
    await picker.selectOption({ label: 'Sunday · Public' });
    const edit = page.getByRole('button', { name: 'Edit collection' });
    await edit.click();
    await expect(dialog.getByRole('radio', { name: 'Public' })).toBeChecked();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await edit.click();
    await expect(dialog.getByLabel('Collection name')).toHaveValue('Friday');
    await expect(dialog.getByRole('radio', { name: 'Private' })).toBeChecked();
  });

  test('rehearses a repeat in another key and keeps a duplicate and the library unchanged', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'New dawn');
    await publish(page, 'River song');
    await prepareCollection(page, ['New dawn', 'River song', 'New dawn']);
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Duplicate collection' }).click();
    await expect(dialog.getByRole('radio', { name: 'Private' })).toBeChecked();
    await dialog.getByRole('radio', { name: 'Public' }).click();
    await dialog.getByLabel('Collection name').fill('Last week');
    await dialog.getByRole('button', { name: 'Duplicate collection' }).click();
    const collection = page.getByRole('combobox', { name: 'Collection' });
    await expect(collection.locator('option:checked')).toHaveText('Last week · Public');
    await collection.selectOption({ label: 'Friday · Private' });
    const key = page.getByRole('combobox', { name: 'Key', exact: true });
    await key.selectOption('A');
    await expect(page.getByText('E/G♯', { exact: true })).toBeVisible();
    await expect(page.getByText('F♯m7', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save to this collection' }).click();
    await expect(page.getByRole('button', { name: /^1 New dawn/u })).toContainText('A');
    await expect(page.getByRole('button', { name: 'Save to this collection' })).toBeHidden();
    await page.reload();
    await expect(key).toHaveValue('A');
    await page.getByRole('combobox', { name: 'Capo' }).selectOption('2');
    const part = page
      .getByRole('article')
      .getByText('G shapes · Capo 2 · Sounds in A', { exact: true });
    await expect(part).toBeVisible();
    await expect(page.getByText('D/F#', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Print chart' }).click();
    await expect(dialog.getByLabel('Paper size')).toHaveValue('A4');
    await dialog.getByLabel('Paper size').selectOption('letter');
    await page.evaluate(() => {
      window.print = () => {
        document.documentElement.dataset.printed = 'yes';
      };
    });
    await dialog.getByRole('button', { name: 'Open print preview' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
    await page.emulateMedia({ media: 'print' });
    await expect(collection).toBeHidden();
    await expect(part).toBeVisible();
    await expect(page.getByText(/Acoustic · Original key G/u)).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await dialog.getByRole('button', { name: 'Final chorus' }).click();
    await expect(dialog.getByRole('heading', { name: 'Verse 1' })).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('heading', { name: 'River song' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Next song' }).click();
    await expect(dialog.getByText('G shapes · Capo 0 · Sounds in G')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^3 New dawn/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await collection.selectOption({ label: 'Last week · Public' });
    await expect(key).toHaveValue('G');
    await page.getByRole('link', { name: 'Song library' }).click();
    await expect(key).toHaveValue('G');
  });

  test('keeps the stage order during a remote reorder and follows the selected entry on refresh', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await publish(page, 'Evening');
    await prepareCollection(page, ['Daybreak', 'Evening']);
    await page.getByRole('button', { name: /^1 Daybreak/u }).click();
    await expect(page).toHaveURL(/\?song=/u);
    await page.getByRole('button', { name: 'Stage mode' }).click();
    const stage = page.getByRole('dialog');
    await expect(stage).toContainText('Next · Evening');

    const leader = await page.context().newPage();
    await leader.goto(page.url());
    await leader.getByRole('button', { name: 'Options for Evening' }).click();
    await leader.getByRole('menuitem', { name: 'Move up' }).click();
    await expect(leader.getByRole('button', { name: /^1 Evening/u })).toBeVisible();
    await leader.close();

    // Returning to Stage and saving a personal setting must both keep the live set intact.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const settings = stage.getByRole('button', { name: 'My display settings' });
    await settings.click();
    await stage.getByRole('combobox', { name: 'Capo' }).selectOption('2');
    await expect(stage).toContainText('F shapes · Capo 2 · Sounds in G');
    await settings.click();
    await page.keyboard.press('ArrowRight');
    await expect(stage.getByRole('heading', { name: 'Evening' })).toBeVisible();
    await expect(stage).toContainText('Song 2 of 2');
    await expect(stage).toContainText('G shapes · Capo 0 · Sounds in G');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^2 Evening/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByRole('button', { name: /^1 Evening/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: /^2 Daybreak/u }).click();
    await expect(page.getByRole('combobox', { name: 'Capo' })).toHaveValue('2');
  });

  test('previews and recovers a song with chords, sections and tags', async ({ page }) => {
    await openLibrary(page);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    await editor.getByLabel('Title', { exact: true }).fill('First rays');
    const line = editor.getByRole('textbox', { name: 'Lyrics, line 1' });
    await line.fill('Morning comes');
    const lane = editor.getByRole('button', { name: /Add chord on line 1/u });
    await lane.focus();
    await lane.press('ArrowRight');
    await lane.press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: 'Em', exact: true }).click();
    const chord = editor.getByRole('button', { name: 'Edit Em on line 1' });
    await expect(chord).toBeVisible();
    await editor.getByRole('button', { name: 'Undo' }).click();
    await expect(chord).toBeHidden();
    await editor.getByRole('button', { name: 'Redo' }).click();
    await expect(chord).toBeVisible();
    await line.selectText();
    await line.press('ArrowRight');
    await line.press('Enter');
    const second = editor.getByRole('textbox', { name: 'Lyrics, line 2' });
    await expect(second).toBeFocused();
    await second.fill('The sky is gold');
    await editor.getByRole('button', { name: 'Chorus', exact: true }).click();
    await line.fill('Sing together');
    await editor.getByRole('button', { name: 'Add tag' }).click();
    const tag = page.getByRole('dialog').getByRole('textbox', { name: 'Tag' });
    await tag.fill('Morning');
    await tag.press('Enter');
    await editor.getByRole('button', { name: 'Preview' }).click();
    await expect(editor.getByRole('heading', { name: 'Verse 1' })).toBeVisible();
    await expect(editor.getByRole('heading', { name: 'Chorus' })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Restore edits' }).click();
    await expect(line).toHaveValue('Morning comes');
    await expect(editor.getByRole('button', { name: 'Remove Morning' })).toBeVisible();
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await expect(editor.getByLabel('Lyrics and chords')).toHaveValue(
      '{tags: Morning}\n{start_of_verse: Verse 1}\nM[Em]orning comes\nThe sky is gold\n{end_of_verse}\n{start_of_chorus: Chorus}\nSing together\n{end_of_chorus}',
    );
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(chord).toBeVisible();
    await checkWidth(page);
    await editor.getByRole('button', { name: 'Save song' }).click();
    await expect(page.getByRole('heading', { name: 'First rays' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit song' }).click();
    const revision = page.getByRole('form', { name: 'Edit song' });
    await expect(revision.getByRole('button', { name: 'Remove Morning' })).toBeVisible();
    await revision.getByRole('textbox', { name: 'Lyrics, line 1' }).fill('Morning comes again');
    await revision.getByRole('button', { name: 'Preview' }).click();
    await expect(revision.getByRole('heading', { name: 'Chorus' })).toBeVisible();
    await checkWidth(page);
    await revision.getByRole('button', { name: 'Publish revision' }).click();
    await expect(page.getByRole('article')).toContainText('comes again');
  });

  test('round-trips an imported ChordPro chart through visual edits and a revision', async ({
    page,
  }) => {
    await openLibrary(page);
    const source = [
      '{t: Dawn}',
      '{key: G}',
      '{sov: Verse A}',
      '{c: Gently}',
      '[D/F#]Daybreak',
      '{x_custom: 42}',
      '{eov}',
      '',
      '{soc}',
      '[G]Rise',
      '{eoc}',
      '{chorus: Final}',
      '',
    ].join('\r\n');
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    await editor.getByLabel('Import ChordPro').setInputFiles({
      name: 'dawn.cho',
      mimeType: 'text/plain',
      buffer: Buffer.from(source),
    });
    await expect(editor.getByText('Gently')).toBeVisible();
    await editor.getByRole('button', { name: 'Edit D/F# on line 1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Em', exact: true }).click();
    await editor.getByRole('button', { name: 'Final', exact: true }).click();
    const lyric = editor.getByRole('textbox', { name: 'Lyrics, line 1' });
    await expect(lyric).toHaveValue('Rise');
    await lyric.selectText();
    await lyric.press('ArrowRight');
    await lyric.pressSequentially(' again');
    await editor.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Repeat chorus' }).click();
    await expect(lyric).toHaveValue('Rise again');
    await editor.getByRole('button', { name: 'Save song' }).click();
    await page.getByRole('button', { name: 'Edit song' }).click();
    const edit = page.getByRole('form', { name: 'Edit song' });
    await expect(edit.getByRole('button', { name: 'Edit Em on line 1' })).toBeVisible();
    await edit.getByRole('button', { name: 'ChordPro source editor' }).click();
    const raw = edit.getByLabel('Lyrics and chords');
    const changed = `${source.replace('[D/F#]', '[Em]').replace('Rise', 'Rise again')}\r\n{chorus}`;
    await expect(raw).toHaveValue(changed.replaceAll('\r\n', '\n'));
    await raw.fill(changed.replace('Dawn', 'Daylight'));
    await expect(edit.getByLabel('Title', { exact: true })).toHaveValue('Daylight');
    await edit.getByRole('button', { name: 'ChordPro source editor' }).click();
    await edit.getByRole('button', { name: 'Publish revision' }).click();
    await expect(page.getByRole('heading', { name: 'Daylight' })).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export ChordPro/u }).click();
    const file = await download;
    expect(await readFile(await file.path(), 'utf-8')).toContain(
      changed.replace('Dawn', 'Daylight'),
    );
  });

  test('keeps a labeled repeat linked when a move would switch choruses', async ({ page }) => {
    await openLibrary(page);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    const source = '{t: Dawn}\n{soc: A}\nOne\n{eoc}\n{chorus: Final A}\n{soc: B}\nTwo\n{eoc}';
    await editor.getByLabel('Import ChordPro').setInputFiles({
      name: 'dawn.cho',
      mimeType: 'text/plain',
      buffer: Buffer.from(source),
    });
    const repeat = editor.getByRole('button', { name: 'Final A', exact: true });
    await repeat.click();
    const lyric = editor.getByRole('textbox', { name: 'Lyrics, line 1' });
    await expect(lyric).toHaveValue('One');
    await editor.getByRole('button', { name: 'Section options' }).click();
    await page.getByRole('menuitem', { name: 'Move down' }).click();
    const warning = page.getByRole('alertdialog', { name: 'Section unchanged' });
    await expect(warning).toContainText('Final A');
    await warning.getByRole('button', { name: 'Close' }).click();
    await expect(lyric).toHaveValue('One');
    await editor.getByRole('button', { name: 'B', exact: true }).dragTo(repeat);
    await expect(warning).toContainText('Final A');
    await warning.getByRole('button', { name: 'Close' }).click();
    await expect(lyric).toHaveValue('One');
    await editor.getByRole('button', { name: 'Save song' }).click();
    await page.getByRole('button', { name: 'Edit song' }).click();
    const edit = page.getByRole('form', { name: 'Edit song' });
    await edit.getByRole('button', { name: 'ChordPro source editor' }).click();
    await expect(edit.getByLabel('Lyrics and chords')).toHaveValue(source);
  });

  test('publishes the original key typed into a new arrangement and exports its chart', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'Dawn');
    await page.getByRole('button', { name: 'Add arrangement' }).click();
    const dialog = page.getByRole('dialog');
    const key = dialog.getByLabel('Original key');
    const source = dialog.getByLabel('Lyrics and chords');
    const save = dialog.getByRole('button', { name: 'Save song' });
    await expect(key).toHaveValue('G');
    await dialog.getByLabel('Arrangement', { exact: true }).fill('Choir');
    await source.fill('{title: Dawn}');
    await save.click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Enter a title, an arrangement and a chart',
    );
    await source.fill('{key: D}\n[D]Rise');
    await expect(key).toHaveValue('D');
    await save.click();
    await expect(dialog).toBeHidden();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export ChordPro/u }).click();
    const file = await download;
    const exported = await readFile(await file.path(), 'utf-8');
    expect(exported).toContain('{title: Dawn}');
    expect(exported).toContain('{composer: Jo Reed}');
    expect(exported).toContain('{subtitle: Choir}');
    expect(exported).toContain('{key: D}\n[D]Rise');
    expect(exported).not.toContain('{key: G}');
  });

  test('undoes an arrangement import and restores its draft with the shared song details', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'Dawn');
    await page.setViewportSize({ width: 320, height: 720 });
    const add = page.getByRole('button', { name: 'Add arrangement' });
    await add.click();
    const dialog = page.getByRole('dialog');
    const arrangement = dialog.getByLabel('Arrangement', { exact: true });
    const key = dialog.getByLabel('Original key');
    const source = dialog.getByLabel('Lyrics and chords');
    await arrangement.fill('Choir');
    const imported = '{title: Other}\n{composer: Sam}\n{key: F}\n{tempo: 96}\n[F]Sing';
    await dialog.getByLabel('Import ChordPro').setInputFiles({
      name: 'choir.cho',
      mimeType: 'text/plain',
      buffer: Buffer.from(imported),
    });
    await dialog.getByRole('button', { name: 'Replace chart' }).click();
    await expect(key).toHaveValue('F');
    await dialog.getByRole('button', { name: 'Undo' }).click();
    await expect(key).toHaveValue('G');
    await expect(source).toHaveValue(chart);
    await dialog.getByRole('button', { name: 'Redo' }).click();
    await expect(source).toHaveValue(imported);
    await key.selectOption('D');
    await page.keyboard.press('Escape');
    await add.click();
    await dialog.getByRole('button', { name: 'Restore edits' }).click();
    await expect(source).toHaveValue(imported.replace('key: F', 'key: D'));
    await expect(key).toHaveValue('D');
    await expect(arrangement).toHaveValue('Choir');
    await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue('Dawn');
    await expect(dialog.getByLabel('Writer', { exact: true })).toHaveValue('Jo Reed');
    await checkWidth(page);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await add.click();
    await expect(arrangement).toHaveValue('');
    await expect(key).toHaveValue('G');
  });

  test('preserves guitar tabs in source view and returns to visual editing for lyrics', async ({
    page,
  }) => {
    await openLibrary(page);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    const tab = '{title: Dawn}\n{sot}\nE|---0---2---|\n{eot}';
    await editor.getByLabel('Import ChordPro').setInputFiles({
      name: 'guitar.cho',
      mimeType: 'text/plain',
      buffer: Buffer.from(tab),
    });
    const source = editor.getByLabel('Lyrics and chords');
    const toggle = editor.getByRole('button', { name: 'ChordPro source editor' });
    await expect(source).toHaveValue(tab);
    await expect(toggle).toBeDisabled();
    await source.fill('{title: Dawn}\n{sov}\n[G]Sing\n{eov}');
    await toggle.click();
    await expect(editor.getByRole('textbox', { name: 'Lyrics, line 1' })).toHaveValue('Sing');
    await editor.getByLabel('Title', { exact: true }).fill('Sunrise');
    await toggle.click();
    await expect(source).toHaveValue('{title: Sunrise}\n{sov}\n[G]Sing\n{eov}');
  });

  test('keeps the rehearsed version until the leader adopts a revision', async ({ page }) => {
    await openLibrary(page);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    await editor.getByLabel('Title', { exact: true }).fill('New dawn');
    const lyrics = editor.getByRole('textbox', { name: 'Lyrics, line 1' });
    await lyrics.fill('New light');
    await lyrics.press('ControlOrMeta+a');
    await lyrics.press('ArrowLeft');
    await expect(lyrics).toHaveJSProperty('selectionStart', 0);
    await editor.getByRole('button', { name: 'G', exact: true }).click();
    await expect(editor.getByRole('button', { name: 'Edit G on line 1' })).toBeVisible();
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await expect(editor.getByLabel('Lyrics and chords')).toHaveValue(
      '{start_of_verse: Verse 1}\n[G]New light\n{end_of_verse}',
    );
    await editor.getByRole('button', { name: 'Save song' }).click();
    const dialog = page.getByRole('dialog');
    await expect(page.getByRole('heading', { name: 'New dawn' })).toBeVisible();
    await prepareCollection(page, ['New dawn']);
    await page.getByRole('link', { name: 'Song library' }).click();
    await page.getByRole('button', { name: 'Edit song' }).click();
    const revision = page.getByRole('form', { name: 'Edit song' });
    await expect(revision.getByRole('textbox', { name: 'Lyrics, line 1' })).toHaveValue(
      'New light',
    );
    await expect(revision.getByRole('button', { name: 'Edit G on line 1' })).toBeVisible();
    await revision.getByLabel('Title', { exact: true }).fill('Morning glow');
    await revision.getByRole('button', { name: 'Publish revision' }).click();
    await expect(page.getByRole('heading', { name: 'Morning glow' })).toBeVisible();
    await page.getByRole('link', { name: 'Collections' }).click();
    await expect(page.getByRole('heading', { name: 'New dawn' })).toBeVisible();
    await page.getByRole('button', { name: 'Options for New dawn' }).click();
    await page.getByRole('menuitem', { name: 'Change version' }).click();
    await dialog.getByRole('combobox').selectOption({ label: 'Acoustic · v2 · G' });
    await dialog.getByRole('button', { name: 'Apply to this collection' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Morning glow' })).toBeVisible();
    await page.getByRole('button', { name: 'Options for Morning glow' }).click();
    await page.getByRole('menuitem', { name: 'Remove from collection' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
  });

  test('imports, finds, exports, archives and restores a French arrangement on a phone', async ({
    page,
  }) => {
    await openLibrary(page);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    const source =
      '{title: Matin}\n{language: Français}\n{artist: La chorale}\n{composer: Jo Reed}\n{copyright: Jo 2026}\n{custom: midnight}\n{comment: Doucement}\n[D]Lu[A]mière, dans mon cœur';
    await editor
      .getByLabel('Import ChordPro')
      .setInputFiles({ name: 'light.cho', mimeType: 'text/plain', buffer: Buffer.from(source) });
    await expect(editor.getByLabel('Writer')).toHaveValue('Jo Reed');
    await editor.getByLabel('Original key').selectOption('D');
    await expect(editor.getByText('Doucement')).toBeVisible();
    await expect(editor.getByRole('textbox', { name: 'Lyrics, line 1' })).toHaveValue(
      'Lumière, dans mon cœur',
    );
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await expect(editor.getByLabel('Lyrics and chords')).toHaveValue(source);
    await editor.getByRole('button', { name: 'Save song' }).click();
    const dialog = page.getByRole('dialog');
    await expect(page.getByRole('heading', { name: 'Matin' })).toBeVisible();
    await page.getByRole('button', { name: 'Add arrangement' }).click();
    await dialog.getByLabel('Arrangement', { exact: true }).fill('Choir');
    await dialog.getByLabel('Lyrics and chords').fill('[D]Soleil');
    await dialog.getByRole('button', { name: 'Save song' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Edit details' }).click();
    const revision = page.getByRole('form', { name: 'Edit song' });
    await expect(revision.getByLabel('Writer', { exact: true })).toBeFocused();
    await expect(revision.getByLabel('Language')).toHaveValue('Français');
    await expect(revision.getByLabel('Writer', { exact: true })).toHaveValue('Jo Reed');
    await expect(revision.getByLabel('Arrangement', { exact: true })).toHaveValue('Choir');
    await expect(revision.getByRole('textbox', { name: 'Lyrics, line 1' })).toHaveValue('Soleil');
    await expect(revision.getByLabel('Source', { exact: true })).toBeVisible();
    await revision.getByRole('button', { name: 'Back to list' }).click();
    const search = page.getByRole('searchbox');
    await search.fill('lumiere dans mon coeur');
    await expect(page.getByRole('button', { name: /Matin.*Acoustic/u })).toBeVisible();
    await expect(page.getByRole('button', { name: /Matin.*Choir/u })).toBeHidden();
    await expect(page.getByText('Doucement')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export ChordPro/u }).click();
    const file = await download;
    const exported = await readFile(await file.path(), 'utf-8');
    expect(exported).toContain(source);
    expect(exported).toContain('{key: D}');
    await search.fill('Reed');
    await page.getByRole('button', { name: 'Options for Matin' }).click();
    await page.getByRole('button', { name: 'Archive song' }).click();
    await dialog.getByRole('button', { name: 'Archive song' }).click();
    await expect(page.getByText('No matching songs')).toBeVisible();
    const archived = page.getByRole('button', { name: 'Archived' });
    await expect(archived).toHaveCount(0);
    await page.getByRole('button', { name: 'Filter songs' }).click();
    await dialog.getByRole('button', { name: 'Archived' }).click();
    await expect(dialog).toBeHidden();
    await expect(archived).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Options for Matin' }).click();
    await page.getByRole('button', { name: 'Restore song' }).click();
    await dialog.getByRole('button', { name: 'Restore song' }).click();
    await expect(page.getByText('No archived songs')).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`/fr${new URL(page.url()).pathname}`);
    await search.fill('lumiere');
    await page.getByRole('button', { name: /Matin.*Acoustic/u }).click();
    await expect(page.getByRole('heading', { name: 'Matin' })).toBeVisible();
    await checkWidth(page);
    await expect(page.getByRole('button', { name: 'Retour à la liste' })).toBeFocused();
    await expect(page.getByRole('article')).toContainText('Accords en D · Capodastre 0 · Son en D');
    await page.getByRole('button', { name: 'Mes réglages d’affichage' }).click();
    await page.getByLabel('Capodastre').selectOption('2');
    await page.getByRole('button', { name: 'Mes réglages d’affichage' }).click();
    await expect(page.getByText('Accords en C · Capodastre 2 · Son en D')).toBeVisible();
    await page.getByRole('button', { name: 'Mes réglages d’affichage' }).click();
    await page.getByRole('switch', { name: 'Afficher les accords' }).click();
    await expect(
      page.getByRole('article').getByText('Lumière, dans mon cœur', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect(search).toHaveValue('lumiere');
    await expect(page.getByRole('button', { name: /Matin.*Acoustic/u })).toBeFocused();
  });

  test('keeps favorites across reloads and opens the selected collection entry', async ({
    page,
  }) => {
    await openLibrary(page);
    const source = '{title: Dawn}\n{composer: Sam}\n{key: D}\n[D]Rise';
    await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'New song' }).click();
    const editor = page.getByRole('form', { name: 'New song' });
    await editor.getByLabel('Import ChordPro', { exact: true }).setInputFiles({
      name: 'dawn.cho',
      mimeType: 'text/plain',
      buffer: Buffer.from(source),
    });
    await expect(editor.getByLabel('Title', { exact: true })).toHaveValue('Dawn');
    await editor.getByRole('button', { name: 'Save song' }).click();
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
    await publish(page, 'Evening');
    await page.getByRole('tab', { name: 'Favorites' }).click();
    await expect(page.getByText('No favorites yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Archived' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'All songs' }).click();
    const favorite = page
      .getByRole('listitem')
      .filter({ hasText: 'Dawn' })
      .getByRole('button', { name: 'Favorite', exact: true });
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/songs'),
    );
    await favorite.click();
    await saved;
    await page.reload();
    await page.getByRole('tab', { name: 'Favorites' }).click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Evening/u })).toHaveCount(0);
    await favorite.click();
    await expect(page.getByText('No favorites yet')).toBeVisible();
    await prepareCollection(page, ['Evening']);
    await page.getByRole('link', { name: 'Song library' }).click();
    await page.getByRole('button', { name: 'Add to collection' }).click();
    await page.getByRole('button', { name: 'Friday Private' }).click();
    const search = page.getByRole('searchbox');
    await search.fill('rise');
    const appearance = page.getByRole('link', { name: /Friday D/u });
    await expect(appearance).toHaveAttribute(
      'href',
      /\/songs\/collections\?song=.+&collection=.+/u,
    );
    await appearance.click();
    await expect(page).toHaveURL(/\/songs\/collections\?/u);
    const entry = new URL(page.url());
    expect(entry.searchParams.get('collection')).toBeTruthy();
    expect(entry.searchParams.get('song')).toBeTruthy();
    await expect(page.getByRole('button', { name: /^2 Dawn/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
    await page.goBack();
    await expect(search).toHaveValue('rise');
    await expect(appearance).toBeFocused();
  });

  test('retains the editor when a save cannot reach the server', async ({ page }) => {
    await openLibrary(page);
    await publish(page, 'Daybreak');
    await page.getByRole('button', { name: 'Edit song' }).click();
    const editor = page.getByRole('form', { name: 'Edit song' });
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    const source = editor.getByLabel('Lyrics and chords');
    const save = editor.getByRole('button', { name: 'Publish revision' });
    await source.fill('[G]Keep these changes');
    await page.route(
      '**/songs*',
      async (route) => {
        await route.abort('failed');
      },
      { times: 1 },
    );
    await save.click();
    await expect(editor.getByRole('alert')).toContainText('Could not confirm');
    await expect(source).toHaveValue('[G]Keep these changes');
    await save.click();
    await expect(editor).toBeHidden();
    await page.reload();
    await expect(page.getByRole('article')).toContainText('Keep these changes');
  });

  test('recovers interrupted edits and protects a newer version from a stale tab', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'First light');
    const other = await page.context().newPage();
    await other.goto(page.url());
    const edit = other.getByRole('button', { name: 'Edit song' });
    await edit.click();
    const editor = other.getByRole('form', { name: 'Edit song' });
    await editor.getByRole('button', { name: 'ChordPro source editor' }).click();
    await editor.getByLabel('Lyrics and chords').fill('Unfinished lyrics');
    const text = editor.getByRole('textbox', { name: 'Lyrics, line 1' });
    await other.reload();
    await other.getByRole('button', { name: 'Restore edits' }).click();
    await expect(text).toHaveValue('Unfinished lyrics');
    await page.getByRole('button', { name: 'Edit song' }).click();
    await page.getByRole('button', { name: 'ChordPro source editor' }).click();
    await page.getByLabel('Lyrics and chords').fill('Already published');
    await page.getByRole('button', { name: 'Publish revision' }).click();
    await expect(page.getByRole('article').getByText('Already published')).toBeVisible();
    await other.getByRole('button', { name: 'Publish revision' }).click();
    await expect(editor.getByRole('alert')).toContainText('A newer version');
    await expect(text).toHaveValue('Unfinished lyrics');
    await page.reload();
    await expect(page.getByRole('article').getByText('Already published')).toBeVisible();

    await other.reload();
    await other.getByRole('button', { name: 'Restore edits' }).click();
    const publishRevision = other.getByRole('button', { name: 'Publish revision' });
    await expect(publishRevision).toBeDisabled();
    await expect(editor.getByRole('status')).toContainText('Already published');
    await other.getByRole('button', { name: 'Continue with my edits' }).click();
    await expect(text).toHaveValue('Unfinished lyrics');
    await publishRevision.click();
    await expect(other.getByRole('article')).toContainText('Unfinished lyrics');
    await page.evaluate(() => window.dispatchEvent(new FocusEvent('focus')));
    await expect(page.getByRole('article')).toContainText('Unfinished lyrics');
    await other.getByText('Version history').click();
    await other.getByRole('combobox', { name: 'Published version' }).selectOption({ index: 1 });
    await expect(other.getByRole('article')).toContainText('Already published');
    await expect(edit).toHaveCount(0);
    await other.close();
  });

  test('blocks export and print from stale tabs when a pinned archived chart becomes private', async ({
    browser,
    page,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    await publish(page, 'Daybreak');
    const libraryFile = await attachPdf(page);
    await prepareCollection(page, ['Daybreak']);
    const link = page.url();
    const edit = page.getByRole('button', { name: 'Edit collection' });
    const dialog = page.getByRole('dialog');
    await edit.click();
    await dialog.getByRole('radio', { name: 'Public' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    await page.goto(`${root}/north/songs`);
    await page.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('button', { name: 'Archive song' }).click();
    await dialog.getByRole('button', { name: 'Archive song' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
    await page.goto(link);

    const context = await browser.newContext();
    const reader = await context.newPage();
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const { settings } = await grantSongsRead({ page, reader, root, link });
    await reader.goto(link);
    const part = reader.getByRole('link', { name: /Piano part/u });
    await expect(part).toBeVisible();
    const pinnedFile = await part.getAttribute('href');
    if (!pinnedFile) {
      throw new Error('Missing pinned PDF');
    }
    expect(pinnedFile).toContain('entryId=');
    const archived = await reader.request.get(libraryFile);
    const shared = await reader.request.get(pinnedFile);
    expect(archived.status()).toBe(404);
    expect(shared.status()).toBe(200);
    await expect(reader.getByRole('button', { name: 'Remove “Piano part”' })).toHaveCount(0);
    const exporting = reader.getByRole('button', { name: 'Export ChordPro' });
    const allowed = reader.waitForEvent('download');
    await exporting.click();
    const sharedFile = await allowed;
    expect(sharedFile.suggestedFilename()).toBe('Daybreak - Acoustic.cho');
    const downloads: string[] = [];
    reader.on('download', (file) => {
      downloads.push(file.suggestedFilename());
    });
    const printing = await context.newPage();
    await printing.goto(link);
    await printing.getByRole('button', { name: 'Print chart' }).click();
    await printing.evaluate(() => {
      window.print = () => {
        document.documentElement.dataset.printed = 'yes';
      };
    });

    await edit.click();
    await dialog.getByRole('radio', { name: 'Private' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    const revoked = await reader.request.get(pinnedFile);
    const owned = await page.request.get(pinnedFile);
    expect(revoked.status()).toBe(404);
    expect(owned.status()).toBe(200);
    // Both actions must reject the stale chart without a focus event or a reload.
    await exporting.click();
    await printing.getByRole('button', { name: 'Open print preview' }).click();
    const unavailable = 'This chart or collection is unavailable in this church.';
    await expect(reader.getByText(unavailable)).toBeVisible();
    await expect(printing.getByText(unavailable)).toBeVisible();
    expect.soft(downloads).toEqual([]);
    await expect(printing.locator('html')).not.toHaveAttribute('data-printed', 'yes');
    await context.close();
    await settings.close();
  });

  test('shares one five-song collection across three sessions and rejects a stale member after revocation', async ({
    browser,
    page,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    await publish(page, 'Daybreak');
    const libraryFile = await attachPdf(page);
    await publish(page, 'Evergreen');
    await prepareCollection(page, ['Daybreak', 'Evergreen', 'Daybreak', 'Evergreen', 'Daybreak']);
    const url = new URL(page.url());
    url.searchParams.delete('song');
    const share = page.getByRole('button', { name: 'Share link' });
    await expect(share).toHaveCount(0);
    const edit = page.getByRole('button', { name: 'Edit collection' });
    const dialog = page.getByRole('dialog');
    await edit.click();
    await dialog.getByRole('radio', { name: 'Public' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    // Simulate a browser that denies clipboard access and exercise the selectable link.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
    await share.click();
    await expect(page.getByRole('dialog')).toContainText('already have access to Songs in North');
    await page.getByRole('dialog').getByRole('button', { name: 'Copy link' }).click();
    const copied = page.getByRole('dialog').getByRole('status');
    await expect(copied).toHaveText(url.href);
    const link = (await copied.textContent()) ?? '';
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    await reader.goto(link);
    await expect(reader.getByText(/Songs is unavailable/u)).toBeVisible();
    await expect(reader.getByText('Daybreak')).toHaveCount(0);
    const { member, read, save, settings } = await grantSongsRead({ page, reader, root, link });

    await reader.goto(`${root}/north/songs`);
    await reader.getByRole('searchbox').fill('morning light');
    await reader.getByRole('button', { name: /Daybreak/u }).click();
    await expect(reader.getByRole('heading', { name: 'Daybreak' })).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Edit song' })).toHaveCount(0);
    await expect(reader.getByRole('button', { name: 'Add file or link' })).toHaveCount(0);
    await expect(reader.getByRole('link', { name: /Piano part/u })).toHaveAttribute(
      'href',
      libraryFile,
    );
    const allowedFile = await reader.request.get(libraryFile);
    expect(allowedFile.status()).toBe(200);
    await checkWidth(reader);
    const another = await browser.newPage();
    await joinOrganization({ page: another, ownerPage: page, role: 'admin', baseURL });
    await another.goto(link);
    await another.getByRole('button', { name: 'Edit collection' }).click();
    await expect(another.getByRole('dialog')).toBeVisible();
    await expect(another.getByRole('radio')).toHaveCount(0);
    await another.keyboard.press('Escape');
    await reader.goto(link);
    await expect(reader.getByRole('button', { name: 'New collection' })).toHaveCount(0);
    await reader.getByRole('button', { name: /^1 Daybreak/u }).click();
    await reader.getByRole('button', { name: 'Stage mode' }).click();
    await another.getByRole('button', { name: 'Stage mode' }).click();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await reader.keyboard.press('ArrowRight');
    await expect(reader.getByRole('dialog')).toContainText('Song 2 of 5');
    await expect(another.getByRole('dialog')).toContainText('Song 1 of 5');
    await expect(page.getByRole('dialog')).toContainText('Song 5 of 5');
    await checkWidth(reader);

    await read.uncheck();
    await save.click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    const afterRevoke = await reader.request.get(link);
    expect(afterRevoke.status()).toBe(404);
    const revokedFile = await reader.request.get(libraryFile);
    expect(revokedFile.status()).toBe(404);
    await page.keyboard.press('Escape');
    await edit.click();
    await expect(dialog.getByRole('radio', { name: 'Public' })).toBeChecked();
    await dialog.getByRole('radio', { name: 'Private' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(share).toHaveCount(0);
    // Rechecking access must close the revoked stage view without a full reload.
    await another.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(another.getByRole('dialog')).toBeHidden();
    await expect(
      another.getByText('This chart or collection is unavailable in this church.'),
    ).toBeVisible();
    await expect(another.getByText(/Friday/u)).toHaveCount(0);
    await reader.close();
    await another.close();
    await settings.close();
  });

  test('isolates library songs and app access by church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addPilotChurch(page, 'North');
    await addPilotChurch(page, 'South');
    await enterWorkspace(page);
    const songs = page.getByRole('button', { name: 'Songs', exact: true });
    await publish(page, 'South song');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
    await page.getByRole('searchbox').fill('morning light');
    await page.getByRole('tab', { name: 'Recent' }).click();
    await expect(page).toHaveURL(/\?tab=recent$/u);
    await page.getByRole('button', { name: 'Church — South' }).click();
    await page.getByRole('menuitemradio', { name: 'North' }).click();
    await expect(page.getByRole('button', { name: 'Church — North' })).toBeVisible();
    await expect(page.getByText('South song')).toHaveCount(0);
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.getByRole('tab', { name: 'All songs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('No songs yet')).toBeVisible();
    const north = await page.context().newPage();
    await north.goto(page.url());
    await north.getByRole('button', { name: 'New song' }).click();
    await north.getByLabel('Title', { exact: true }).fill('North song');
    await north.getByRole('button', { name: 'ChordPro source editor' }).click();
    await north.getByLabel('Lyrics and chords').fill('Unpublished');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Organization settings' }).click();
    await openChurches(page);
    const root = page.url().replace(/\/churches$/u, '');
    await page.getByRole('link', { name: 'North', exact: true }).click();
    await page.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(songs).toHaveCount(0);
    const write = north.waitForRequest(
      (request) =>
        request.method() === 'POST' && Boolean(request.postData()?.includes('Unpublished')),
    );
    await north.getByRole('button', { name: 'Save song' }).click();
    await write;
    await expect(
      north.getByRole('alert').filter({ hasText: 'Songs is unavailable' }),
    ).toBeVisible();
    await north.close();
    const disabled = await page.goto(`${root}/north/songs/collections`);
    expect(disabled?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Collections', exact: true })).toHaveCount(0);
    await page.goto(`${root}/churches`);
    await page.getByRole('link', { name: 'North', exact: true }).click();
    await page.getByRole('button', { name: 'Enable Songs' }).click();
    await enterWorkspace(page);
    await expect(page.getByText('No songs yet')).toBeVisible();
    await page.getByRole('button', { name: 'Church — North' }).click();
    await page.getByRole('menuitemradio', { name: 'South' }).click();
    await expect(page.getByRole('button', { name: 'Church — South' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveValue('');
  });
});
