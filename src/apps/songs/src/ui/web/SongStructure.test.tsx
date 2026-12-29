import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { SongEdit } from '../../contracts';
import messages from '../../locales/en.json';
import { SongEditor } from './SongEditor';

const button = (name: string) => page.getByRole('button', { name, exact: true });
const name = page.getByRole('textbox', { name: 'Section name' });
const color = page.getByLabelText('Section color');

async function openEditor(saved?: SongEdit) {
  const onSave = vi.fn<(song: SongEdit) => Promise<boolean>>().mockResolvedValue(true);
  const { unmount } = await render(
    <IntlProvider locale="en" messages={messages}>
      <SongEditor
        churchName="North"
        storageKey={crypto.randomUUID()}
        song={
          saved && {
            ...saved,
            revision: 1,
            version: 1,
            revisionId: crypto.randomUUID(),
            publishedAt: '2026-01-01T12:00:00Z',
            publishedBy: 'Sam',
            archived: false,
          }
        }
        onBack={vi.fn<() => void>()}
        onSave={onSave}
      />
    </IntlProvider>,
  );
  return { onSave, unmount };
}

describe('Song structure', () => {
  it('saves a named and colored verse and reopens it in the editor and preview', async () => {
    const { onSave, unmount } = await openEditor();
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Morning');
    await page.getByRole('textbox', { name: 'Lyrics, line 1' }).fill('Dawn');
    await button('Edit section Verse 1').click();
    await name.fill('  First light  ');
    await color.fill('#123456');
    await button('Apply').click();
    await button('Undo').click();

    await expect.element(button('Verse 1')).toBeVisible();

    await button('Redo').click();
    await button('Save song').click();
    const saved = onSave.mock.calls[0]?.[0];

    expect(saved?.chart).toContain('{start_of_verse: First light}\nDawn\n{end_of_verse}');

    await unmount();

    await openEditor(saved);
    const marker = 'span[aria-hidden="true"]';
    for (const label of ['First light', 'Change section type for First light']) {
      expect(button(label).element().querySelector(marker)).toHaveStyle({
        backgroundColor: 'rgb(18, 52, 86)',
      });
    }
    await button('Edit section First light').click();

    await expect.element(name).toHaveValue('First light');
    await expect.element(color).toHaveValue('#123456');

    await button('Cancel').click();
    await button('Preview').click();
    const heading = page.getByRole('heading', { name: 'First light' });

    expect(heading.element().querySelector(marker)).toHaveStyle({
      backgroundColor: 'rgb(18, 52, 86)',
    });
  });

  it('discards canceled edits and resets a custom color without relabeling the section', async () => {
    await openEditor();
    await button('Edit section Verse 1').click();
    await name.fill('   ');

    await expect.element(button('Apply')).toBeDisabled();

    await name.fill('New name');
    await button('Cancel').click();
    await button('Edit section Verse 1').click();

    await expect.element(name).toHaveValue('Verse 1');

    await color.fill('#123456');
    await name.click();
    await userEvent.keyboard('{Enter}');
    await button('Edit section Verse 1').click();
    await button('Reset').click();
    await button('Apply').click();
    await button('ChordPro source editor').click();

    await expect
      .element(page.getByLabelText('Lyrics and chords'))
      .toHaveValue('{start_of_verse: Verse 1}\n\n{end_of_verse}');
  });
});
