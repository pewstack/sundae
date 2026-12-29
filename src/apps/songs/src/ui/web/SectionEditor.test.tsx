import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import messages from '../../locales/en.json';
import { SectionEditor } from './SectionEditor';
import { SongEditor } from './SongEditor';

const line = (number: number) =>
  page.getByRole('textbox', { name: `Lyrics, line ${number}`, exact: true });
const modifier = navigator.userAgent.includes('Mac') ? 'Meta' : 'Control';
const selectAll = `{${modifier}>}a{/${modifier}}`;
const undo = `{${modifier}>}z{/${modifier}}`;

async function openEditor() {
  await render(
    <IntlProvider locale="en" messages={messages}>
      <SongEditor
        churchName="North"
        storageKey={crypto.randomUUID()}
        onBack={vi.fn<() => void>()}
        onSave={vi.fn<() => Promise<boolean>>()}
      />
    </IntlProvider>,
  );
  await line(1).click();
}

function paste(text: string, html?: string) {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  if (html) {
    clipboardData.setData('text/html', html);
  }
  document.activeElement?.dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
  );
}

describe(SectionEditor, () => {
  it('clears a pasted verse from a blank row and restores the entire edit with undo', async () => {
    await openEditor();
    paste('One\n\nTwo\n\nThree\n\nFour');

    await expect.element(line(7)).toHaveFocus();

    await line(4).click();
    await userEvent.keyboard(`${selectAll}{Backspace}`);

    await expect.element(line(1)).toHaveFocus();
    await expect.element(line(1)).toHaveValue('');
    await expect.element(line(2)).not.toBeInTheDocument();

    await userEvent.keyboard(undo);

    await expect.element(line(7)).toHaveValue('Four');

    await userEvent.keyboard(`${selectAll}{Delete}`);

    await expect.element(line(2)).not.toBeInTheDocument();
    await expect.element(line(1)).toHaveValue('');
  });

  it('replaces the selected lyrics while keeping chords, cues and the next section', async () => {
    await openEditor();
    const chorus = '{soc}\n[C]Chorus\n{eoc}';
    paste(`{sov}\n[G]One\n{c: Pause}\nTwo\n{x_custom: 1}\nThree\n{eov}\n${chorus}`);

    await expect.element(line(3)).toHaveValue('Three');

    await line(2).click();
    await userEvent.keyboard(selectAll);
    paste('New\r\n[D]Day');

    await expect.element(line(2)).toHaveFocus();

    await userEvent.keyboard('!');
    await page.getByRole('button', { name: 'ChordPro source editor' }).click();

    await expect
      .element(page.getByRole('textbox', { name: 'Lyrics and chords' }))
      .toHaveValue(`{sov}\n[G]New\n{c: Pause}\n[D]Day!\n{x_custom: 1}\n{eov}\n${chorus}`);
  });

  it('replaces the selection by typing and cancels it on a click', async () => {
    await openEditor();
    paste('One\nTwo\nThree');

    await expect.element(line(3)).toHaveFocus();

    await userEvent.keyboard(selectAll);
    await line(2).click();
    await userEvent.keyboard('{End}!');

    await expect.element(line(2)).toHaveValue('Two!');

    await userEvent.keyboard(`${selectAll}New`);

    await expect.element(line(1)).toHaveValue('New');
    await expect.element(line(2)).not.toBeInTheDocument();
  });

  it('collapses a section selection at the last lyric when the first row is blank', async () => {
    await openEditor();
    paste('\nTwo\nThree');

    await expect.element(line(3)).toHaveFocus();

    await userEvent.keyboard(`${selectAll}{ArrowRight}!`);

    await expect.element(line(3)).toHaveValue('Three!');
    await expect.element(line(2)).toHaveValue('Two');
  });

  it('uses paragraph and line breaks from web pages and plain text for Shift-paste', async () => {
    await openEditor();
    const text = 'One\n\nTwo words\nThree';
    const html = `<div>
      <p>One</p>
      <p><strong>Two</strong> <em>words</em><br>Three</p>
    </div>`;
    paste(text, html);

    await expect.element(line(3)).toHaveFocus();
    await expect.element(line(2)).toHaveValue('Two words');
    await expect.element(line(3)).toHaveValue('Three');

    await userEvent.keyboard(selectAll);
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, shiftKey: true, key: 'V' }),
    );
    paste(text, html);

    await expect.element(line(4)).toHaveFocus();
    await expect.element(line(2)).toHaveValue('');
    await expect.element(line(4)).toHaveValue('Three');
  });

  it('imports preformatted ChordPro lines without flattening the headers', async () => {
    await openEditor();
    paste('', '<pre>{t: Rise}\n{key: D}\n[D]Rise</pre>');

    await expect.element(line(1)).toHaveValue('Rise');

    const title = page.getByRole('textbox', { name: 'Title', exact: true });

    await expect.element(title).toHaveValue('Rise');
    await expect.element(page.getByRole('button', { name: 'Edit D on line 1' })).toBeVisible();
  });

  it('keeps intentional blank lines and excludes hidden markup in an HTML-only paste', async () => {
    await openEditor();
    paste('', '<p>One</p><p><br></p><div>Two<br><br>Three<br><script>ignore()</script></div>');

    await expect.element(line(6)).toHaveFocus();
    await expect.element(line(1)).toHaveValue('One');
    await expect.element(line(2)).toHaveValue('');
    await expect.element(line(3)).toHaveValue('Two');
    await expect.element(line(4)).toHaveValue('');
    await expect.element(line(5)).toHaveValue('Three');
    await expect.element(line(6)).toHaveValue('');
  });

  it('keeps an unmarked verse editable when cutting all lyrics before a chorus', async () => {
    await openEditor();
    paste('One\nTwo\n{soc}\n[C]Sing\n{eoc}');

    await expect.element(line(2)).toHaveValue('Two');

    await userEvent.keyboard(selectAll);
    const clipboardData = new DataTransfer();
    document.activeElement?.dispatchEvent(
      new ClipboardEvent('cut', { clipboardData, bubbles: true, cancelable: true }),
    );

    expect(clipboardData.getData('text/plain')).toBe('One\nTwo');
    await expect.element(line(1)).toHaveValue('');

    await userEvent.keyboard('New');
    await page.getByRole('button', { name: 'ChordPro source editor' }).click();

    await expect
      .element(page.getByRole('textbox', { name: 'Lyrics and chords' }))
      .toHaveValue('{start_of_verse: Verse 1}\nNew\n{end_of_verse}\n{soc}\n[C]Sing\n{eoc}');
  });

  it('moves the caret across short lines and cues without crossing section boundaries', async () => {
    await openEditor();
    paste('{sov}\n[Em]Longer\n{c: Pause}\nA\nWorld\n{eov}\n{soc}\nNext\n{eoc}');

    await expect.element(line(3)).toHaveValue('World');

    await line(1).click();
    await userEvent.keyboard('{Home}{ArrowRight>3/}{ArrowDown}');

    await expect.element(line(2)).toHaveFocus();
    await expect.element(line(2)).toHaveProperty('selectionStart', 1);

    await userEvent.keyboard('{ArrowDown}');

    await expect.element(line(3)).toHaveFocus();
    await expect.element(line(3)).toHaveProperty('selectionStart', 3);

    await userEvent.keyboard('{ArrowDown}');

    await expect.element(line(3)).toHaveFocus();

    await userEvent.keyboard('{ArrowUp}{ArrowUp}');

    await expect.element(line(1)).toHaveFocus();
    await expect.element(line(1)).toHaveProperty('selectionStart', 3);

    await userEvent.keyboard(`{ArrowDown}{${modifier}>}{ArrowLeft}{/${modifier}}`);

    await expect.element(line(2)).toHaveProperty('selectionStart', 0);

    await userEvent.keyboard('{ArrowDown}');

    await expect.element(line(3)).toHaveProperty('selectionStart', 0);
  });
});
