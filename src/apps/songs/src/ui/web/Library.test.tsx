import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type {
  Collection,
  Song,
  SongLookupResult,
  SongsActions,
  SongsNavigation,
  SongsSnapshot,
} from '../../contracts';
import { finishedEdit, newEdit } from '../../Editing';
import { initialFilters, libraryMatches, libraryPage, pageSize, pickerPage } from '../../Library';
import { maxCollectionEntries } from '../../Limits';
import messages from '../../locales/en.json';
import { defaultPreferences } from '../../Preferences';
import { createCollection } from '../../Rehearsal';
import { AddSong } from './Collections';
import { SongsWorkspace } from './Library';
import { UsageDialog } from './UsageDialog';
import { SongLookupContext } from './useSongLookup';

const song: Song = {
  ...finishedEdit(newEdit({ defaultName: 'Acoustic' })),
  title: 'Dawn',
  chart: '[G]Morning [D/F#]light\n'.repeat(16),
  version: 3,
  revision: 2,
  revisionId: crypto.randomUUID(),
  publishedAt: '2026-01-01T12:00:00Z',
  publishedBy: 'Sam',
  archived: false,
};
const button = (name: string) => page.getByRole('button', { name, exact: true });

describe(UsageDialog, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the remaining uses and export when the next page disappears', async () => {
    const firstPage = (uses: number): SongLookupResult => ({
      type: 'usage',
      report: {
        page: 0,
        entries: Array.from({ length: Math.min(uses, pageSize) }, () => ({
          ...song,
          id: crypto.randomUUID(),
          arrangementId: song.id,
          date: '2025-02-20',
          ccli: '',
          printed: 5,
          projected: 0,
          recorded: 0,
          translated: 0,
        })),
        totals: { uses, printed: uses * 5, projected: 0, recorded: 0, translated: 0 },
      },
    });
    const lookup = vi
      .fn<SongsActions['lookup']>()
      .mockResolvedValueOnce(firstPage(19))
      .mockResolvedValueOnce(firstPage(18))
      .mockResolvedValueOnce(firstPage(0));
    const exportUsage = vi
      .fn<NonNullable<SongsActions['exportUsage']>>()
      .mockResolvedValue('/songs.csv');
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <SongLookupContext value={lookup}>
          <UsageDialog song={song} exportUsage={exportUsage} />
        </SongLookupContext>
      </IntlProvider>,
    );
    await button('Usage history').click();
    await button('Next page').click();

    await expect.element(page.getByText('90', { exact: true })).toBeVisible();
    expect(lookup.mock.lastCall?.[0]).toMatchObject({ type: 'usage', page: 1 });
    expect(page.getByRole('listitem').all()).toHaveLength(18);
    await expect.element(button('Previous page')).not.toBeInTheDocument();
    await expect.element(button('Next page')).not.toBeInTheDocument();
    await expect.element(page.getByText(messages.Songs.no_usage)).not.toBeInTheDocument();

    await button('Download CSV').click();

    expect(exportUsage).toHaveBeenCalledWith(expect.objectContaining({ songId: song.songId }));
    expect(download).toHaveBeenCalledOnce();

    await page.getByLabelText('From').fill('2025-02-21');

    await expect.element(page.getByText(messages.Songs.no_usage)).toBeVisible();
    await expect.element(button('Download CSV')).not.toBeInTheDocument();
  });
});

describe(AddSong, () => {
  it('resets paging on a lyric search and pins the chosen arrangement after a failed save', async () => {
    const collection = createCollection({ title: 'Sunday' });
    const last = { ...song, title: 'Evening', chart: '[G]Night falls' };
    const rows = Array.from({ length: pageSize }, (_, index) => ({
      ...song,
      id: crypto.randomUUID(),
      revisionId: crypto.randomUUID(),
      arrangement: `Part ${index}`,
    }));
    const lookup: SongsActions['lookup'] = async (query) => {
      if (query.type !== 'picker') {
        throw new Error('Expected a picker query');
      }
      return await Promise.resolve({
        type: 'picker' as const,
        results: pickerPage([...rows, last], query),
      });
    };
    const save = vi
      .fn<(next: Collection) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    await render(
      <IntlProvider locale="en" messages={messages}>
        <SongLookupContext value={lookup}>
          <AddSong collection={collection} onSave={save} />
        </SongLookupContext>
      </IntlProvider>,
    );
    await button('Add from library').click();
    const dialog = page.getByRole('dialog');
    await button('Next page').click();
    const evening = dialog.getByRole('button', { name: /Evening/u });

    await expect.element(evening).toBeVisible();

    await dialog.getByRole('searchbox').fill('night falls');

    await expect.element(evening).toHaveTextContent('Night falls');
    await expect.element(button('Previous page')).not.toBeInTheDocument();

    await evening.click();

    await expect.element(evening).toBeEnabled();

    await evening.click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.lastCall?.[0]).toMatchObject({
      id: collection.id,
      entries: [{ revisionId: last.revisionId, key: last.key }],
    });
  });
});

