import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import {
  addChurch,
  joinOrganization,
  openChurches,
  signUpAndCreateOrganization,
} from './ChurchSetup';

const chart =
  '{start_of_verse: Verse 1}\n[G]Morning [D/F#]light\n{end_of_verse}\n{start_of_chorus: Final chorus}\n[Em7]Sing with [C]me\n{end_of_chorus}';

async function openLibrary(page: Page) {
  await signUpAndCreateOrganization(page);
  await openChurches(page);
  await addChurch(page, 'North');
  const root = page.url().replace(/\/churches$/u, '');
  const songs = page.getByRole('button', { name: 'Songs', exact: true });
  await songs.click();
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

async function prepareSet(page: Page, titles: string[]) {
  await page.getByRole('link', { name: 'Setlists' }).click();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'New setlist' }).click();
  await dialog.getByLabel('Setlist name').fill('Friday');
  await dialog.getByRole('button', { name: 'Create setlist' }).click();
  // Each selection updates the set version required by the next one.
  /* oxlint-disable no-await-in-loop */
  for (const title of titles) {
    await page.getByRole('button', { name: 'Add from library' }).click();
    await dialog.getByRole('button', { name: title }).click();
    await expect(dialog).toBeHidden();
  }
  /* oxlint-enable no-await-in-loop */
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
}

