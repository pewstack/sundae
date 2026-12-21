import preview from '@sundae/storybook/preview';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { useTranslations } from 'use-intl';
import { transposeChart } from '../src/Chart';
import type { Song, SongsActions, SongsSection, SongsView } from '../src/contracts';
import { SongsWorkspace } from '../src/ui/web/Library';
import { songMessages, withSongMessages } from './messages';
import { renderRecording } from './Recording';
import { sampleActions } from './SampleActions';
import { useSamples } from './useSamples';

function alternate(song: Song, options: Pick<Song, 'arrangement' | 'key' | 'tempo'>) {
  const id = `${song.id}-${options.key}`;
  return {
    ...song,
    ...options,
    id,
    revisionId: id,
    chart: transposeChart(song.chart, { from: song.key, to: options.key }),
  };
}

function Library(props: {
  initialSearch?: string;
  section?: SongsSection;
  readOnly?: boolean;
  withArrangements?: boolean;
}) {
  const t = useTranslations('Songs');
  const sample = useTranslations('SongStories');
  const { songs, collections } = useSamples();
  const [story, setStory] = useState<{ view: SongsView; actions: SongsActions }>(() => {
    const library = [...songs];
    const [morning, river] = songs;
    if (props.withArrangements && morning && river) {
      library.push(
        alternate(morning, { arrangement: t('piano'), key: 'C', tempo: 72 }),
        alternate(river, { arrangement: t('full_band'), key: 'G', tempo: 112 }),
        alternate(river, { arrangement: t('choir'), key: 'F', tempo: 76 }),
      );
    }
    return {
      view: { search: props.initialSearch },
      actions: sampleActions({ songs: library, collections, canEdit: !props.readOnly }),
    };
  });
  return (
    <SongsWorkspace
      section={props.section ?? 'library'}
      churchName="First Light"
      storageKey="sundae.songs.story"
      actions={story.actions}
      badge={sample('prototype')}
      renderSongExtras={renderRecording}
      view={story.view}
      onNavigate={(view) => {
        setStory({ ...story, view });
      }}
    />
  );
}

const meta = preview.meta({
  title: 'Prototypes/Songs/Library',
  tags: ['fictional', 'visual'],
  decorators: [withSongMessages],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          'Find a song by title or a remembered lyric, select a result and switch between chords and lyrics. The three sample charts stay in this preview.',
      },
    },
  },
  render: () => <Library />,
});

function DesktopLibrary() {
  return (
    <div className="bg-sheet px-4 md:h-dvh">
      <Library />
    </div>
  );
}

export const Browse = meta.story({
  tags: ['workspace'],
  globals: { viewport: { value: 'desktop' } },
  render: DesktopLibrary,
  async play({ canvas, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const add = await canvas.findByRole('button', { name: labels.new_song });
    const filter = canvas.getByRole('button', { name: labels.filter }).getBoundingClientRect();
    const stage = canvas.getByRole('button', { name: labels.stage }).getBoundingClientRect();
    const details = canvas.getByRole('heading', { name: labels.arrangements });
    await expect(add.getBoundingClientRect().top).toBeCloseTo(filter.top, 0);
    await expect(add.getBoundingClientRect().left).toBeGreaterThan(filter.right);
    await expect(stage.right).toBeGreaterThan(details.getBoundingClientRect().left);

    const hide = canvas.getByRole('button', { name: labels.hide_details });
    const chart = canvas.getByRole('article');
    const width = chart.clientWidth;
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    await expect(hide).toHaveTextContent(/^$/u);
    await expect(details).toBeVisible();
    await userEvent.click(hide);
    await expect(details).not.toBeVisible();
    await expect(chart.clientWidth).toBeGreaterThan(width);

    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.startsWith(samples.river.title) }),
    );
    const byline = labels.written_by.replace('{writer}', samples.river.writer);
    await expect(canvas.getByText(byline)).toBeVisible();
    const show = canvas.getByRole('button', { name: labels.show_details });
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(show).toHaveTextContent(/^$/u);
    await userEvent.click(show);
    const panel = canvas.getByRole('complementary', { name: labels.details });
    await expect(panel).toBeVisible();
    await expect(show).toHaveAttribute('aria-controls', panel.id);
    await expect(canvas.getByRole('article').clientWidth).toBe(width);
  },
});

