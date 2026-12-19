import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { plainLyrics } from './Model';
import { songsPreview } from './Story';

const meta = preview.meta({
  ...songsPreview,
  tags: ['fictional'],
  title: 'Prototypes/Songs/Writing',
  parameters: {
    ...songsPreview.parameters,
    docs: {
      description: {
        component:
          'Capture a private idea, place chords over syllables and arrange a repeated chorus. Switch to ChordPro to inspect the same chart. Publishing creates a new revision and keeps rehearsed sets intact. Recording, saves and device sync are simulated in this preview.',
      },
    },
  },
  render: () => <Library screen="edit" />,
});

export const Arrangement = meta.story({});

export const PrivateIdea = meta.story({
  globals: { viewport: { value: 'mobile' }, locale: 'fr' },
  render: () => <Library screen="new" library="personal" />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = fr.SongsEditor;
    const lyric = plainLyrics(fr.SongsLibrary.morning_verse).split('\n')[0] ?? '';
    await userEvent.click(canvas.getByRole('button', { name: labels.record }));
    await userEvent.click(canvas.getByRole('button', { name: labels.stop }));
    await userEvent.type(canvas.getByRole('textbox', { name: labels.lyrics }), lyric);
    await userEvent.keyboard('{Home}');
    await userEvent.click(canvas.getByRole('button', { name: 'G' }));
    await userEvent.click(canvas.getByRole('tab', { name: labels.source }));
    await expect(canvas.getByRole('textbox', { name: labels.source })).toHaveValue(
      `{start_of_verse: ${fr.SongsLibrary.verse}}\n[G]${lyric}\n{end_of_verse}`,
    );
    await userEvent.click(canvas.getByRole('tab', { name: labels.write }));
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const RepeatedChorus = meta.story({
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = (globals.locale === 'fr' ? fr : en).SongsEditor;
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(labels.chorus) }),
    );
    await userEvent.click(canvas.getByRole('button', { name: labels.actions }));
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
    await userEvent.click(within(menu).getByRole('menuitem', { name: labels.repeat }));
    await expect(canvas.getByRole('button', { name: labels.vary })).toBeVisible();
  },
});

export const ChordPro = meta.story({
  async play({ canvas, globals, userEvent }) {
    const labels = (globals.locale === 'fr' ? fr : en).SongsEditor;
    await userEvent.click(canvas.getByRole('tab', { name: labels.source }));
    await expect(canvas.getByRole('textbox', { name: labels.source })).toBeVisible();
  },
});

export const Versions = meta.story({
  async play({ canvas, globals, userEvent }) {
    const labels = (globals.locale === 'fr' ? fr : en).SongsEditor;
    await userEvent.click(canvas.getByRole('tab', { name: labels.versions }));
    await expect(canvas.getAllByRole('button', { name: labels.restore })).toHaveLength(2);
  },
});

export const InterruptedDraft = meta.story({
  render: () => <Library screen="edit" library="personal" issue="recovery" />,
});

export const ConflictingEdits = meta.story({
  render: () => <Library screen="edit" issue="conflict" />,
});

export const SaveFailure = meta.story({
  render: () => <Library screen="edit" issue="failed" />,
});
