import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Appearance, HistoryAction, MusicHistory, SongHistory } from '../../contracts';
import { initialHistory } from '../../History';
import messages from '../../locales/en.json';
import { HistoryWorkspace, SongHistoryPanel } from './HistoryWorkspace';

const song: SongHistory = {
  songId: 'dawn',
  title: 'Daybreak',
  scheduled: 2,
  performed: 1,
  upcoming: 1,
  lastScheduled: '2026-03-29',
  lastPerformed: '2026-03-29',
  arrangements: [
    { id: 'original', name: 'Original' },
    { id: 'piano', name: 'Piano' },
  ],
  moreArrangements: false,
};
const history: MusicHistory = {
  from: '2025-12-30',
  through: '2026-03-29',
  hasNext: false,
  songs: [song],
};
const appearance: Appearance = {
  planId: 'sunday',
  serviceId: 'early',
  date: '2026-03-29',
  time: '09:00',
  service: 'Morning',
  leader: 'Jo',
  key: 'G',
  arrangementId: 'original',
  arrangement: 'Original',
  revision: 1,
  evidence: 'performed',
  archived: false,
  added: false,
};

async function workspace(load: HistoryAction) {
  await render(
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <HistoryWorkspace
        load={load}
        churchName="North"
        planLink={(view) =>
          ['/plans', view.plan, view.serviceId, view.itemId].filter(Boolean).join('/')
        }
      />
    </IntlProvider>,
  );
}