export const NestedArrangements = meta.story({
  tags: ['workspace'],
  globals: { viewport: { value: 'desktop' } },
  render: () => (
    <div className="bg-sheet px-4 md:h-dvh">
      <Library withArrangements />
    </div>
  ),
  async play({ canvas, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const morning = await canvas.findByRole('button', {
      name: (name) => name.startsWith(samples.morning.title),
    });
    const river = canvas.getByRole('button', {
      name: (name) => name.startsWith(samples.river.title),
    });
    await userEvent.click(morning);
    await userEvent.click(river);
    await expect(morning).toHaveAttribute('aria-expanded', 'true');
    const rows = within(canvas.getByRole('list', { name: samples.river.title }));
    await expect(rows.getAllByRole('button')).toHaveLength(3);
    const band = rows.getByRole('button', { name: (name) => name.startsWith(labels.full_band) });
    await userEvent.click(band);
    await expect(band).toHaveAttribute('aria-pressed', 'true');
    await expect(await canvas.findByRole('heading', { name: samples.river.title })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: samples.play })).not.toBeInTheDocument();
    const file = canvas.queryByRole('link', {
      name: (name) => name.startsWith(samples.guide_track),
    });
    await expect(file).not.toBeInTheDocument();
    await expect(canvas.getByRole('combobox', { name: labels.key })).toHaveValue('G');
    const inspector = within(canvas.getByRole('complementary', { name: labels.details }));
    await userEvent.click(
      inspector.getByRole('button', { name: (name) => name.includes(labels.choir) }),
    );
    await expect(band).toHaveAttribute('aria-pressed', 'false');
    await expect(rows.getByRole('button', { pressed: true })).toHaveTextContent(labels.choir);
    await userEvent.click(band);
    await userEvent.click(morning);
    await expect(morning).toHaveAttribute('aria-expanded', 'false');
    await expect(river).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(morning);
    await expect(band).toHaveAttribute('aria-pressed', 'true');
  },
});

export const Create = meta.story({
  tags: ['workspace'],
  globals: { viewport: { value: 'desktop' } },
  render: DesktopLibrary,
  async play({ canvas, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const add = await canvas.findByRole('button', { name: labels.new_song });
    const controlHeight = add.getBoundingClientRect().height;
    const headingSize = (name: string) =>
      getComputedStyle(canvas.getByRole('heading', { name })).fontSize;
    const titleSize = headingSize(samples.morning.title);
    const detailsSize = headingSize(labels.details);
    await userEvent.click(add);
    await expect(await canvas.findByRole('heading', { name: labels.structure })).toBeVisible();
    await expect(headingSize(labels.details)).toBe(detailsSize);
    const title = canvas.getByRole('textbox', { name: labels.title });
    await expect(title).toHaveValue('');
    await expect(getComputedStyle(title).fontSize).toBe(titleSize);
    const save = canvas.getByRole('button', { name: labels.save_song });
    await expect(save.getBoundingClientRect().height).toBe(controlHeight);
    await expect(canvas.getByRole('button', { name: 'F♯dim' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: labels.undo })).toBeDisabled();
  },
});

export const Edit = meta.story({
  tags: ['workspace'],
  globals: { viewport: { value: 'desktop' } },
  render: DesktopLibrary,
  async play({ canvas, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    const edit = await canvas.findByRole('button', { name: labels.edit });
    const controlHeight = edit.getBoundingClientRect().height;
    const heading = canvas.getByRole('heading', { name: samples.morning.title });
    const titleSize = getComputedStyle(heading).fontSize;
    await userEvent.click(edit);
    await expect(await canvas.findByRole('form', { name: labels.edit })).toBeVisible();
    const title = canvas.getByRole('textbox', { name: labels.title });
    await expect(title).toHaveValue(samples.morning.title);
    await expect(getComputedStyle(title).fontSize).toBe(titleSize);
    const publish = canvas.getByRole('button', { name: labels.publish_revision });
    await expect(publish.getBoundingClientRect().height).toBe(controlHeight);
    const structure = canvas.getByRole('heading', { name: labels.structure });
    const details = canvas.getByRole('heading', { name: labels.details });
    await expect(structure.getBoundingClientRect().right).toBeLessThan(
      title.getBoundingClientRect().left,
    );
    await expect(details.getBoundingClientRect().left).toBeGreaterThan(
      title.getBoundingClientRect().right,
    );
  },
});

export const GuideTrack = meta.story({
  async play({ canvas, globals, userEvent }) {
    const labels = songMessages(globals.locale).SongStories;
    const search = await canvas.findByRole('searchbox');
    await userEvent.keyboard('/');
    await expect(search).toHaveFocus();
    const download = canvas.getByRole('link', {
      name: (name) => name.startsWith(labels.guide_track),
    });
    await expect(download).toHaveAttribute('download', `${labels.morning.title}.mp3`);
    const audio = canvas.getByRole('article').querySelector('audio');
    await expect(download).toHaveAttribute('href', audio?.src);
    const loop = canvas.getByRole('button', { name: labels.loop });
    await userEvent.click(loop);
    await expect(loop).toHaveAttribute('aria-pressed', 'true');
    const mute = canvas.getByRole('button', { name: labels.mute });
    await userEvent.click(mute);
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    const forward = canvas.getByRole('button', { name: labels.forward });
    await waitFor(async () => {
      await expect(forward).toBeEnabled();
    });
    await userEvent.click(forward);
    await expect(canvas.getByRole('slider', { name: labels.seek })).toHaveAttribute(
      'aria-valuetext',
      '0:10',
    );
    await userEvent.click(canvas.getByRole('button', { name: labels.rewind }));
    await userEvent.click(mute);
    await userEvent.click(loop);
    await expect(loop).toHaveAttribute('aria-pressed', 'false');
  },
});

export const LyricSearch = meta.story({
  async play({ canvas, globals, userEvent }) {
    const samples = songMessages(globals.locale).SongStories;
    await userEvent.type(await canvas.findByRole('searchbox'), samples.river.search);
    await waitFor(async () => {
      await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    });
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.startsWith(samples.river.title) }),
    );
    await expect(await canvas.findByRole('heading', { name: samples.river.title })).toBeVisible();
    await expect(await canvas.findByRole('button', { name: samples.play })).toBeVisible();
  },
});

