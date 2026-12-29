import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Song, SongEdit } from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import { maxChartLength } from '../../Limits';
import messages from '../../locales/en.json';
import { SongEditor } from './SongEditor';

const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const line = (number: number) => page.getByRole('textbox', { name: `Lyrics, line ${number}` });

// macOS binds select all and undo to Meta; Control moves the caret there instead.
const modifier = navigator.userAgent.includes('Mac') ? 'Meta' : 'Control';
const selectAll = `{${modifier}>}a{/${modifier}}`;
const undo = `{${modifier}>}z{/${modifier}}`;
const redo = `{${modifier}>}{Shift>}z{/Shift}{/${modifier}}`;
// End is ignored once a popover hands focus back, so collapse a full selection instead.
const caretToEnd = `${selectAll}{ArrowRight}`;

// Exercise the browser's paste handler without reading or overwriting the system clipboard.
function paste(field: Element, text: string) {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  field.dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
  );
}

async function openEditor(options?: { song: Song; storageKey: string }) {
  const onSave = vi.fn<(song: SongEdit) => Promise<boolean>>().mockResolvedValue(true);
  const { unmount } = await render(
    <IntlProvider locale="en" messages={messages}>
      <SongEditor
        churchName="North"
        song={options?.song}
        storageKey={options?.storageKey ?? crypto.randomUUID()}
        onBack={vi.fn<() => void>()}
        onSave={onSave}
      />
    </IntlProvider>,
  );
  return { onSave, unmount, file: page.getByLabelText('Import ChordPro') };
}

