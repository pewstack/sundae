import preview from '@sundae/storybook/preview';
import { NextIntlClientProvider } from 'next-intl';
import { expect } from 'storybook/test';
import { Library } from './Library';
import en from './locales/en.json';
import fr from './locales/fr.json';

const meta = preview.meta({
  title: 'Prototypes/Songs/Library',
  tags: ['fictional'],
  decorators: [
    (Story, context) => {
      const locale = context.globals.locale === 'fr' ? 'fr' : 'en';
      return (
        <NextIntlClientProvider locale={locale} messages={locale === 'fr' ? fr : en}>
          <Story />
        </NextIntlClientProvider>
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
    const labels = french ? fr.SongsLibrary : en.SongsLibrary;
    await userEvent.type(canvas.getByRole('searchbox'), french ? 'frais sous' : 'beneath the');
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    await expect(canvas.getByRole('heading', { name: labels.river.title })).toBeVisible();
  },
});

export const Mobile = meta.story({
  globals: { locale: 'fr', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement, userEvent }) {
    const labels = fr.SongsLibrary;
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