test.describe('Songs', () => {
  test('rehearses a repeat in another key and keeps a duplicate and the library unchanged', async ({
    page,
  }) => {
    await openLibrary(page);
    await publish(page, 'New dawn');
    await publish(page, 'River song');
    await prepareSet(page, ['New dawn', 'River song', 'New dawn']);
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Duplicate setlist' }).click();
    await dialog.getByLabel('Setlist name').fill('Last week');
    await dialog.getByRole('button', { name: 'Duplicate setlist' }).click();
    const set = page.getByRole('combobox', { name: 'Setlist' });
    await expect(set.locator('option:checked')).toHaveText('Last week');
    await set.selectOption({ label: 'Friday' });
    const key = page.getByRole('combobox', { name: 'Key', exact: true });
    await key.selectOption('A');
    await expect(page.getByText('E/G♯', { exact: true })).toBeVisible();
    await expect(page.getByText('F♯m7', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save to this set' }).click();
    await expect(page.getByRole('button', { name: /^1 New dawn/u })).toContainText('A');
    await expect(page.getByRole('button', { name: 'Save to this set' })).toBeHidden();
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
    await expect(set).toBeHidden();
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
    await set.selectOption({ label: 'Last week' });
    await expect(key).toHaveValue('G');
    await page.getByRole('link', { name: 'Song library' }).click();
    await expect(key).toHaveValue('G');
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
    await line.press('End');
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
    await lyric.press('End');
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
    await prepareSet(page, ['New dawn']);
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
    await page.getByRole('link', { name: 'Setlists' }).click();
    await expect(page.getByRole('heading', { name: 'New dawn' })).toBeVisible();
    await page.getByRole('button', { name: 'Options for New dawn' }).click();
    await page.getByRole('menuitem', { name: 'Change version' }).click();
    await dialog.getByRole('combobox').selectOption({ label: 'Acoustic · v2 · G' });
    await dialog.getByRole('button', { name: 'Apply to this set' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Morning glow' })).toBeVisible();
    await page.getByRole('button', { name: 'Options for Morning glow' }).click();
    await page.getByRole('menuitem', { name: 'Remove from set' }).click();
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
    await page.getByRole('button', { name: 'Mes réglages d’affichage' }).click();
    await page.getByRole('switch', { name: 'Afficher les accords' }).click();
    await expect(
      page.getByRole('article').getByText('Lumière, dans mon cœur', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect(search).toHaveValue('lumiere');
    await expect(page.getByRole('button', { name: /Matin.*Acoustic/u })).toBeFocused();
  });

  test('keeps favorites across reloads and opens the selected setlist entry', async ({ page }) => {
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
    await prepareSet(page, ['Evening']);
    await page.getByRole('link', { name: 'Song library' }).click();
    await page.getByRole('button', { name: 'Add to setlist' }).click();
    await page.getByRole('button', { name: 'Friday', exact: true }).click();
    await page.getByRole('link', { name: /Friday D/u }).click();
    await expect(page.getByRole('button', { name: /^2 Dawn/u })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('heading', { name: 'Dawn' })).toBeVisible();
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
    await other.getByRole('combobox', { name: 'Published version' }).selectOption({ index: 1 });
    await expect(other.getByRole('article')).toContainText('Already published');
    await expect(edit).toHaveCount(0);
    await other.close();
  });

  test('shares one five-song set across three sessions and rejects a stale member after revocation', async ({
    browser,
    page,
    baseURL,
  }) => {
    test.slow();
    const root = await openLibrary(page);
    await publish(page, 'Daybreak');
    await publish(page, 'Evergreen');
    await prepareSet(page, ['Daybreak', 'Evergreen', 'Daybreak', 'Evergreen', 'Daybreak']);
    const url = new URL(page.url());
    url.searchParams.delete('song');
    // Simulate a browser that denies clipboard access and exercise the selectable link.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
    await page.getByRole('button', { name: 'Share link' }).click();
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
    await settings.getByRole('tab', { name: 'Member', exact: true }).click();
    const member = settings.getByRole('tabpanel', { name: 'member' });
    await member.getByRole('button', { name: /^Songs /u }).click();
    const read = member.getByRole('checkbox', { name: 'Read Song library' });
    const save = member.getByRole('button', { name: 'Save role' });
    await read.check();
    await save.click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();

    await reader.goto(`${root}/songs`);
    await reader.getByRole('searchbox').fill('morning light');
    await reader.getByRole('button', { name: /Daybreak/u }).click();
    await expect(reader.getByRole('heading', { name: 'Daybreak' })).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Edit song' })).toHaveCount(0);
    await checkWidth(reader);
    const another = await browser.newPage();
    await joinOrganization({ page: another, ownerPage: page, role: 'admin', baseURL });
    await another.goto(link);
    await reader.goto(link);
    await expect(reader.getByRole('button', { name: 'New setlist' })).toHaveCount(0);
    await reader.getByRole('button', { name: /^1 Daybreak/u }).click();
    await reader.getByRole('button', { name: 'Stage mode' }).click();
    await another.getByRole('button', { name: 'Stage mode' }).click();
    await page.getByRole('button', { name: 'Stage mode' }).click();
    await reader.keyboard.press('ArrowRight');
    await expect(reader.getByRole('dialog')).toContainText('Song 2 of 5');
    await expect(another.getByRole('dialog')).toContainText('Song 1 of 5');
    await expect(page.getByRole('dialog')).toContainText('Song 5 of 5');
    await checkWidth(reader);

    await reader.goto(`${root}/songs/drafts`);
    await reader.getByRole('button', { name: 'New draft' }).click();
    await expect(reader.getByRole('dialog')).toHaveAttribute('data-private', '');
    await reader.getByLabel('Lyrics and chords').fill('My private refrain');
    await reader.getByRole('button', { name: 'Save draft' }).click();
    await expect(reader.getByRole('heading', { name: 'Untitled idea' })).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Copy to library' })).toHaveCount(0);
    await reader.getByRole('button', { name: 'Back to list' }).click();
    await reader.getByRole('searchbox').fill('private refrain');
    await reader.getByRole('button', { name: /Untitled idea/u }).click();
    expect(new URL(reader.url()).searchParams.has('q')).toBe(false);
    await another.goto(reader.url());
    await expect(another.getByText(/chart or setlist is unavailable/u)).toBeVisible();
    await expect(another.getByText('My private refrain')).toHaveCount(0);
    await reader.getByRole('button', { name: 'Edit song' }).click();
    await reader.getByRole('textbox', { name: 'Lyrics, line 1' }).fill('Denied edit');
    await read.uncheck();
    await save.click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Save draft' }).click();
    await expect(
      reader.getByRole('alert').filter({ hasText: 'Songs is unavailable' }),
    ).toBeVisible();
    await expect(reader.getByText('My private refrain')).toHaveCount(0);
    const afterRevoke = await reader.request.get(link);
    expect(afterRevoke.status()).toBe(404);
    await reader.close();
    await another.close();
    await settings.close();
  });

  test('isolates Songs drafts and app access by church', async ({ page }) => {
    await signUpAndCreateOrganization(page);
    await openChurches(page);
    await addChurch(page, 'North');
    await addChurch(page, 'South');
    const songs = page.getByRole('button', { name: 'Songs', exact: true });
    await songs.click();
    const drafts = page.getByRole('link', { name: 'My drafts' });
    await drafts.click();
    await page.getByRole('button', { name: 'New draft' }).click();
    await page.getByLabel('Title', { exact: true }).fill('South song');
    await page.getByLabel('Lyrics and chords').fill('[G]Here we sing');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
    await page.getByRole('button', { name: 'Copy to library' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Copy to library' }).click();
    await expect(page.getByRole('button', { name: 'Copied to library' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit song' }).click();
    await page.getByLabel('Title', { exact: true }).fill('Later private title');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('heading', { name: 'Later private title' })).toBeVisible();
    await page.getByRole('link', { name: 'Song library' }).click();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
    await page.getByRole('button', { name: 'Church — South' }).click();
    await page.getByRole('menuitemradio', { name: 'North' }).click();
    await expect(page.getByRole('button', { name: 'Church — North' })).toBeVisible();
    await expect(page.getByText('South song')).toHaveCount(0);
    await drafts.click();
    await expect(page.getByRole('heading', { name: 'My drafts' })).toBeVisible();
    await expect(page.getByText('No songs yet')).toBeVisible();
    const north = await page.context().newPage();
    await north.goto(page.url());
    await north.getByRole('button', { name: 'New draft' }).click();
    await north.getByLabel('Lyrics and chords').fill('Unpublished');
    await page.getByRole('button', { name: 'Organization', exact: true }).click();
    await openChurches(page);
    const root = page.url().replace(/\/churches$/u, '');
    await page.getByRole('link', { name: 'North', exact: true }).click();
    await page.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(songs).toHaveCount(0);
    await north.getByRole('button', { name: 'Save draft' }).click();
    await expect(
      north.getByRole('alert').filter({ hasText: 'Songs is unavailable' }),
    ).toBeVisible();
    await north.close();
    const disabled = await page.goto(`${root}/songs/setlists`);
    expect(disabled?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Setlists' })).toHaveCount(0);
    await page.goto(`${root}/churches`);
    await page.getByRole('button', { name: 'Church — North' }).click();
    await page.getByRole('menuitemradio', { name: 'South' }).click();
    await songs.click();
    await expect(page.getByRole('heading', { name: 'South song' })).toBeVisible();
  });
});