describe(SongEditor, () => {
  it('imports pasted ChordPro headers only on a blank score and places later lines at the caret', async () => {
    const { onSave } = await openEditor();
    await line(1).click();
    paste(line(1).element(), '{t: Dawn}\r\n{key: D}\r\n[D]Morning [A]light');

    await expect.element(line(1)).toHaveValue('Morning light');

    await userEvent.keyboard('{Home}{ArrowRight>8/}');
    paste(line(1).element(), '[G]sky\n[Bm]First ');

    await expect.element(line(2)).toHaveFocus();
    await expect.element(line(2)).toHaveValue('First light');

    await userEvent.keyboard('bright ');
    await button('Save song').click();

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Dawn',
        key: 'D',
        chart: '{t: Dawn}\r\n{key: D}\r\n[D]Morning [G]sky\r\n[Bm]First bright [A]light',
      }),
    );
  });

  it('rejects an oversized paste and undoes a full source replacement together with its key', async () => {
    await openEditor();
    await button('ChordPro source editor').click();
    const source = page.getByRole('textbox', { name: 'Lyrics and chords' });
    const key = page.getByRole('combobox', { name: 'Original key' });
    await source.fill('[G]Morning');
    await userEvent.keyboard(selectAll);
    paste(source.element(), 'x'.repeat(maxChartLength + 1));

    await expect.element(page.getByText(/Choose a chart with at most/u)).toBeVisible();
    await expect.element(source).toHaveValue('[G]Morning');

    await userEvent.keyboard(selectAll);
    paste(source.element(), '{key: D}\n[D]Evening');

    await expect.element(key).toHaveValue('D');

    await userEvent.keyboard(undo);

    await expect.element(source).toHaveValue('[G]Morning');
    await expect.element(key).toHaveValue('G');

    await userEvent.keyboard(redo);

    await expect.element(source).toHaveValue('{key: D}\n[D]Evening');
    await expect.element(key).toHaveValue('D');
  });

  it('requires review before publishing an interrupted draft over a newer revision', async () => {
    const song: Song = {
      ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
      title: 'Dawn',
      chart: 'Morning',
      version: 3,
      revision: 1,
      revisionId: crypto.randomUUID(),
      publishedAt: '2026-01-01T12:00:00Z',
      publishedBy: 'Sam',
      archived: false,
    };
    const storageKey = crypto.randomUUID();
    const original = await openEditor({ song, storageKey });
    await line(1).fill('My draft');
    await original.unmount();
    const otherChurch = await openEditor({ song, storageKey: crypto.randomUUID() });

    await expect.element(line(1)).toHaveValue(song.chart);

    await otherChurch.unmount();
    const newer = {
      ...song,
      chart: 'Published elsewhere',
      version: 4,
      revision: 2,
      revisionId: crypto.randomUUID(),
    };
    const recovered = await openEditor({ song: newer, storageKey });

    await expect.element(page.getByText('My draft')).toBeVisible();

    await button('Restore edits').click();

    await expect.element(line(1)).toHaveValue('My draft');
    await expect.element(page.getByText(newer.chart)).toBeVisible();

    const publish = button('Publish revision');

    await expect.element(publish).toBeDisabled();

    await button('Continue with my edits').click();
    await publish.click();

    expect(recovered.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: song.id, songId: song.songId, version: 4, chart: 'My draft' }),
    );

    await recovered.unmount();
    await openEditor({ song: newer, storageKey });

    await expect.element(button('Restore edits')).not.toBeInTheDocument();
  });

  it('merges draft tags on import and updates credits without losing unfamiliar directives', async () => {
    const { file, onSave } = await openEditor();
    await button('Add tag').click();
    const dialog = page.getByRole('dialog');
    const tag = dialog.getByRole('textbox', { name: 'Tag' });
    await tag.fill('Morning, Evening');

    await expect.element(dialog.getByRole('button', { name: 'Add tag' })).toBeDisabled();

    await tag.fill('Morning');
    await userEvent.keyboard('{Enter}');
    const source =
      '{title: Dawn}\n{keywords: Morning, Night}\n{author: Jo}\n{x_custom: 42}\n[G]Rise';
    await file.upload(new File([source], 'dawn.cho'));
    await button('Remove Night').click();
    await page.getByRole('textbox', { name: 'Writer' }).fill('Jo and Sam');
    await page.getByText('Credits and rights', { exact: true }).first().click();
    await page.getByRole('textbox', { name: 'Credits and rights' }).fill('Original');
    await button('Save song').click();

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        chart: '{tags: Morning}\n{title: Dawn}\n{author: Jo and Sam}\n{x_custom: 42}\n[G]Rise',
        credits: 'Original',
        writer: 'Jo and Sam',
      }),
    );
  });

  it('keeps chord anchors through a keyboard split, merge and undo across accented lyrics', async () => {
    const { file, onSave } = await openEditor();
    const source = '{t: Dawn}\r\n{sov}\r\n[G]Été [D/F#]bleu\r\n{c: Pause}\r\n[C]Encore\r\n{eov}';
    await file.upload(new File([source], 'dawn.cho'));

    await expect.element(line(1)).toHaveValue('Été bleu');

    await line(1).click();
    await userEvent.keyboard('{Home}{ArrowRight>4/}{Enter}');

    await expect.element(line(2)).toHaveFocus();
    await expect.element(line(2)).toHaveValue('bleu');
    await expect.element(button('Edit D/F# on line 2')).toBeVisible();

    await userEvent.keyboard('{Backspace}');

    await expect.element(line(1)).toHaveFocus();
    await expect.element(line(1)).toHaveValue('Été bleu');

    await userEvent.keyboard(undo);

    await expect.element(line(2)).toHaveValue('bleu');

    await userEvent.keyboard(redo);

    await expect.element(line(1)).toHaveValue('Été bleu');

    // Backspace must not join two lines separated by a performance cue.
    await line(2).click();
    await userEvent.keyboard('{Home}{Backspace}');

    await expect.element(line(2)).toHaveValue('Encore');

    await button('Save song').click();

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ chart: source, title: 'Dawn' }));
  });

  it('positions a custom chord after a musical symbol and removes only the chosen chord', async () => {
    const { onSave } = await openEditor();
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Morning');
    await line(1).fill('🎵Sing');
    button(/Add chord on line 1/u)
      .element()
      .focus();
    await userEvent.keyboard('{Home}{ArrowRight}{Enter}');
    const picker = page.getByRole('dialog');
    const chord = picker.getByRole('textbox', { name: 'Chord' });
    await chord.fill('Bridge');

    await expect.element(picker.getByRole('button', { name: 'Insert chord' })).toBeDisabled();

    await userEvent.keyboard('{Enter}');

    await expect.element(picker).toBeVisible();

    await chord.fill('D/F#');
    await userEvent.keyboard('{Enter}');

    await expect.element(line(1)).toHaveFocus();

    await userEvent.keyboard(caretToEnd);
    await button('Em').click();
    await button('Edit Em on line 1').click();
    await button('Remove chord').click();

    await expect.element(button('Edit Em on line 1')).not.toBeInTheDocument();

    await button('Save song').click();

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        chart: '{start_of_verse: Verse 1}\n🎵[D/F#]Sing\n{end_of_verse}',
      }),
    );
  });

  it('updates both chorus appearances and blocks deletion of their shared lyrics', async () => {
    await openEditor();
    await line(1).fill('Morning');
    await button('Chorus').click();
    await line(1).fill('Sing');
    await button('Verse').click();
    await line(1).fill('Evening');
    await button('More').click();
    await page.getByRole('menuitem', { name: 'Repeat chorus' }).click();

    await expect.element(line(1)).toHaveValue('Sing');

    await line(1).fill('Sing together');

    const structure = page.getByRole('complementary', { name: 'Song structure' });
    await structure.getByRole('button', { name: 'Chorus' }).first().click();
    await button('Section options').click();
    await page.getByRole('menuitem', { name: 'Delete section' }).click();

    await expect.element(page.getByRole('alertdialog')).toHaveTextContent('Section unchanged');

    await button('Close').click();
    await button('Preview').click();

    await expect.element(page.getByRole('heading', { name: 'Verse 2' })).toBeVisible();
    expect(page.getByText('Sing together', { exact: true }).elements()).toHaveLength(2);
  });

  it('moves a renamed verse copy without changing the original verse or chorus link', async () => {
    const { file, onSave } = await openEditor();
    const verse = '{sov: Verse 1}\n[G]Rise\n{eov}';
    const chorus = '{soc}\n[C]Sing\n{eoc}\n{chorus: Final}';
    const source = `{title: Dawn}\n${verse}\n${chorus}`;
    await file.upload(new File([source], 'dawn.cho'));

    await expect.element(line(1)).toHaveValue('Rise');

    await button('Duplicate section').click();
    await button('Change section type for Verse 1').click();
    await page.getByRole('menuitem', { name: 'Intro' }).click();
    await line(1).click();
    await userEvent.keyboard('{End} again');
    await button('Section options').click();
    await page.getByRole('menuitem', { name: 'Move up' }).click();
    await button('Final').click();

    await expect.element(line(1)).toHaveValue('Sing');
    await expect.element(page.getByText(messages.Songs.linked_chorus)).toBeVisible();

    await button('Save song').click();
    const intro = '{start_of_intro: Intro}\n[G]Rise again\n{end_of_intro}';

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        chart: `{title: Dawn}\n${intro}\n${verse}\n${chorus}`,
      }),
    );
  });

  it('keeps the working chart through invalid uploads and a cancelled replacement', async () => {
    const { file, onSave } = await openEditor();
    const original = '{title: Dawn}\n{key: A}\n[A]Morning';
    await file.upload(new File([original], 'dawn.cho'));

    await expect.element(line(1)).toHaveValue('Morning');

    await file.upload(new File([new Uint8Array([0xc3, 0x28])], 'invalid.cho'));

    await expect.element(page.getByText(messages.Songs.import_error)).toBeVisible();

    await file.upload(new File(['x'.repeat(maxChartLength + 1)], 'long.cho'));

    await expect.element(page.getByText(/Choose a chart with at most/u)).toBeVisible();

    await file.upload(new File(['{key: D}\n[D]Evening'], 'evening.cho'));

    await expect.element(page.getByText(messages.Songs.replace_warning)).toBeVisible();

    await button('Cancel').click();

    await expect.element(button('Replace chart')).not.toBeInTheDocument();

    await button('Save song').click();

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ chart: original, key: 'A' }));
  });
});
