import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { LiveActions, LiveBoard } from '../../contracts';
import messages from '../../locales/en.json';
import { LiveMonitor } from './LiveMonitor';
import { LivePanel } from './LivePanel';

const early = { serviceId: 'early', start: 1000, label: 'Early', timezone: 'UTC' };
const late = { ...early, serviceId: 'late', start: 2000, label: 'Late' };
const board: LiveBoard = {
  status: 'paused',
  current: 'Welcome',
  next: 'Reading',
  duration: 60,
  elapsed: 10_000,
  total: 10_000,
  following: 60_000,
  since: 5000,
  timezone: 'UTC',
  backstage: {
    token: 'first',
    controlling: true,
    canDirect: true,
    index: 0,
    startedAt: 1000,
    orderChanged: false,
    cues: ['Open mic'],
    nextCues: ['Spotlight'],
    activeCue: 'Stand by',
    messages: [{ author: 'Sam', at: 4000, type: 'reply', text: 'Ready', item: 0 }],
    items: ['Welcome', 'Reading'].map((title, index) => ({
      title,
      id: title,
      duration: 60,
      elapsed: 0,
      section: 'during',
      result: index ? 'pending' : 'played',
    })),
  },
};
const sample = { board, now: 5000, stamp: 'sample' };

function panel(actions: LiveActions, selected: string) {
  return (
    <IntlProvider messages={messages} locale="en" timeZone="UTC">
      <LivePanel
        actions={actions}
        times={[early, late]}
        selected={selected}
        onSelect={vi.fn<(id: string) => void>()}
      />
    </IntlProvider>
  );
}