export const SwedishLyricSearch = LyricSearch.extend({
  tags: ['!dev'],
  globals: { locale: 'sv' },
});

export const RussianLyricSearch = LyricSearch.extend({
  tags: ['!dev'],
  globals: { locale: 'ru' },
});

export const Mobile = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  render: () => (
    <div className="max-w-xs">
      <Library withArrangements />
    </div>
  ),
  async play({ canvas, canvasElement, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages('fr');
    await userEvent.click(
      await canvas.findByRole('button', { name: (name) => name.startsWith(samples.river.title) }),
    );
    const rows = within(canvas.getByRole('list', { name: samples.river.title }));
    const choir = rows.getByRole('button', { name: (name) => name.startsWith(labels.choir) });
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await userEvent.click(choir);
    const back = canvas.getByRole('button', { name: labels.back });
    await expect(back).toHaveFocus();
    await userEvent.click(back);
    await expect(choir).toHaveFocus();
    await expect(choir).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(
      await canvas.findByRole('button', { name: (name) => name.startsWith(samples.peace.title) }),
    );
    await expect(canvas.getByRole('heading', { name: samples.peace.title })).toBeVisible();
    await expect(canvas.getByRole('button', { name: samples.play })).toBeVisible();
    const settings = canvas.queryByRole('button', { name: labels.stage_settings });
    if (settings) {
      await userEvent.click(settings);
    }
    const toggle = canvas.getByRole('switch', { name: labels.show_chords });
    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const NoResults = meta.story({
  render: () => <Library initialSearch="xyz" />,
});

export const Friday = meta.story({
  render: () => <Library section="collections" />,
  async play({ canvas, globals, userEvent }) {
    const { Songs: labels, SongStories: samples } = songMessages(globals.locale);
    await userEvent.click(
      await canvas.findByRole('button', {
        name: (name) => name.startsWith(`1 ${samples.morning.title}`),
      }),
    );
    const key = canvas.getByRole('combobox', { name: labels.key });
    await userEvent.selectOptions(key, 'A');
    await expect(canvas.getByText(samples.recording_mismatch.replace('{key}', 'G'))).toBeVisible();
    await expect(canvas.getByText('E/G♯')).toBeVisible();
    await expect(canvas.getAllByText('F♯m7')[0]).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: labels.save_collection_key }));
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: labels.capo }), '2');
    await expect(canvas.getByText('D/F♯')).toBeVisible();
    await expect(canvas.getByText('G shapes · Capo 2 · Sounds in A')).toBeVisible();
  },
});

export const ReadOnly = meta.story({
  render: () => <Library readOnly />,
  async play({ canvas, globals }) {
    const labels = songMessages(globals.locale).Songs;
    await canvas.findByRole('searchbox');
    await expect(canvas.queryByRole('button', { name: labels.new_song })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: labels.edit })).not.toBeInTheDocument();
  },
});