async function openLibrary(collections: Collection[] = []) {
  const items = libraryMatches([song]);
  const snapshot: SongsSnapshot = {
    charts: [song],
    arrangements: items.map((item) => item.song),
    pinnedIds: [],
    collections,
    preferences: { ...defaultPreferences, capos: { [song.id]: 2 } },
    page: libraryPage({
      items,
      song: song.id,
      filters: initialFilters,
      favorites: new Set(),
    }),
  };
  const actions = {
    read: vi
      .fn<SongsActions['read']>()
      .mockResolvedValue({ status: 'ok', snapshot, canEdit: true }),
    change: vi.fn<SongsActions['change']>(),
    verifyChart: vi.fn<SongsActions['verifyChart']>().mockResolvedValue('ok'),
    verify: vi.fn<SongsActions['verify']>().mockResolvedValue({ publicCollectionIds: [] }),
    lookup: vi.fn<SongsActions['lookup']>(),
  };
  const onNavigate = vi.fn<SongsNavigation['onNavigate']>();
  const getLink = vi.fn<NonNullable<SongsNavigation['getLink']>>(
    () => `https://example.test/north/songs?song=${song.id}`,
  );
  await render(
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <SongsWorkspace
        section="library"
        actions={actions}
        view={{ song: song.id }}
        churchName="North"
        storageKey={crypto.randomUUID()}
        onNavigate={onNavigate}
        getLink={getLink}
      />
    </IntlProvider>,
  );

  await expect.element(page.getByRole('heading', { name: song.title })).toBeVisible();

  return { actions, onNavigate, getLink };
}

