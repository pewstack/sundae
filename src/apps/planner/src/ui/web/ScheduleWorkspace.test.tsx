import { act } from 'react';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { CalendarAction, CalendarLink, PlannerView, ScheduleAction } from '../../contracts';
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
        personal={{ calendarGeneration: options.generation ?? null, dates: [], duties: [] }}
        onChange={vi.fn<ScheduleAction>()}
        onRefresh={vi.fn<() => void>()}
        onPlan={vi.fn<(view: PlannerView) => void>()}
        onVerifyEmail={options.handleVerifyEmail}
        onCalendar={options.handleCalendar}
      />
    </IntlProvider>
  );
}

describe(ScheduleWorkspace, () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
