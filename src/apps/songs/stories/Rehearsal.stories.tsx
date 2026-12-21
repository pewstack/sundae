import preview from '@sundae/storybook/preview';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { useTranslations } from 'use-intl';
import type { SongsView } from '../src/contracts';
import { SongsWorkspace } from '../src/ui/web/Library';
import { songMessages, withSongMessages } from './messages';
import { sampleActions } from './SampleActions';
import { useSamples } from './useSamples';

function Rehearsal() {
  const [view, setView] = useState<SongsView>({});
  const { songs, collections } = useSamples();
  const sample = useTranslations('SongStories');
  // oxlint-disable-next-line react/hook-use-state -- Keep the same in-memory store across navigation.
  const [actions] = useState(() => {
    const [opening] = songs;
    const alternate = opening
      ? [
          {
            ...opening,
            arrangement: sample('duo'),
            id: 'duo',
            revisionId: 'duo',
            key: 'Dm' as const,
          },
        ]
      : [];
    return sampleActions({ songs: [...songs, ...alternate], collections, canEdit: true });
  });
  return (
    <SongsWorkspace
      section="collections"
      churchName="First Light"
      storageKey="sundae.songs.rehearsal"
      actions={actions}
      view={view}
      onNavigate={setView}
    />
  );
}

const meta = preview.meta({
  title: 'Prototypes/Songs/Rehearsal',
  tags: ['fictional', 'visual'],
  decorators: [withSongMessages],
  render: Rehearsal,
});

export const StageMobile = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages('fr');
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('button', {
        name: (name) => name.startsWith(`1 ${samples.morning.title}`),
      }),
    );
    await expect(canvas.queryByRole('button', { name: samples.play })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: labels.stage }));
    const dialog = await page.findByRole('dialog');
    const stage = within(dialog);
    await expect(dialog).toHaveStyle({ colorScheme: 'dark' });
    await userEvent.click(stage.getByRole('button', { name: labels.final_chorus }));
    await expect(stage.getByRole('heading', { name: labels.final_chorus })).toBeVisible();
    await userEvent.keyboard('{ArrowUp}');
    await expect(stage.getByRole('heading', { name: labels.bridge })).toBeVisible();
    await userEvent.click(stage.getByRole('button', { name: labels.stage_settings }));
    if (navigator.wakeLock) {
      await expect(stage.getByRole('switch', { name: labels.keep_awake })).not.toBeChecked();
    }
    await userEvent.selectOptions(stage.getByRole('combobox', { name: labels.capo }), '2');
    await userEvent.click(stage.getByRole('switch', { name: labels.large }));
    await expect(stage.getByText('Accords en F · Capodastre 2 · Son en G')).toBeVisible();
    await expect(dialog.clientWidth).toBeLessThanOrEqual(320);
    const chart = stage.getByRole('region', { name: labels.chart });
    await expect(chart.scrollWidth).toBeLessThanOrEqual(chart.clientWidth);
    await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    await userEvent.keyboard('{ArrowRight}');
    await expect(stage.getByRole('heading', { name: samples.river.title })).toBeVisible();
    await expect(stage.getByRole('combobox', { name: labels.capo })).toHaveValue('0');
    await userEvent.keyboard('{Escape}');
    await expect(await canvas.findByRole('heading', { name: samples.river.title })).toBeVisible();
    await waitFor(async () => {
      await expect(canvas.getByRole('button', { name: labels.stage })).toHaveFocus();
    });
    await userEvent.click(canvas.getByRole('button', { name: labels.stage_settings }));
    await expect(canvas.getByRole('switch', { name: labels.large })).toBeChecked();
  },
});

export const ClaimCollection = meta.story({
  async play({ canvas, canvasElement, userEvent, globals }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const page = within(canvasElement.ownerDocument.body);
    const picker = { name: labels.collection };
    const initial = await canvas.findByRole('combobox', picker);
    const claim = { name: labels.claim_collection };
    await expect(canvas.queryByRole('button', claim)).not.toBeInTheDocument();
    await userEvent.selectOptions(initial, 'last-week');
    await userEvent.click(await canvas.findByRole('button', claim));
    await waitFor(async () => {
      await expect(canvas.queryByRole('button', claim)).not.toBeInTheDocument();
    });
    await expect(canvas.getByRole('combobox', picker)).toHaveDisplayValue(
      `${samples.last_week} · ${labels.collection_public}`,
    );
    await userEvent.click(canvas.getByRole('button', { name: labels.edit_collection }));
    const edit = within(await page.findByRole('dialog'));
    await userEvent.click(edit.getByRole('radio', { name: labels.collection_private }));
    await userEvent.click(edit.getByRole('button', { name: labels.save_collection }));
    await expect(await canvas.findByRole('combobox', picker)).toHaveDisplayValue(
      `${samples.last_week} · ${labels.collection_private}`,
    );
  },
});

export const PrepareCollection = meta.story({
  async play({ canvas, canvasElement, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const options = labels.actions.replace('{title}', samples.morning.title);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole('button', { name: labels.duplicate_collection }));
    const duplicate = within(await page.findByRole('dialog'));
    await expect(duplicate.getByRole('radio', { name: labels.collection_private })).toBeChecked();
    await userEvent.click(duplicate.getByRole('button', { name: labels.duplicate_collection }));
    const picker = await canvas.findByRole('combobox', { name: labels.collection });
    const title = labels.collection_copy_name.replace('{title}', samples.friday);
    await expect(picker).toHaveDisplayValue(`${title} · ${labels.collection_private}`);
    await userEvent.click(canvas.getByRole('button', { name: options }));
    await userEvent.click(await page.findByRole('menuitem', { name: labels.repeat_song }));
    await waitFor(async () => {
      await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
    });
    const [first, repeat] = canvas.getAllByRole('listitem');
    if (!first || !repeat) {
      throw new Error('Missing opening pair');
    }
    await userEvent.click(within(first).getByRole('button', { name: options }));
    await userEvent.click(await page.findByRole('menuitem', { name: labels.change_version }));
    const dialog = within(await page.findByRole('dialog'));
    await userEvent.selectOptions(
      dialog.getByRole('combobox', { name: labels.arrangement_version }),
      'duo',
    );
    await userEvent.click(dialog.getByRole('button', { name: labels.apply_version }));
    await waitFor(async () => {
      await expect(first).toHaveTextContent(samples.duo);
      await expect(first).toHaveTextContent('Dm');
      await expect(repeat).toHaveTextContent(labels.acoustic);
    });
    await userEvent.selectOptions(picker, 'friday');
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
    await expect(canvas.queryByText(`${samples.duo} · v1`)).not.toBeInTheDocument();
  },
});
