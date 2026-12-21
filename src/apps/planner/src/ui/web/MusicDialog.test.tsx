import type { Song } from '@sundae/app-songs/contracts';
import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { SongDestination, SongPlanActions } from '../../contracts';
import messages from '../../locales/en.json';
import { AddToPlan } from './MusicDialog';

const song: Song = {
  id: 'acoustic',
  songId: 'dawn',
  title: 'Dawn',
  arrangement: 'Acoustic',
  revisionId: 'first',
  revision: 1,
  version: 1,
  key: 'G',
  tempo: 90,
  meter: '4/4',
  chart: '',
  artist: '',
  writer: '',
  language: '',
  credits: '',
  source: '',
  publishedAt: '2026-01-01T12:00:00Z',
  publishedBy: 'Sam',
  archived: false,
};
const plan: SongDestination = {
  id: 'morning',
  title: 'Private draft',
  service: 'Sunday',
  date: '2026-03-01',
  time: '10:00',
  version: 1,
};

async function openDialog() {
  const plans = vi.fn<SongPlanActions['plans']>().mockResolvedValue([plan]);
  const append = vi.fn<SongPlanActions['append']>().mockResolvedValue('ok');
  const actions = { plans, append, history: vi.fn<SongPlanActions['history']>() };
  await render(
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <AddToPlan song={song} performanceKey="D" actions={actions} />
    </IntlProvider>,
  );
  await page.getByRole('button', { name: 'Add to plan' }).click();
  const dialog = page.getByRole('dialog');
  const choices = dialog.getByRole('combobox', { name: 'Upcoming' });
  const save = dialog.getByRole('button', { name: 'Add to plan' });
  await expect.element(choices).toHaveTextContent(plan.title);
  return { plans, append, dialog, choices, save };
}

describe(AddToPlan, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('removes plans on focus after access is revoked and stops refreshing on close', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { plans, dialog, choices, save } = await openDialog();
    const delayed = Promise.withResolvers<SongDestination[]>();
    plans.mockReturnValueOnce(delayed.promise).mockResolvedValue(null);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(plans).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event('focus'));
    await expect.element(dialog.getByText(messages.Planner.unavailable)).toBeVisible();
    await act(async () => {
      delayed.resolve([plan]);
      await delayed.promise;
    });
    await expect.element(choices).not.toBeInTheDocument();
    await expect.element(save).toBeDisabled();

    await dialog.getByRole('button', { name: 'Close' }).click();
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(plans).toHaveBeenCalledTimes(3);
  });

  it('discards an outstanding refresh when the append is denied', async () => {
    const { plans, append, dialog, choices, save } = await openDialog();
    const delayed = Promise.withResolvers<SongDestination[]>();
    plans.mockReturnValueOnce(delayed.promise);
    window.dispatchEvent(new Event('focus'));
    append.mockResolvedValue('unavailable');
    await save.click();
    await expect.element(dialog.getByText(messages.Planner.unavailable)).toBeVisible();
    await act(async () => {
      delayed.resolve([plan]);
      await delayed.promise;
    });
    await expect.element(choices).not.toBeInTheDocument();
    await expect.element(save).toBeDisabled();
  });

  it('requires a new selection when the chosen plan leaves the list', async () => {
    const { plans, append, choices, save } = await openDialog();
    const evening = { ...plan, id: 'evening', title: 'Evening worship', time: '18:00' };
    plans.mockResolvedValueOnce([evening, plan]).mockResolvedValue([{ ...evening, version: 2 }]);
    window.dispatchEvent(new Event('focus'));
    await expect.element(choices).toHaveTextContent(evening.title);
    await expect.element(choices).toHaveValue(plan.id);

    window.dispatchEvent(new Event('focus'));
    await expect.element(choices).not.toHaveTextContent(plan.title);
    await expect.element(save).toBeDisabled();
    await choices.selectOptions(evening.id);
    await save.click();
    expect(append).toHaveBeenCalledExactlyOnceWith({
      type: 'appendSong',
      id: evening.id,
      version: 2,
      revisionId: song.revisionId,
      key: 'D',
    });
  });

  it('hides the destinations when the append request rejects', async () => {
    const { append, dialog, choices, save } = await openDialog();
    append.mockRejectedValue(new Error('Offline'));
    await save.click();
    await expect.element(dialog.getByText(messages.Planner.failed)).toBeVisible();
    await expect.element(choices).not.toBeInTheDocument();
    await expect.element(save).toBeDisabled();
  });
});