describe(HistoryWorkspace, () => {
  it('opens a song’s history from the summary table by keyboard', async () => {
    const load = vi.fn<HistoryAction>().mockResolvedValue({
      ...history,
      songs: [
        { ...song, lastPerformed: '2026-03-22', past: { rows: [appearance], hasNext: false } },
      ],
    });
    await workspace(load);
    const table = page.getByRole('table', { name: 'Music history' });
    const toggle = table.getByRole('button', { name: song.title });

    await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((cell) => cell.textContent),
    ).toStrictEqual(['Song', 'Last performed', 'Last scheduled', 'Last 90 days', 'Upcoming']);

    const row = table.getByRole('row').filter({ has: page.getByRole('rowheader') });

    expect(
      row
        .getByRole('cell')
        .elements()
        .map((cell) => cell.textContent),
    ).toStrictEqual(['Mar 22, 2026', 'Mar 29, 2026', 'Scheduled 2 · Performed 1', '1']);
    expect(load).toHaveBeenCalledExactlyOnceWith(initialHistory);

    toggle.element().focus();
    await userEvent.keyboard('{Enter}');

    await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');

    const event = table.getByRole('link', { name: /Morning/u });

    await expect.element(event).toBeVisible();

    await userEvent.keyboard('{Enter}');

    await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.element(toggle).toHaveFocus();
    await expect.element(event).not.toBeInTheDocument();
  });

  it('opens upcoming appearances for a song with no past records', async () => {
    const load = vi.fn<HistoryAction>().mockResolvedValue({
      ...history,
      songs: [{ ...song, lastPerformed: undefined, lastScheduled: undefined }],
    });
    await workspace(load);
    await page.getByRole('button', { name: song.title }).click();

    await expect
      .poll(() => load.mock.lastCall?.[0])
      .toEqual({ songId: song.songId, upcomingPage: 0 });
  });

  it.each(['workspace', 'song'])(
    'reveals counting help by keyboard in the %s report',
    async (view) => {
      const load = vi.fn<HistoryAction>().mockResolvedValue(history);
      if (view === 'workspace') {
        await workspace(load);
      } else {
        await render(
          <IntlProvider locale="en" messages={messages} timeZone="UTC">
            <SongHistoryPanel songId={song.songId} load={load} />
          </IntlProvider>,
        );
        await page.getByRole('button', { name: 'Music history' }).click();
      }
      const help = page.getByText(messages.Planner.history_help);
      const hint = page.getByText(messages.Planner.history_hint);

      await expect.element(help).toBeVisible();
      await expect.element(hint).not.toBeVisible();

      help.element().focus();
      await userEvent.keyboard('{Enter}');

      await expect.element(hint).toBeVisible();

      await userEvent.keyboard('{Enter}');

      await expect.element(hint).not.toBeVisible();
    },
  );

  it('links reordered performances and scheduled repeats to the same occurrence', async () => {
    const first = { itemId: 'first', current: 1, total: 2 };
    const second = { itemId: 'second', current: 2, total: 2 };
    const rows: Appearance[] = [
      { ...appearance, occurrence: second },
      { ...appearance, occurrence: first, evidence: 'scheduled' },
      { ...appearance, occurrence: first },
      { ...appearance, occurrence: second, evidence: 'scheduled' },
    ];
    await workspace(
      vi.fn<HistoryAction>().mockResolvedValue({
        ...history,
        songs: [{ ...song, past: { rows, hasNext: false } }],
      }),
    );
    await page.getByText('Past appearances, keys and leaders').click();
    const openings = page.getByRole('link', { name: 'Occurrence 1 of 2' });
    const repeats = page.getByRole('link', { name: 'Occurrence 2 of 2' });

    await expect.element(openings.first()).toHaveAttribute('href', '/plans/sunday/early/first');
    await expect.element(openings.nth(1)).toHaveAttribute('href', '/plans/sunday/early/first');
    await expect.element(repeats.first()).toHaveAttribute('href', '/plans/sunday/early/second');
    await expect.element(repeats.nth(1)).toHaveAttribute('href', '/plans/sunday/early/second');
  });

  it('resets the server page for a new search or rotation filter', async () => {
    const load = vi
      .fn<HistoryAction>()
      .mockImplementation(
        async (query) =>
          await Promise.resolve(
            'page' in query && query.page === 1
              ? { ...history, songs: [{ ...song, title: 'Evening' }] }
              : { ...history, hasNext: true },
          ),
      );
    await workspace(load);
    const next = page.getByRole('button', { name: 'Next page' });

    await expect.element(next).toBeVisible();

    next.element().focus();
    await userEvent.keyboard('{Enter}');

    await expect.element(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
    await expect
      .element(page.getByRole('region', { name: messages.Planner.music_history }))
      .toHaveFocus();
    expect(load).toHaveBeenLastCalledWith({ ...initialHistory, page: 1 });

    await page.getByRole('searchbox').fill('dawn');

    await expect.element(page.getByRole('heading', { name: song.title })).toBeVisible();
    expect(load).toHaveBeenLastCalledWith({ ...initialHistory, search: 'dawn' });

    await page.getByLabelText('Repertoire').selectOptions('introduced');

    await expect
      .poll(() => load.mock.lastCall?.[0])
      .toEqual({ page: 0, search: 'dawn', filter: 'introduced' });
  });

  it('returns focus to the arrangement selector on the last page', async () => {
    await workspace(
      async (query) =>
        await Promise.resolve({
          ...history,
          songs: [
            'page' in query
              ? { ...song, moreArrangements: true }
              : { ...song, arrangements: [{ id: 'organ', name: 'Organ' }] },
          ],
        }),
    );
    const next = page.getByRole('button', { name: 'Next page' });

    await expect.element(next).toBeVisible();

    next.element().focus();
    await userEvent.keyboard('{Enter}');

    await expect.element(page.getByRole('option', { name: 'Organ' })).toBeInTheDocument();
    await expect.element(page.getByLabelText('Arrangement')).toHaveFocus();
  });

  it('refreshes expanded songs together and coalesces overlapping events', async () => {
    const songs = [song, { ...song, title: 'Evening', songId: 'evening' }];
    const load = vi.fn<HistoryAction>().mockImplementation(async (query) => {
      if ('page' in query) {
        return await Promise.resolve({ ...history, songs: songs.map((entry) => ({ ...entry })) });
      }
      const details = 'details' in query ? query.details : [query];
      return await Promise.resolve({
        ...history,
        songs: details.map(({ songId }) => ({
          ...song,
          songId,
          scheduled: 3,
          performed: 2,
          past: { rows: [appearance], hasNext: false },
        })),
      });
    });
    await workspace(load);
    const toggles = page.getByText('Past appearances, keys and leaders');
    await toggles.first().click();
    await toggles.last().click();

    await expect.element(page.getByText('Scheduled 3 · Performed 2').last()).toBeVisible();

    load.mockClear();
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('online'));

    await expect.poll(() => load.mock.calls.length).toBe(2);
    expect(load).toHaveBeenLastCalledWith({
      details: songs.map(({ songId }) => ({ songId, pastPage: 0 })),
    });

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      window.dispatchEvent(new Event('focus'));

      expect(load).toHaveBeenCalledTimes(2);

      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));

      await expect.poll(() => load.mock.calls.length).toBe(4);
    } finally {
      visibility.mockRestore();
    }
  });

  it('loads details on expansion, pages past events and resets both lists for an arrangement', async () => {
    const load = vi.fn<HistoryAction>().mockImplementation(async (query) => {
      if (!('songId' in query)) {
        return await Promise.resolve(history);
      }
      const selected = query.arrangementId === 'piano';
      const previous = query.pastPage === 1;
      const event = previous ? { ...appearance, service: 'Evening', archived: true } : appearance;
      return await Promise.resolve<MusicHistory>({
        ...history,
        songs: [
          {
            ...song,
            rotation: selected ? 'introduced' : undefined,
            scheduled: selected ? 1 : 2,
            past: { rows: [event], hasNext: !previous },
            coming: {
              rows: [{ ...appearance, service: 'Next Sunday', evidence: 'upcoming' }],
              hasNext: false,
            },
          },
        ],
      });
    });
    await workspace(load);

    await expect.element(page.getByText('Past appearances, keys and leaders')).toBeVisible();
    expect(load).toHaveBeenCalledExactlyOnceWith(initialHistory);

    await page.getByText('Past appearances, keys and leaders').click();

    await expect
      .element(page.getByRole('link', { name: /Morning/u }))
      .toHaveAttribute('href', '/plans/sunday/early');
    expect(load).toHaveBeenLastCalledWith({ songId: song.songId, pastPage: 0 });

    const next = page.getByRole('button', { name: 'Next page' });

    await expect.element(next).toBeVisible();

    next.element().focus();
    await userEvent.keyboard('{Enter}');

    await expect.element(page.getByText(/Evening/u)).toBeVisible();
    await expect.element(page.getByText('Past appearances, keys and leaders')).toHaveFocus();
    await expect.element(page.getByRole('link', { name: /Evening/u })).not.toBeInTheDocument();

    await page.getByText('Upcoming · 1').click();

    await expect.element(page.getByText(/Next Sunday/u)).toBeVisible();
    expect(load).toHaveBeenLastCalledWith({ songId: song.songId, pastPage: 1, upcomingPage: 0 });

    await page.getByLabelText('Arrangement').selectOptions('piano');

    await expect.element(page.getByText('Newly introduced').last()).toBeVisible();
    await expect
      .element(page.getByRole('cell', { name: 'Scheduled 1 · Performed 1', exact: true }))
      .toBeVisible();
    expect(load.mock.lastCall?.[0]).toMatchObject({
      songId: song.songId,
      arrangementId: 'piano',
      pastPage: 0,
      upcomingPage: 0,
    });
  });
});

describe(SongHistoryPanel, () => {
  it('drops an outstanding detail page when refreshed access is denied', async () => {
    const delayed = Promise.withResolvers<MusicHistory>();
    const load = vi
      .fn<HistoryAction>()
      .mockResolvedValueOnce(history)
      .mockReturnValueOnce(delayed.promise)
      .mockResolvedValue(null);
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <SongHistoryPanel songId={song.songId} load={load} />
      </IntlProvider>,
    );

    expect(load).not.toHaveBeenCalled();

    await page.getByRole('button', { name: 'Music history' }).click();
    await page.getByText('Past appearances, keys and leaders').click();

    await expect.poll(() => load.mock.lastCall?.[0]).toEqual({ songId: song.songId, pastPage: 0 });

    window.dispatchEvent(new Event('focus'));

    await expect.element(page.getByText(messages.Planner.unavailable)).toBeVisible();

    await act(async () => {
      delayed.resolve({
        ...history,
        songs: [{ ...song, past: { rows: [appearance], hasNext: false } }],
      });
      await delayed.promise;
    });

    await expect.element(page.getByText(/Morning/u)).not.toBeInTheDocument();
    await expect.element(page.getByText(song.title)).not.toBeInTheDocument();
  });
});
