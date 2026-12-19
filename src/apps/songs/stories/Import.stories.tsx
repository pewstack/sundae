import preview from '@sundae/storybook/preview';
import { expect } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { songsPreview } from './Story';

const meta = preview.meta({
  ...songsPreview,
  tags: ['fictional'],
  title: 'Prototypes/Songs/Import and details',
  parameters: {
    ...songsPreview.parameters,
    docs: {
      description: {
        component:
          'Bring in a chart, check a scan against the source, or add an arrangement to an existing song. Text files open locally. Document conversion and link extraction use sample music. No files leave the preview.',
      },
    },
  },
  render: () => <Library screen="import" />,
});

export const Paste = meta.story({});

export const DocumentConsent = meta.story({
  async play({ canvas, globals, userEvent }) {
    const t = globals.locale === 'fr' ? fr.SongsImport : en.SongsImport;
    await userEvent.click(canvas.getByRole('tab', { name: t.scan }));
    await userEvent.click(canvas.getByRole('button', { name: t.sample_scan }));
    await expect(canvas.getByRole('checkbox', { name: t.consent })).not.toBeChecked();
    await expect(canvas.getByRole('button', { name: t.review })).toBeDisabled();
  },
});

export const ReviewScan = meta.story({
  render: () => <Library screen="import" review />,
  async play({ canvas, globals, userEvent }) {
    const t = globals.locale === 'fr' ? fr.SongsImport : en.SongsImport;
    await userEvent.click(canvas.getByRole('radio', { name: t.append }));
    await expect(canvas.getByRole('button', { name: t.save_import })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: t.confirm_chord })).toBeEnabled();
  },
});

export const AddArrangement = meta.story({
  async play({ canvas, globals, userEvent }) {
    const t = globals.locale === 'fr' ? fr.SongsImport : en.SongsImport;
    await userEvent.click(canvas.getByRole('button', { name: t.sample_text }));
    await userEvent.click(canvas.getByRole('button', { name: t.review }));
    await userEvent.click(canvas.getByRole('radio', { name: t.append }));
    await expect(canvas.getByRole('button', { name: t.save_import })).toBeEnabled();
    await userEvent.click(canvas.getByRole('button', { name: t.save_import }));
    await expect(canvas.queryByRole('heading', { name: t.review_title })).not.toBeInTheDocument();
  },
});

export const SongDetails = meta.story({
  render: () => <Library screen="details" />,
});

export const MobileFiles = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  render: () => <Library screen="details" />,
  async play({ canvas, canvasElement, userEvent }) {
    const t = fr.SongsImport;
    await userEvent.click(canvas.getByRole('tab', { name: (name) => name.startsWith(t.files) }));
    await userEvent.type(
      canvas.getByRole('textbox', { name: t.streaming_link }),
      'https://example.org/demo',
    );
    await userEvent.click(canvas.getByRole('button', { name: t.add_link }));
    await expect(canvas.getByRole('checkbox', { name: t.private })).toBeChecked();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
