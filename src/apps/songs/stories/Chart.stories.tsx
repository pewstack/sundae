import preview from '@sundae/storybook/preview';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { IntlProvider } from 'use-intl';
import { songsApp } from '../src/AppDefinition';
import type { SongEdit } from '../src/contracts';
import en from '../src/locales/en.json';
import fr from '../src/locales/fr.json';
import { Chart } from '../src/ui/web/Chart';
import { SongEditor } from '../src/ui/web/SongEditor';
import { sampleActions } from './SampleActions';

const meta = preview.meta({
  title: 'Prototypes/Songs/Chart',
  tags: ['fictional', 'visual'],
  parameters: { palette: songsApp.appearance.palette },
  decorators: [
    (Story, context) => {
      const french = context.globals.locale === 'fr';
      return (
        <IntlProvider locale={french ? 'fr' : 'en'} messages={french ? fr : en}>
          <Story />
        </IntlProvider>
      );
    },
  ],
});

export const InlineFormatting = meta.story({
  tags: ['!dev'],
  render: () => <Chart chart="<b>Morning</b> <script>echo</script>" chords={false} />,
  async play({ canvas, canvasElement }) {
    await expect(canvas.getByText('Morning <script>echo</script>')).toBeVisible();
    await expect(canvasElement.querySelector('script')).toBeNull();
  },
});

export const ZoomedChart = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  render: () => (
    <article lang="fr" style={{ zoom: 2 }}>
      <h2 className="mb-4 text-heading-3">{fr.Songs.morning.title}</h2>
      <Chart
        chart={
          '{sov}\n[D]Lu[E/G♯]mière du matin\n{eov}\n{soc}\n[Bm7]Joie[C] [F♯m7]extraordinaire\n{eoc}'
        }
        chords
      />
      <div className="mt-4" lang="en">
        <Chart chart={'# Verse 1\n[G]Mor[D/F♯]ning [Em7]light'} chords />
      </div>
    </article>
  ),
  async play({ canvas, canvasElement }) {
    await canvasElement.ownerDocument.fonts.ready;
    await expect(canvas.getByRole('heading', { name: fr.Songs.verse_heading })).toBeVisible();
    const chord = canvas.getByText('E/G♯').getBoundingClientRect();
    const syllable = canvas.getByText('mière').getBoundingClientRect();
    await expect(chord.left).toBeCloseTo(syllable.left, 0);
    await expect(chord.bottom).toBeLessThanOrEqual(syllable.top);
    const trailing = canvas.getByText('C').getBoundingClientRect();
    await expect(trailing.top).toBeCloseTo(canvas.getByText('Bm7').getBoundingClientRect().top, 0);
    const bass = canvas.getByText('D/F♯').getBoundingClientRect();
    const ending = canvas.getByText('ning').getBoundingClientRect();
    await expect(bass.left).toBeCloseTo(ending.left, 0);
    await expect(bass.bottom).toBeLessThanOrEqual(ending.top);
    await expect(canvas.getByText('[G]Mor[D/F♯]ning [Em7]light')).toHaveClass('sr-only');
    await expect(canvas.getByText('D/F♯').closest('[aria-hidden]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

function Editor() {
  const [song, setSong] = useState<SongEdit>();
  return (
    <>
      <SongEditor
        churchName="First Light"
        storageKey="sundae.songs.chart-preview"
        onSave={async (edit) => {
          const actions = sampleActions({ songs: [], collections: [], canEdit: true });
          const result = await actions.change({ type: 'publish', song: edit });
          if (result.status === 'ok') {
            setSong(result.snapshot.library[0]);
          }
          return result.status === 'ok';
        }}
      />
      {song && (
        <article className="mt-4">
          <h2 className="text-heading-3">{song.title}</h2>
          <Chart chart={song.chart} chords />
        </article>
      )}
    </>
  );
}

export const KeyboardEditor = meta.story({
  globals: { viewport: { value: 'mobile' } },
  render: Editor,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = en.Songs;
    const page = within(canvasElement.ownerDocument.body);
    canvas.getByRole('button', { name: labels.new_song }).focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await page.findByRole('dialog');
    const form = within(dialog);
    await waitFor(async () => {
      await expect(form.getByRole('button', { name: labels.import_chordpro })).toHaveFocus();
    });
    await userEvent.tab();
    await userEvent.keyboard('Morning');
    const text = form.getByRole('textbox', { name: labels.chart });
    text.focus();
    await userEvent.keyboard('Morning{Home}{ArrowRight}{ArrowRight}{ArrowRight}');
    await userEvent.tab();
    await userEvent.tab();
    await expect(form.getByRole('button', { name: labels.insert_chord })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(text).toHaveFocus();
    await expect(text).toHaveValue('Mor[G]ning');
    await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    form.getByRole('button', { name: labels.save_song }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await canvas.findByRole('heading', { name: 'Morning' })).toBeVisible();
  },
});
