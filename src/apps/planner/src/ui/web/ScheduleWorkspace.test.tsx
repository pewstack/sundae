import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type {
  CalendarAction,
  CalendarLink,
  Duty,
  OpeningPage,
  OpeningsView,
  PlannerView,
  ScheduleAction,
} from '../../contracts';
import messages from '../../locales/en.json';
import { ScheduleWorkspace } from './ScheduleWorkspace';

function schedule(
  options: {
    handleVerifyEmail?: () => Promise<boolean>;
    handleCalendar?: CalendarAction;
    generation?: string;
  } = {},
) {
  return (
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <ScheduleWorkspace
        churchName="North"
        personal={{
          page: 0,
          hasNext: false,
          calendarGeneration: options.generation ?? null,
          dates: [],
          duties: [],
        }}
        onChange={vi.fn<ScheduleAction>()}
        onRefresh={vi.fn<() => void>()}
        onPlan={vi.fn<(view: PlannerView) => void>()}
        onVerifyEmail={options.handleVerifyEmail}
        onCalendar={options.handleCalendar}
      />
    </IntlProvider>
  );
}

async function expectContext(action: string) {
  const controls = page.getByRole('button', { name: action, exact: true });
  await expect
    .element(controls.first())
    .toHaveAccessibleDescription(/Production · Sound.*May 9, 2027/u);
  await expect
    .element(controls.last())
    .toHaveAccessibleDescription(/Production · Slides.*May 16, 2027/u);
}

