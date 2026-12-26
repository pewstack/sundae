import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type {
  CalendarAction,
  CalendarLink,
  Duty,
  Opportunity,
  OpeningPage,
  OpeningsView,
  PlannerView,
  ScheduleAction,
  SubstituteAction,
} from '../../contracts';
import messages from '../../locales/en.json';
import { ScheduleWorkspace } from './ScheduleWorkspace';

function schedule(
  options: {
    handleVerifyEmail?: () => Promise<boolean>;
    handleCalendar?: CalendarAction;
    generation?: string;
    duties?: Duty[];
    opportunities?: Opportunity[];
    onChange?: ScheduleAction;
    onPlan?: (view: PlannerView) => void;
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
          duties: options.duties ?? [],
          opportunities: options.opportunities,
        }}
        onChange={options.onChange ?? vi.fn<ScheduleAction>()}
        onRefresh={vi.fn<() => void>()}
        onPlan={options.onPlan ?? vi.fn<(view: PlannerView) => void>()}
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
    .toHaveAccessibleDescription(/May 9, 2027.*Sound.*Production/u);
  await expect
    .element(controls.last())
    .toHaveAccessibleDescription(/May 16, 2027.*Slides.*Production/u);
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
    unavailable: false,
    overlap: false,
  };

  const setup = {
    id: 'setup',
    kind: 'setup' as const,
    time: '10:15',
    dayOffset: 0,
    start: Date.parse('2027-05-09T10:15Z'),
    minutes: 45,
  };
  const service = {
    ...setup,
    id: 'late',
    kind: 'service' as const,
    time: '11:00',
    start: Date.parse('2027-05-09T11:00Z'),
    minutes: 60,
  };
  const rehearsal = {
    ...setup,
    id: 'practice',
    kind: 'rehearsal' as const,
    time: '18:30',
    dayOffset: -2,
    start: Date.parse('2027-05-07T18:30Z'),
  };

  it('prioritizes cover and pending replies by their next call and scopes each response', async () => {
    await page.viewport(320, 740);
    const onChange = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const pending = {
      ...duty,
      times: [setup, service],
      venue: 'Main hall',
      unavailable: true,
    };
    const accepted = {
      ...duty,
      status: 'accepted' as const,
      requestId: 'other',
      name: 'Keys',
    };
    const target = {
      id: 'cover',
      positionId: 'slides',
      version: 3,
      offerId: 'offer',
    };
    const cover = {
      ...pending,
      ...target,
      name: 'Slides',
      substitute: true,
      times: [rehearsal, service],
    };
    await render(
      schedule({
        duties: [accepted, pending],
        opportunities: [cover],
        onChange,
      }),
    );
    await expect.element(page.getByRole('heading', { name: 'Needs your reply' })).toBeVisible();
    const rows = page.getByRole('listitem').filter({ has: page.getByRole('heading') });
    await expect.element(rows.first()).toHaveTextContent(/Slides.*Rehearsal/u);
    await expect
      .element(rows.last())
      .toHaveTextContent(/Sound.*Production · Main hall.*North · UTC/u);
    await expect
      .element(rows.last())
      .toHaveTextContent(/10:15.*Setup.*11:00.*Service.*12:00.*Finish/u);
    await expect.element(page.getByText('Availability conflict')).toBeVisible();
    await rows.first().getByRole('button', { name: 'Accept', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      ...target,
      type: 'answerSubstitute',
      response: 'accepted',
    });
    await rows.first().getByRole('button', { name: 'Decline', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      ...target,
      type: 'answerSubstitute',
      response: 'declined',
    });
    await page.getByText('Add a reason to decline').click();
    await page.getByRole('textbox', { name: /Reason for declining/u }).fill('  Away  ');
    const ref = { id: duty.id, requestId: duty.requestId, type: 'respond' };
    await rows.last().getByRole('button', { name: 'Accept', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({ ...ref, response: 'accepted' });
    await rows.last().getByRole('button', { name: 'Decline', exact: true }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      ...ref,
      response: 'declined',
      reason: 'Away',
    });
  });

  it('opens only assigned published starts and restores keyboard focus on return', async () => {
    const onPlan = vi.fn<(view: PlannerView) => void>();
    const evening = {
      ...service,
      id: 'evening',
      time: '17:00',
      start: Date.parse('2027-05-09T17:00Z'),
    };
    const confirmed: Duty = {
      ...duty,
      status: 'accepted',
      serviceId: null,
      times: [rehearsal, setup, service, evening],
      publication: {
        serviceIds: ['late', 'evening'],
        changes: [
          {
            kind: 'key_changed',
            position: 2,
            title: 'Light',
            from: 'D',
            to: 'E',
          },
          { kind: 'added', title: 'Welcome', position: 1 },
        ],
      },
    };
    await render(schedule({ duties: [confirmed], onPlan }));
    const row = page.getByRole('button', {
      name: /Sound.*Rehearsal.*18:30.*Confirmed/u,
    });
    row.element().focus();
    await userEvent.keyboard('{Enter}');
    const detail = page.getByRole('article');
    await expect.element(detail.getByText('Confirmed')).toBeVisible();
    await expect.element(detail.getByText('Arrive at 10:15')).toBeVisible();
    await expect.element(detail.getByText('Friday, May 7, 2027')).toBeVisible();
    await expect.element(detail.getByText('18:00', { exact: true })).toBeVisible();
    await expect.element(detail.getByText(/Light · Key changed from D to E/u)).toBeVisible();
    await expect.element(detail.getByText(/Welcome/u)).not.toBeVisible();
    await detail.getByText('1 more change').click();
    await expect.element(detail.getByText(/Welcome/u)).toBeVisible();
    await detail.getByRole('button', { name: /Open published order · 11:00/u }).click();
    await detail.getByRole('button', { name: /Open published order · 17:00/u }).click();
    const target = {
      plan: 'sun',
      panel: 'order',
      tab: 'upcoming',
      page: 0,
      published: true,
    };
    expect(onPlan.mock.calls).toStrictEqual([
      [{ ...target, serviceId: 'late' }],
      [{ ...target, serviceId: 'evening' }],
    ]);
    await detail.getByRole('button', { name: 'My schedule' }).click();
    await expect.element(row).toHaveFocus();
  });

  it('shows the elapsed finish across a clock change without inventing a call', async () => {
    const overnight = {
      ...service,
      time: '01:30',
      start: Date.parse('2031-03-09T06:30Z'),
      minutes: 90,
    };
    const accepted: Duty = {
      ...duty,
      status: 'accepted',
      date: '2031-03-09',
      timezone: 'America/New_York',
      times: [overnight],
    };
    await render(schedule({ duties: [accepted] }));
    await page.getByRole('button', { name: /Sound.*Confirmed/u }).click();
    const detail = page.getByRole('article');
    await expect.element(detail.getByText('Finish at 04:00')).toBeVisible();
    await expect.element(detail.getByText(/Arrive at/u)).not.toBeInTheDocument();
  });

  it('shows only the remaining call when no service or arrival remains', async () => {
    const teardown = { ...service, kind: 'teardown' as const };
    await render(schedule({ duties: [{ ...duty, status: 'accepted', times: [teardown] }] }));
    await page.getByRole('button', { name: /Sound.*Confirmed/u }).click();
    const detail = page.getByRole('article');
    await expect.element(detail.getByText('12:00', { exact: true })).toBeVisible();
    await expect.element(detail.getByText(/Arrive at/u)).not.toBeInTheDocument();
    await expect
      .element(detail.getByRole('button', { name: /published/u }))
      .not.toBeInTheDocument();
  });

  it('opens the signup sheet from an empty schedule on a phone', async () => {
    await page.viewport(320, 680);
    const opening = { ...duty, positionId: 'keys', version: 6, offerId: 'open', substitute: false };
    await render(schedule({ opportunities: [opening] }));
    const empty = page.getByRole('region', { name: 'No upcoming requests' });
    const browse = empty.getByRole('button', { name: 'Browse open positions' });
    await expect.element(browse).toHaveAttribute('aria-expanded', 'false');
    await browse.click();
    await expect.element(browse).toHaveAttribute('aria-expanded', 'true');
    await expect.element(page.getByRole('button', { name: 'Sign up' })).toBeVisible();
  });

  it('signs up, requests a substitute and confirms withdrawal with a reason on a phone', async () => {
    await page.viewport(320, 680);
    const onChange = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    const onSubstitutes = vi.fn<SubstituteAction>().mockResolvedValue({
      version: 7,
      people: [{ name: 'Kim', key: 'choice' }],
    });
    const target = { id: duty.id, positionId: 'keys', version: 6, offerId: 'open' };
    const accepted = { ...duty, status: 'accepted' as const, canFindSubstitute: true };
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
            duties: [accepted],
            opportunities: [{ ...duty, ...target, name: 'Keys', substitute: false }],
          }}
          onChange={onChange}
          onSubstitutes={onSubstitutes}
        />
      </IntlProvider>,
    );
    await expect.element(page.getByRole('button', { name: 'Sign up' })).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Browse open positions' }).click();
    await page.getByRole('button', { name: 'Sign up' }).click();
    expect(onChange).toHaveBeenLastCalledWith({ type: 'signup', ...target });
    await page.getByRole('button', { name: /Sound.*Confirmed/u }).click();
    await page.getByRole('button', { name: 'Find a substitute' }).click();
    const ref = { id: duty.id, requestId: duty.requestId };
    expect(onSubstitutes).toHaveBeenCalledExactlyOnceWith(ref);
    await page.getByRole('combobox', { name: 'Suggested replacements' }).selectOptions('choice');
    await page.getByRole('button', { name: 'Request substitute' }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      ...ref,
      type: 'askSubstitute',
      version: 7,
      key: 'choice',
    });
    await page.getByRole('button', { name: 'Withdraw acceptance' }).click();
    expect(onChange).toHaveBeenCalledTimes(2);
    await page.getByRole('textbox', { name: /Reason for declining/u }).fill('  Away  ');
    await page.getByRole('button', { name: 'Confirm withdrawal' }).click();
    expect(onChange).toHaveBeenLastCalledWith({ type: 'withdraw', ...ref, reason: 'Away' });
  });

  it('saves an overnight rule and keeps the reviewed version across a background refresh', async () => {
    await page.viewport(320, 680);
    const onChange = vi.fn<ScheduleAction>().mockResolvedValue('conflict');
    const onCombined = vi.fn<(combined: boolean) => void>();
    const workspace = (version: string) => (
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          churchName="North"
          onRefresh={vi.fn<() => void>()}
          onPlan={vi.fn<(view: PlannerView) => void>()}
          personal={{
            page: 0,
            calendarGeneration: null,
            dates: [],
            duties: [],
            hasNext: false,
            availability: {
              version,
              sharing: false,
              timezone: 'America/New_York',
              blocks: [],
              teams: [],
              links: [],
              preferences: { monthly: null, times: [], limits: [], weeks: [] },
            },
          }}
          onChange={onChange}
          onCombined={onCombined}
        />
      </IntlProvider>
    );
    const screen = await render(workspace('original'));
    await page.getByRole('button', { name: 'All my churches' }).click();
    expect(onCombined).toHaveBeenCalledWith(true);
    await page.getByRole('tab', { name: 'Availability' }).click();
    await page.getByRole('button', { name: 'Add range or recurring time' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabelText('From', { exact: true }).fill('2031-02-28');
    await dialog.getByLabelText('Repeat', { exact: true }).selectOptions('weekly');
    await dialog.getByRole('checkbox', { name: 'Part of the day' }).click();
    await dialog.getByLabelText('Start time').fill('23:30');
    await dialog.getByLabelText('End time').fill('01:30');
    await screen.rerender(workspace('changed'));
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      type: 'settings',
      version: 'original',
      edit: {
        kind: 'block',
        replaceDate: undefined,
        block: {
          id: expect.any(String),
          from: '2031-02-28',
          through: null,
          repeat: 'weekly',
          timezone: 'America/New_York',
          hours: { start: '23:30', end: '01:30' },
        },
      },
    });
    await expect.element(dialog.getByText(messages.Planner.conflict)).toBeVisible();
  });

  it('submits personal limits and explicit consent from My schedule', async () => {
    const onChange = vi.fn<ScheduleAction>().mockResolvedValue('ok');
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ScheduleWorkspace
          churchName="North"
          onRefresh={vi.fn<() => void>()}
          onPlan={vi.fn<(view: PlannerView) => void>()}
          personal={{
            page: 0,
            calendarGeneration: null,
            dates: [],
            duties: [],
            hasNext: false,
            availability: {
              version: 'v1',
              sharing: false,
              timezone: 'UTC',
              blocks: [],
              teams: [{ id: 'band', name: 'Band' }],
              links: [],
              preferences: { monthly: null, times: [], limits: [], weeks: [] },
            },
          }}
          onChange={onChange}
        />
      </IntlProvider>,
    );
    await page.getByRole('tab', { name: 'Availability' }).click();
    await page.getByText('Serving preferences', { exact: true }).click();
    await page.getByLabelText('Days per month in this church').fill('2');
    await page.getByLabelText('Days per month · Band').fill('1');
    await page.getByRole('checkbox', { name: '3', exact: true }).click();
    await page.getByLabelText('Preferred service times').fill('09:30');
    await page.getByRole('button', { name: 'Add service time' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'settings',
      version: 'v1',
      edit: {
        kind: 'preferences',
        preferences: {
          monthly: 2,
          times: ['09:30'],
          weeks: [3],
          limits: [{ teamId: 'band', monthly: 1 }],
        },
      },
    });
    await page.getByText('Household', { exact: true }).click();
    await page.getByLabelText('Serving arrangement').selectOptions('separate');
    await page.getByRole('button', { name: 'Create invitation code' }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'household',
      edit: { kind: 'invite', mode: 'separate' },
    });
    await page.getByText('Cross-church availability', { exact: true }).click();
    await page.getByRole('button', { name: 'Enable conflict warnings' }).click();
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'settings',
      version: 'v1',
      edit: { kind: 'sharing', enabled: true },
    });
  });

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
    await expect.element(page.getByRole('heading', { name: 'Sound · 2' })).toBeVisible();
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
    await expect.element(page.getByRole('heading', { name: 'Sound' })).toBeVisible();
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
