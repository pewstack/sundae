import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { Song, SongLookupResult, SongsActions, SongsNavigation } from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import { initialFilters, libraryMatches, libraryPage } from '../../Library';
import messages from '../../locales/en.json';
import { defaultPreferences } from '../../Preferences';
import { SongsWorkspace } from './Library';
import { PrintChart } from './PrintChart';
import { SongDetail } from './SongDetail';

const current: Song = {
  ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
  title: 'Dawn',
  chart: 'Current lyrics',
  version: 2,
  revision: 2,
  revisionId: crypto.randomUUID(),
  publishedAt: '2026-01-02T12:00:00Z',
  publishedBy: 'Sam',
  archived: false,
};
const previous = {
  ...current,
  chart: 'Earlier lyrics',
  revision: 1,
  revisionId: crypto.randomUUID(),
  publishedAt: '2026-01-01T12:00:00Z',
};
const button = (name: string) => page.getByRole('button', { name, exact: true });

async function selectPrevious() {
  const pending = Promise.withResolvers<SongLookupResult>();
  const actions = {
    read: vi.fn<SongsActions['read']>().mockResolvedValue({
      status: 'ok',
      grants: { canEditLibrary: true, sharedCollections: 'write' },
      snapshot: {
        charts: [current],
        arrangements: [current],
        pinnedIds: [],
        collections: [],
        preferences: defaultPreferences,
        page: libraryPage({
          items: libraryMatches([current]),
          song: current.id,
          filters: initialFilters,
          favorites: new Set(),
        }),
      },
    }),
    change: vi.fn<SongsActions['change']>(),
    verify: vi.fn<SongsActions['verify']>().mockResolvedValue({
      grants: { canEditLibrary: true, sharedCollections: 'write' },
      publicCollectionIds: [],
    }),
    verifyChart: vi.fn<SongsActions['verifyChart']>(),
    lookup: vi
      .fn<SongsActions['lookup']>()
      .mockResolvedValueOnce({ type: 'versions', versions: [current, previous] })
      .mockReturnValueOnce(pending.promise),
  };
  await render(
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <SongsWorkspace
        section="library"
        actions={actions}
        view={{ song: current.id }}
        churchName="North"
        storageKey={crypto.randomUUID()}
        onNavigate={vi.fn<SongsNavigation['onNavigate']>()}
        getLink={() => 'https://example.test/songs'}
      />
    </IntlProvider>,
  );
  await page.getByText('Version history').click();
  const versions = page.getByRole('combobox', { name: 'Published version' });
  await versions.selectOptions(previous.revisionId);
  return { actions, pending, versions };
}

describe(SongDetail, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('withholds chart actions until the selected version loads and prints that version', async () => {
    const printed: string[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => {
      printed.push(document.querySelector('article')?.textContent ?? '');
    });
    const { actions, pending, versions } = await selectPrevious();

    await expect.element(versions).toHaveValue(previous.revisionId);
    await expect.element(button('Print chart')).not.toBeInTheDocument();
    await expect.element(button('Stage mode')).not.toBeInTheDocument();
    await expect.element(button('Edit song')).not.toBeInTheDocument();
    await expect.element(button('Share link')).not.toBeInTheDocument();
    await expect.element(button('Options for Dawn')).not.toBeInTheDocument();

    const download = page.getByRole('button', { name: /Export ChordPro/u });

    await expect.element(download).not.toBeInTheDocument();
    expect(actions.verifyChart).not.toHaveBeenCalled();

    pending.resolve({ type: 'revision', song: previous });

    await expect.element(download).toBeEnabled();
    await expect.element(button('Stage mode')).toBeEnabled();

    const verification = Promise.withResolvers<'ok'>();
    actions.verifyChart.mockReturnValueOnce(verification.promise);
    await button('Print chart').click();
    await button('Open print preview').click();

    expect(actions.verifyChart).toHaveBeenCalledWith({ revisionId: previous.revisionId });
    expect(printed).toHaveLength(0);

    verification.resolve('ok');

    await expect.poll(() => printed).toEqual([expect.stringContaining(previous.chart)]);
  });

  it('rejects a mismatched revision and lets the musician switch back', async () => {
    const { pending, versions } = await selectPrevious();
    pending.resolve({ type: 'revision', song: current });

    await expect.element(page.getByText(messages.Songs.missing_record)).toBeVisible();
    await expect.element(button('Print chart')).not.toBeInTheDocument();

    await versions.selectOptions(current.revisionId);

    await expect.element(button('Print chart')).toBeEnabled();
    await expect.element(button('Edit song')).toBeEnabled();
  });

  it('keeps the picker available after a failed lookup', async () => {
    const { actions, pending, versions } = await selectPrevious();

    await expect
      .poll(() => actions.lookup.mock.lastCall?.[0])
      .toEqual({
        type: 'revision',
        revisionId: previous.revisionId,
      });

    pending.reject(new Error('Offline'));

    await expect.element(page.getByText(messages.Songs.failed)).toBeVisible();
    await expect.element(versions).toHaveValue(previous.revisionId);
    await expect.element(button('Print chart')).not.toBeInTheDocument();

    await versions.selectOptions(current.revisionId);

    await expect.element(page.getByRole('article')).toHaveTextContent(current.chart);
  });
});

describe(PrintChart, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('skips printing when the chart changes during verification', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const verification = Promise.withResolvers<boolean>();
    const verify = vi.fn<() => Promise<boolean>>().mockReturnValue(verification.promise);
    const preview = (song: Song) => (
      <IntlProvider locale="en" messages={messages}>
        <PrintChart
          song={song}
          performanceKey={song.key}
          capo={0}
          chords
          large={false}
          onVerify={verify}
        />
      </IntlProvider>
    );
    const view = await render(preview(current));
    await button('Print chart').click();
    await button('Open print preview').click();
    await view.rerender(preview(previous));
    verification.resolve(true);

    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(button('Print chart')).toHaveFocus();
    expect(print).not.toHaveBeenCalled();
  });
});