describe(ScheduleWorkspace, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const duty: Duty = {
    id: 'sun',
    serviceId: 'early',
    name: 'Sound',
    group: 'Production',
    requestId: 'request',
    status: 'pending',
    date: '2027-05-09',
    timezone: 'UTC',
    venue: 'North',
    times: [],
    cancelled: false,
    published: false,
    unavailable: false,
    overlap: false,
  };

  it('allows only a decline when a pending team duty loses eligibility', async () => {
    const onChange = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          churchName="North"
          onRefresh={vi.fn<() => void>()}
          onPlan={vi.fn<(view: PlannerView) => void>()}
          personal={{
            page: 0,
            hasNext: false,
            calendarGeneration: null,
            dates: [],
            duties: [{ ...duty, seat: 2, ineligible: true }],
          }}
          onChange={onChange}
        />
      </IntlProvider>,
    );
    await expect
      .element(page.getByRole('heading', { name: 'Production · Sound · 2' }))
      .toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Accept', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      id: duty.id,
      requestId: duty.requestId,
      type: 'respond',
      response: 'declined',
    });
  });

  it('names the team on personal duties and links an opening to its position', async () => {
    const onPlan = vi.fn<(view: PlannerView) => void>();
    const props = { churchName: 'North', onRefresh: vi.fn<() => void>(), onPlan };
    const screen = await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          {...props}
          personal={{
            page: 0,
            hasNext: false,
            calendarGeneration: null,
            dates: [],
            duties: [
              duty,
              { ...duty, id: 'later', requestId: 'second', name: 'Slides', date: '2027-05-16' },
            ],
          }}
          onChange={vi.fn<ScheduleAction>()}
        />
      </IntlProvider>,
    );
    await expect.element(page.getByRole('heading', { name: 'Production · Sound' })).toBeVisible();
    await expectContext('Accept');
    await expectContext('Decline');
    await screen.rerender(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          {...props}
          onOpenings={vi.fn<(view: OpeningsView) => void>()}
          openings={{
            month: '2027-05',
            page: 0,
            hasNext: false,
            rows: [
              {
                planId: duty.id,
                date: duty.date,
                time: '09:00',
                service: 'Sunday',
                position: { ...duty, id: 'sound', status: 'open' },
              },
            ],
          }}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: /Production · Sound/u }).click();
    expect(onPlan).toHaveBeenCalledExactlyOnceWith({
      plan: 'sun',
      panel: 'teams',
      positionId: 'sound',
      serviceId: 'early',
      tab: 'upcoming',
      page: 0,
    });
  });

  it('navigates back from a personal page after its last request disappears', async () => {
    const onPersonalPage = vi.fn<(page: number) => void>();
    const workspace = (current: number, hasNext: boolean) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          churchName="North"
          personal={{ page: current, hasNext, calendarGeneration: null, dates: [], duties: [] }}
          onPersonalPage={onPersonalPage}
          onChange={vi.fn<ScheduleAction>()}
          onPlan={vi.fn<(view: PlannerView) => void>()}
          onRefresh={vi.fn<() => void>()}
        />
      </IntlProvider>
    );
    const screen = await render(workspace(0, true));
    const previous = page.getByRole('button', { name: 'Previous page' });
    const next = page.getByRole('button', { name: 'Next page' });
    await expect.element(previous).toBeDisabled();
    await next.click();
    expect(onPersonalPage).toHaveBeenLastCalledWith(1);
    await screen.rerender(workspace(1, false));
    await expect.element(page.getByText('Page 2')).toBeVisible();
    await expect.element(next).toBeDisabled();
    await previous.click();
    expect(onPersonalPage).toHaveBeenLastCalledWith(0);
  });

  it('keeps the month when paging and resets the page across the year boundary', async () => {
    const onOpenings = vi.fn<(view: OpeningsView) => void>();
    const workspace = (openings: OpeningPage) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          churchName="North"
          openings={openings}
          onOpenings={onOpenings}
          onPlan={vi.fn<(view: PlannerView) => void>()}
          onRefresh={vi.fn<() => void>()}
        />
      </IntlProvider>
    );
    const opening = {
      planId: 'sunday',
      date: '2031-12-07',
      time: '10:00',
      service: 'Sunday',
      position: {
        id: 'first',
        name: 'Piano',
        serviceId: null,
        status: 'open' as const,
        overlap: false,
        unavailable: false,
      },
    };
    const screen = await render(
      workspace({ month: '2031-12', page: 0, hasNext: true, rows: [opening] }),
    );
    const piano = page.getByRole('button', { name: /Piano/u });
    await expect.element(piano).toBeVisible();
    const previous = page.getByRole('button', { name: 'Previous page' });
    const next = page.getByRole('button', { name: 'Next page' });
    await expect.element(previous).toBeDisabled();
    await next.click();
    expect(onOpenings).toHaveBeenLastCalledWith({ month: '2031-12', page: 1 });
    await screen.rerender(workspace({ month: '2031-12', page: 1, hasNext: false, rows: [] }));
    await expect.element(piano).not.toBeInTheDocument();
    await expect.element(next).toBeDisabled();
    await expect.element(page.getByText('Page 2')).toBeVisible();
    await previous.click();
    expect(onOpenings).toHaveBeenLastCalledWith({ month: '2031-12', page: 0 });
    await page.getByRole('button', { name: 'Next month' }).click();
    expect(onOpenings).toHaveBeenLastCalledWith({ month: '2032-01', page: 0 });
    await screen.rerender(workspace({ month: '2032-01', page: 0, hasNext: false, rows: [] }));
    await expect.element(page.getByRole('heading', { name: 'January 2032' })).toBeVisible();
    await expect.element(next).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Previous month' }).click();
    expect(onOpenings).toHaveBeenLastCalledWith({ month: '2031-12', page: 0 });
  });

  it('offers verification only when available and reports the result after a click', async () => {
    const verify = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    const screen = await render(schedule());
    const button = page.getByRole('button', { name: 'Send verification email' });
    await expect.element(button).not.toBeInTheDocument();
    await screen.rerender(schedule({ handleVerifyEmail: verify }));
    await expect.element(button).toBeVisible();
    expect(verify).not.toHaveBeenCalled();
    await button.click();
    await expect.element(page.getByText('Couldn’t send the verification email.')).toBeVisible();
    await button.click();
    await expect
      .element(page.getByText('Open the link in your email to verify your address.'))
      .toBeVisible();
    expect(verify).toHaveBeenCalledTimes(2);
    await screen.rerender(schedule());
    await expect.element(page.getByText('Email notifications')).not.toBeInTheDocument();
  });

  it('clears the private link and copy confirmation when another tab replaces it', async () => {
    const url = 'https://example.com/calendar.ics?token=first';
    const handleCalendar = vi.fn<CalendarAction>().mockResolvedValue({ generation: 'first', url });
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const screen = await render(schedule({ handleCalendar }));
    await page.getByRole('button', { name: 'Create private link' }).click();
    await screen.rerender(schedule({ handleCalendar, generation: 'first' }));
    const input = page.getByRole('textbox', { name: 'Private subscription URL' });
    const copy = page.getByRole('button', { name: 'Copy link' });
    const copied = page.getByText('Copied to clipboard');
    await expect.element(input).toHaveValue(url);
    await copy.click();
    expect(write).toHaveBeenCalledWith(url);
    await expect.element(copied).toBeVisible();
    await screen.rerender(schedule({ handleCalendar, generation: 'first' }));
    await expect.element(input).toHaveValue(url);

    await screen.rerender(schedule({ handleCalendar, generation: 'other' }));
    await expect.element(input).not.toBeInTheDocument();
    await expect.element(copy).not.toBeInTheDocument();
    await expect.element(copied).not.toBeInTheDocument();
    await screen.rerender(schedule({ handleCalendar, generation: 'first' }));
    await expect.element(input).not.toBeInTheDocument();
  });

  it('keeps a replacement returned after refresh and ignores a late copy result', async () => {
    const pending = Promise.withResolvers<CalendarLink>();
    const copying = Promise.withResolvers<boolean>();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {
      await copying.promise;
    });
    const handleCalendar = vi.fn<CalendarAction>().mockReturnValue(pending.promise);
    const screen = await render(schedule({ handleCalendar, generation: 'old' }));
    await page.getByRole('button', { name: 'Replace private link' }).click();
    await screen.rerender(schedule({ handleCalendar, generation: 'new' }));
    const url = 'https://example.com/calendar.ics?token=new';
    pending.resolve({ generation: 'new', url });
    const input = page.getByRole('textbox', { name: 'Private subscription URL' });
    await expect.element(input).toHaveValue(url);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await screen.rerender(schedule({ handleCalendar }));
    await act(async () => {
      copying.resolve(true);
      await copying.promise;
    });
    await expect.element(input).not.toBeInTheDocument();
    await expect.element(page.getByText('Copied to clipboard')).not.toBeInTheDocument();
  });
});
