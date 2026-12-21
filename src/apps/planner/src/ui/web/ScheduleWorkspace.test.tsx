import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { PlannerView, ScheduleAction } from '../../contracts';
import messages from '../../locales/en.json';
import { ScheduleWorkspace } from './ScheduleWorkspace';

function schedule(onVerifyEmail?: () => Promise<boolean>) {
  return (
    <IntlProvider locale="en" messages={messages} timeZone="UTC">
      <ScheduleWorkspace
        churchName="North"
        personal={{ calendar: false, dates: [], duties: [] }}
        onChange={vi.fn<ScheduleAction>()}
        onRefresh={vi.fn<() => void>()}
        onPlan={vi.fn<(view: PlannerView) => void>()}
        onVerifyEmail={onVerifyEmail}
      />
    </IntlProvider>
  );
}

describe(ScheduleWorkspace, () => {
  it('offers verification only when available and reports the result after a click', async () => {
    const verify = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    const screen = await render(schedule());
    const button = page.getByRole('button', { name: 'Send verification email' });
    await expect.element(button).not.toBeInTheDocument();
    await screen.rerender(schedule(verify));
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
});
