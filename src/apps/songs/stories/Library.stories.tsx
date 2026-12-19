import preview from '@sundae/storybook/preview';
import { expect, within } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { songsPreview } from './Story';

const meta = preview.meta({
  ...songsPreview,
  tags: ['fictional'],
  title: 'Prototypes/Songs/Library',
  parameters: {
    ...songsPreview.parameters,
    docs: {
      description: {
        component:
          'Explore the first release with sample music. Switch libraries, find lyrics across chord changes, open a chart or start a draft. Changes stay in this story.',
      },
    },
  },
  render: () => <Library />,
});

export const Browse = meta.story({});

export const LyricSearch = meta.story({
  async play({ canvas, globals, userEvent }) {
    const french = globals.locale === 'fr';
    const labels = french ? fr.SongsLibrary : en.SongsLibrary;
    await userEvent.type(canvas.getByRole('searchbox'), french ? 'frais sous' : 'beneath the');
    await expect(canvas.getByText(labels.river)).toBeVisible();
    await expect(canvas.queryByText(labels.peace)).not.toBeInTheDocument();
  },
});

export const Mobile = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = fr.SongsLibrary;
    await userEvent.click(canvas.getByText(labels.peace));
    await expect(canvas.getByRole('heading', { name: labels.peace })).toBeVisible();
    const toggle = canvas.getByRole('switch', { name: labels.show_chords });
    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const NoResults = meta.story({
  render: () => <Library initialSearch="xyz" />,
});

export const PersonalLibrary = meta.story({
  render: () => <Library library="personal" />,
});

export const SwitchLibraries = meta.story({
  async play({ canvas, canvasElement, globals, userEvent }) {
    const labels = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.type(canvas.getByRole('searchbox'), labels.morning);
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.includes(labels.switch_library) }),
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole('menuitem', { name: labels.choir }),
    );
    await expect(canvas.getByRole('searchbox')).toHaveValue('');
    await expect(canvas.queryByText(labels.morning)).not.toBeInTheDocument();
    await expect(canvas.getByText(labels.word)).toBeVisible();
  },
});

export const ArchivedSongs = meta.story({ render: () => <Library screen="archive" /> });

export const MobileLibrary = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement }) {
    await expect(canvas.getByText(fr.SongsLibrary.morning)).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});

export const FilteredFavorites = meta.story({
  async play({ canvas, globals, userEvent }) {
    const t = (globals.locale === 'fr' ? fr : en).SongsLibrary;
    await userEvent.click(canvas.getByRole('tab', { name: t.favorites }));
    await userEvent.click(canvas.getByRole('button', { name: t.filter }));
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: t.tag }), t.bright);
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: t.key }), 'G');
    await expect(canvas.getByText(t.morning)).toBeVisible();
    await expect(canvas.queryByText(t.peace)).not.toBeInTheDocument();
  },
});