describe(SongsWorkspace, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the full collection size and appends only the selected revision', async () => {
    const friday = { ...createCollection({ title: 'Friday' }), version: 3, entryCount: 10 };
    const sunday = {
      ...createCollection({ title: 'Sunday' }),
      version: 1,
      entryCount: maxCollectionEntries,
    };
    const { actions } = await openLibrary([friday, sunday]);
    actions.change.mockResolvedValue({ status: 'conflict' });
    await button('Add to collection').click();
    const picker = page.getByRole('dialog', { name: 'Add to collection' });

    await expect.element(picker.getByRole('button', { name: /Sunday/u })).toBeDisabled();

    await picker.getByRole('button', { name: /Friday/u }).click();

    expect(actions.change).toHaveBeenCalledWith(
      {
        type: 'appendEntry',
        collectionId: friday.id,
        version: friday.version,
        revisionId: song.revisionId,
      },
      expect.objectContaining({ song: song.id }),
    );
    await expect.element(picker.getByText(messages.Songs.conflict)).toBeVisible();
  });

  it('reverts a failed favorite change without losing the musician’s saved capo', async () => {
    const { actions } = await openLibrary();
    const pending = Promise.withResolvers<{ status: 'failed' }>();
    actions.change.mockReturnValueOnce(pending.promise);
    const favorite = button('Favorite');
    await favorite.click();

    await expect.element(favorite).toHaveAttribute('aria-pressed', 'true');
    expect(actions.change).toHaveBeenCalledWith(
      { type: 'preferences', edit: { setting: 'favorite', songId: song.songId, value: true } },
      expect.objectContaining({ song: song.id }),
    );

    pending.resolve({ status: 'failed' });

    await expect.element(page.getByText(messages.Songs.failed)).toBeVisible();
    await expect.element(favorite).toHaveAttribute('aria-pressed', 'false');
    await expect.element(page.getByRole('combobox', { name: 'Capo' })).toHaveValue('2');
  });

  it('submits the sounding key independently of the musician’s capo and keeps a conflicted preview', async () => {
    const { actions } = await openLibrary();
    actions.change.mockResolvedValue({ status: 'conflict' });
    const key = page.getByRole('combobox', { name: 'Key', exact: true });
    await key.selectOptions('A');
    await button('Reset').click();

    await expect.element(key).toHaveValue('G');
    expect(actions.change).not.toHaveBeenCalled();

    await key.selectOptions('A');
    await button('Publish new key').click();

    expect(actions.change).toHaveBeenCalledWith(
      {
        type: 'publish',
        song: {
          ...song,
          key: 'A',
          chart: '[A]Morning [E/G♯]light\n'.repeat(16),
        },
      },
      { section: 'library', song: song.id, filters: initialFilters },
    );
    await expect.element(page.getByText(messages.Songs.conflict)).toBeVisible();
    await expect.element(key).toHaveValue('A');
  });

  it('previews the personal part and warns when switching to shorter paper before printing', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const { actions } = await openLibrary();
    await page.getByRole('combobox', { name: 'Key', exact: true }).selectOptions('A');
    await button('Print chart').click();
    const dialog = page.getByRole('dialog');

    await expect.element(dialog.getByText('G shapes · Capo 2 · Sounds in A')).toBeVisible();

    const paper = dialog.getByRole('combobox', { name: 'Paper size' });

    await expect.element(paper).toHaveValue('A4');

    const warning = dialog.getByText(messages.Songs.print_overflow);

    await expect.element(warning).not.toBeInTheDocument();

    await paper.selectOptions('letter');

    await expect.element(warning).toBeVisible();
    expect(print).not.toHaveBeenCalled();

    await button('Open print preview').click();

    await expect.poll(() => print.mock.calls.length).toBe(1);
    expect(actions.verifyChart).toHaveBeenCalledWith({
      revisionId: song.revisionId,
    });
    expect(actions.change).not.toHaveBeenCalled();
  });

  it('keeps the original source for export after previewing a different key and capo', async () => {
    const { actions } = await openLibrary();
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const urls = vi.spyOn(URL, 'createObjectURL');
    await page.getByRole('combobox', { name: 'Key', exact: true }).selectOptions('B');
    const exportChart = page.getByRole('button', { name: /Export ChordPro/u });
    actions.verifyChart.mockRejectedValueOnce(new Error('Offline'));
    await exportChart.click();

    await expect.element(page.getByText(messages.Songs.failed)).toBeVisible();
    expect(urls).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();

    await exportChart.click();

    await expect.poll(() => download.mock.calls.length).toBe(1);
    expect(actions.verifyChart).toHaveBeenCalledTimes(2);

    const file = urls.mock.calls[0]?.[0];
    if (!(file instanceof Blob)) {
      throw new TypeError('Missing chart file');
    }
    const source = await file.text();

    expect(source).toContain('{key: G}');
    expect(source.endsWith(song.chart)).toBeTruthy();
  });

  it('stages and verifies the selected historical revision while keeping editing disabled', async () => {
    const { actions } = await openLibrary();
    const previous = {
      ...song,
      revision: 1,
      revisionId: crypto.randomUUID(),
      title: 'First light',
      chart: '[G]Earlier lyrics',
    };
    actions.lookup
      .mockResolvedValueOnce({ type: 'versions', versions: [song, previous] })
      .mockResolvedValueOnce({ type: 'revision', song: previous });
    await page.getByText('Version history').click();
    const versions = page.getByRole('combobox', { name: 'Published version' });
    await versions.selectOptions(previous.revisionId);

    await expect.element(page.getByRole('heading', { name: previous.title })).toBeVisible();
    await expect.element(button('Edit song')).not.toBeInTheDocument();
    await expect.element(button('Share link')).not.toBeInTheDocument();

    await button('Stage mode').click();
    const stage = page.getByRole('dialog');

    await expect.element(stage.getByRole('heading', { name: previous.title })).toBeVisible();
    await expect.element(stage.getByText('Acoustic · v1')).toBeVisible();

    await stage.getByRole('button', { name: 'Close' }).click();

    actions.verifyChart.mockRejectedValueOnce(new Error('Offline'));
    await page.getByRole('button', { name: /Export ChordPro/u }).click();

    await expect.element(page.getByText(messages.Songs.failed)).toBeVisible();
    expect(actions.verifyChart).toHaveBeenCalledWith({ revisionId: previous.revisionId });

    await versions.selectOptions(song.revisionId);

    await expect.element(button('Edit song')).toBeVisible();
  });

  it('withholds the share link when the displayed chart loses access', async () => {
    const { actions, getLink } = await openLibrary();
    actions.verifyChart.mockResolvedValue('unavailable');
    await button('Share link').click();
    await button('Copy link').click();

    await expect.element(page.getByText(messages.Songs.unavailable)).toBeVisible();
    await expect.element(page.getByRole('heading', { name: song.title })).not.toBeInTheDocument();
    expect(actions.verifyChart).toHaveBeenCalledWith({
      revisionId: song.revisionId,
    });
    expect(getLink).not.toHaveBeenCalled();
  });

  it('keeps the selected arrangement when archiving conflicts with a newer song version', async () => {
    const { actions, onNavigate } = await openLibrary();
    actions.change.mockResolvedValue({ status: 'conflict' });
    await button('Options for Dawn').click();
    await button('Archive song').click();
    const dialog = page.getByRole('dialog', { name: 'Archive song' });
    await dialog.getByRole('button', { name: 'Archive song' }).click();

    await expect.element(dialog.getByText(messages.Songs.conflict)).toBeVisible();
    expect(actions.change).toHaveBeenCalledWith(
      {
        type: 'archive',
        songId: song.songId,
        archived: true,
        version: song.version,
      },
      { section: 'library', filters: initialFilters, song: undefined },
    );
    expect(onNavigate).not.toHaveBeenCalled();

    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(page.getByRole('heading', { name: song.title })).toBeVisible();
  });
});
