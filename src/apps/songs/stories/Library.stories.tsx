import preview from '@sundae/storybook/preview';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { IntlProvider } from 'use-intl';
import type { SongsSection, SongsView } from '../src/contracts';
import en from '../src/locales/en.json';
import fr from '../src/locales/fr.json';
import { SongsWorkspace } from '../src/ui/web/Library';

function Library(props: { initialSearch?: string; section?: SongsSection; readOnly?: boolean }) {
  const [view, setView] = useState<SongsView>({ search: props.initialSearch });
  return (
    <SongsWorkspace
      section={props.section ?? 'library'}
      canEdit={!props.readOnly}
      view={view}
      onNavigate={setView}
    />
  );
}

const meta = preview.meta({
  title: 'Prototypes/Songs/Library',
  tags: ['fictional', 'visual'],
  decorators: [
    (Story, context) => {
      const locale = context.globals.locale === 'fr' ? 'fr' : 'en';
      return (
        <IntlProvider locale={locale} messages={locale === 'fr' ? fr : en}>
          <Story />
        </IntlProvider>
      );
    },
  ],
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

export const Browse = meta.story({});

export const LyricSearch = meta.story({
  async play({ canvas, globals, userEvent }) {
    const french = globals.locale === 'fr';
    const labels = french ? fr.Songs : en.Songs;
    await userEvent.type(canvas.getByRole('searchbox'), french ? 'frais sous' : 'beneath the');
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(labels.river.title) }),
    );
    await expect(canvas.getByRole('heading', { name: labels.river.title })).toBeVisible();
  },
});

export const Mobile = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = fr.Songs;
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(labels.peace.title) }),
    );
    await expect(canvas.getByRole('heading', { name: labels.peace.title })).toBeVisible();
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
  render: () => <Library section="setlists" />,
  async play({ canvas, userEvent }) {
    const labels = en.Songs;
    await userEvent.click(canvas.getByRole('button', { name: /^1 Light of the morning/u }));
    const key = canvas.getByRole('combobox', { name: labels.key });
    await userEvent.selectOptions(key, 'A');
    await expect(canvas.getByText('E/G♯')).toBeVisible();
    await expect(canvas.getAllByText('F♯m7')[0]).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: labels.save_set_key }));
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: labels.capo }), '2');
    await expect(canvas.getByText('D/F♯')).toBeVisible();
    await expect(canvas.getByText('G shapes · Capo 2 · Sounds in A')).toBeVisible();
  },
});

export const Drafts = meta.story({
  render: () => <Library section="drafts" />,
});

export const ReadOnly = meta.story({
  render: () => <Library readOnly />,
  async play({ canvas }) {
    await expect(canvas.queryByRole('button', { name: en.Songs.new_song })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: en.Songs.edit })).not.toBeInTheDocument();
  },
});