describe(LivePanel, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the run start and the frozen order warning after a service edit', async () => {
    const startedAt = Date.parse('2026-03-08T06:59:55Z');
    const backstage = board.backstage && { ...board.backstage, startedAt, orderChanged: true };
    const load = vi.fn<LiveActions['load']>().mockResolvedValue({
      ...sample,
      board: { ...board, backstage },
    });
    await render(panel({ load }, early.serviceId));
    const date = new Intl.DateTimeFormat('en', {
      timeZone: board.timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(startedAt);
    const started = messages.Planner.live_started_at.replace('{date}', date);

    await expect.element(page.getByText(started)).toHaveTextContent(messages.Planner.live_frozen);
  });

  it('explains when Live has no active service', async () => {
    await render(
      <IntlProvider messages={messages} locale="en" timeZone="UTC">
        <LivePanel onSelect={vi.fn<(id: string) => void>()} />
      </IntlProvider>,
    );

    await expect.element(page.getByText(messages.Planner.live_inactive)).toBeVisible();
  });

  it('ignores a delayed response for another service and refuses to substitute a removed time', async () => {
    const pending = Promise.withResolvers<typeof sample>();
    const load = vi
      .fn<LiveActions['load']>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue({
        ...sample,
        board: { ...board, current: 'Later service', backstage: undefined },
      });
    const view = await render(panel({ load }, early.serviceId));
    await view.rerender(panel({ load }, late.serviceId));

    expect(load.mock.calls[0]?.[1].aborted).toBeTruthy();

    await act(async () => {
      pending.resolve(sample);
      await pending.promise;
    });

    await expect.element(page.getByRole('heading', { name: 'Later service' })).toBeVisible();
    await expect.element(page.getByText('Open mic')).not.toBeInTheDocument();

    await view.rerender(panel({ load }, 'removed'));

    await expect.element(page.getByText(messages.Planner.live_unavailable)).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Start service' }))
      .not.toBeInTheDocument();
  });

  it('recovers from a stalled read after a command and ignores its late response', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stalled = Promise.withResolvers<typeof sample>();
    const load = vi
      .fn<LiveActions['load']>()
      .mockResolvedValueOnce(sample)
      .mockReturnValueOnce(stalled.promise)
      .mockResolvedValue({
        ...sample,
        stamp: 'resumed',
        board: { ...board, status: 'running' },
      });
    const change = vi.fn<NonNullable<LiveActions['change']>>().mockResolvedValue('ok');
    await render(panel({ load, change }, early.serviceId));
    await page.getByRole('button', { name: 'Resume' }).click();

    await vi.advanceTimersByTimeAsync(6000);

    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[1]?.[1].aborted).toBeTruthy();
    await expect.element(page.getByRole('status')).toHaveTextContent(messages.Planner.disconnected);

    await vi.advanceTimersByTimeAsync(2000);

    expect(load).toHaveBeenCalledTimes(3);

    const pause = page.getByRole('button', { name: 'Pause' });

    await expect.element(pause).toBeEnabled();

    await act(async () => {
      stalled.resolve(sample);
      await stalled.promise;
    });

    await expect.element(pause).toBeEnabled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(load.mock.calls.map(([poll]) => poll.known)).toStrictEqual([
      undefined,
      sample.stamp,
      undefined,
      'resumed',
    ]);
    expect(change).toHaveBeenCalledOnce();
  });

  it('cancels a stalled poll when a director command requests the updated board', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stalled = Promise.withResolvers<typeof sample>();
    const load = vi
      .fn<LiveActions['load']>()
      .mockResolvedValueOnce(sample)
      .mockReturnValueOnce(stalled.promise)
      .mockResolvedValue({ ...sample, board: { ...board, status: 'running' } });
    const change = vi.fn<NonNullable<LiveActions['change']>>().mockResolvedValue('ok');
    await render(panel({ load, change }, early.serviceId));
    await vi.advanceTimersByTimeAsync(2000);
    const signal = load.mock.calls[1]?.[1];

    expect(signal?.aborted).toBeFalsy();

    await page.getByRole('button', { name: 'Resume' }).click();

    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(signal?.aborted).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(3);
    expect(change).toHaveBeenCalledOnce();
  });

  it('aborts a stalled write and reads the full board without replaying the command', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stalled = Promise.withResolvers<'ok'>();
    const change = vi.fn<NonNullable<LiveActions['change']>>().mockReturnValue(stalled.promise);
    const load = vi
      .fn<LiveActions['load']>()
      .mockResolvedValueOnce(sample)
      .mockImplementation(
        async ({ known }) =>
          await Promise.resolve(
            known
              ? { stamp: known, now: sample.now }
              : { ...sample, stamp: 'resumed', board: { ...board, status: 'running' } },
          ),
      );
    await render(panel({ load, change }, early.serviceId));
    const resume = page.getByRole('button', { name: 'Resume' });
    await resume.click();

    await expect.element(resume).toBeDisabled();

    await vi.advanceTimersByTimeAsync(6000);

    expect(change.mock.calls[0]?.[1].aborted).toBeTruthy();
    expect(load.mock.calls.at(-1)?.[0].known).toBeUndefined();

    const pause = page.getByRole('button', { name: 'Pause' });

    await expect.element(pause).toBeEnabled();

    await act(async () => {
      stalled.resolve('ok');
      await stalled.promise;
    });
    await vi.advanceTimersByTimeAsync(2000);

    await expect.element(pause).toBeEnabled();
    expect(load.mock.calls.at(-1)?.[0].known).toBe('resumed');
    expect(change).toHaveBeenCalledOnce();
  });

  it('cancels pending commands and polls when leaving the service', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const change = vi
      .fn<NonNullable<LiveActions['change']>>()
      .mockReturnValue(Promise.withResolvers<'ok'>().promise);
    const load = vi
      .fn<LiveActions['load']>()
      .mockResolvedValueOnce(sample)
      .mockReturnValue(Promise.withResolvers<typeof sample>().promise);
    const view = await render(panel({ load, change }, early.serviceId));
    await page.getByRole('button', { name: 'Resume' }).click();
    await vi.advanceTimersByTimeAsync(2000);
    await view.rerender(panel({ load, change }, 'removed'));

    expect(change.mock.calls[0]?.[1].aborted).toBeTruthy();
    expect(load.mock.calls[1]?.[1].aborted).toBeTruthy();

    await vi.advanceTimersByTimeAsync(8000);

    expect(load).toHaveBeenCalledTimes(2);
    expect(change).toHaveBeenCalledOnce();
  });

  it('reloads a stale command without repeating it on the new item', async () => {
    const load = vi
      .fn<LiveActions['load']>()
      .mockResolvedValueOnce(sample)
      .mockResolvedValue({
        ...sample,
        board: { ...board, current: 'Prayers', backstage: undefined },
      });
    const change = vi.fn<NonNullable<LiveActions['change']>>().mockResolvedValue('conflict');
    await render(panel({ load, change }, early.serviceId));
    await page.getByRole('button', { name: 'Next item', exact: true }).click();

    await expect.element(page.getByText(messages.Planner.live_conflict)).toBeVisible();
    await expect.element(page.getByRole('heading', { name: 'Prayers' })).toBeVisible();
    expect(change).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        serviceId: early.serviceId,
        start: early.start,
        token: 'first',
        command: { type: 'go', itemId: 'Reading' },
      }),
      expect.any(AbortSignal),
    );
  });
});

async function displayScreen(display: 'backstage' | 'confidence') {
  await render(
    <IntlProvider messages={messages} locale="en" timeZone="UTC">
      <LiveMonitor
        time={early}
        actions={{ load: vi.fn<LiveActions['load']>().mockResolvedValue(sample) }}
        display={display}
      />
    </IntlProvider>,
  );

  await expect.element(page.getByRole('heading', { name: 'Welcome' })).toBeVisible();
  await expect.element(page.getByText('0:50')).toBeVisible();
  await expect.element(page.getByRole('button', { name: 'Resume' })).not.toBeInTheDocument();

  return page.getByRole('main');
}

describe(LiveMonitor, () => {
  it('places the director cue ahead of the next item and scrollable backstage notes', async () => {
    const screen = await displayScreen('backstage');

    await expect.element(screen).toHaveTextContent(/Welcome.*0:50.*Stand by.*Reading.*Ready/u);

    const notes = screen.getByRole('region', { name: 'Notes' });

    await expect.element(notes).toHaveTextContent(/Sam · Ready.*Open mic.*Spotlight/u);
    await expect.element(notes.getByRole('status')).not.toBeInTheDocument();
  });

  it('omits cues and responses on the confidence monitor', async () => {
    const screen = await displayScreen('confidence');

    await expect.element(screen).not.toHaveTextContent(/Open mic|Spotlight|Stand by|Ready/u);
  });
});
