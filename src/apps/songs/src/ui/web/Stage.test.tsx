import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { PreferenceEdit, Song } from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import messages from '../../locales/en.json';
import { defaultPreferences } from '../../Preferences';
import { Stage } from './Stage';

const song: Song = {
  ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
  title: 'Daybreak',
  chart: `# Verse\nFirst light\n# Chorus\nSing together\n${'Morning comes\n'.repeat(20)}`,
  revision: 1,
  revisionId: crypto.randomUUID(),
  publishedAt: '2026-01-01T12:00:00Z',
  publishedBy: 'Sam',
  archived: false,
};

describe(Stage, () => {
  it('scrolls past long notes for section changes on mobile', async () => {
    await page.viewport(320, 720);
    const notes = <p>{'Wait for the reading before starting the piano intro. '.repeat(30)}</p>;
    await render(
      <IntlProvider locale="en" messages={messages}>
        <Stage
          items={[
            { id: 'first', song, key: 'G', context: notes },
            { id: 'second', song, key: 'D' },
          ]}
          selected="first"
          inCollection
          preferences={defaultPreferences}
          onPreferences={vi.fn<(edit: PreferenceEdit) => void>()}
          onSelect={vi.fn<(id: string) => void>()}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Stage mode' }).click();
    const region = page.getByRole('region', { name: 'Lyrics and chords' });
    const viewport = region.element();
    // The browser test runs without the host's Tailwind stylesheet.
    viewport.setAttribute('style', 'height: 300px; overflow-y: auto');
    function expectLyricInView(text: string) {
      const line = region.getByText(text).element().getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();

      expect(line.top).toBeGreaterThanOrEqual(bounds.top);
      expect(line.bottom).toBeLessThanOrEqual(bounds.bottom);
    }

    expect(viewport.scrollTop).toBe(0);

    await page.getByRole('button', { name: 'Verse' }).click();
    expectLyricInView('First light');
    await userEvent.keyboard('{ArrowDown}');
    expectLyricInView('Sing together');
    await userEvent.keyboard('{PageDown}');
    await page.getByRole('button', { name: 'All sections' }).click();
    expectLyricInView('First light');

    await userEvent.keyboard('{ArrowRight}');

    expect(viewport.scrollTop).toBe(0);

    await userEvent.keyboard('{PageDown}');
    await page.getByRole('button', { name: 'Chorus' }).click();

    expect(viewport.scrollTop).toBe(0);

    await userEvent.keyboard('{PageDown}');

    expect(viewport.scrollTop).toBeGreaterThan(0);

    await userEvent.keyboard('{ArrowLeft}');

    expect(viewport.scrollTop).toBe(0);
  });
});
