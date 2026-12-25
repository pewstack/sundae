import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { MailingActions } from '../../contracts';
import messages from '../../locales/en.json';
import { MailingDialog } from './MailingDialog';

describe(MailingDialog, () => {
  it('reviews dates and requires conflict acknowledgement before sending on a phone', async () => {
    await page.viewport(320, 680);
    const plans = ['2099-03-01', '2099-03-08'].map((date) => ({
      id: date,
      date,
      version: 2,
      title: 'Sunday',
    }));
    const actions = {
      preview: vi.fn<MailingActions['preview']>().mockResolvedValue({
        fingerprint: 'reviewed',
        template: 'Welcome',
        recipients: [
          { name: 'Sam', dates: plans.map((row) => row.date), unavailable: true, overlap: false },
        ],
      }),
      send: vi.fn<MailingActions['send']>().mockResolvedValue('ok'),
    };
    await render(
      <IntlProvider messages={messages} locale="en" timeZone="UTC">
        <MailingDialog actions={actions} plans={plans} custom />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Requests and messages' }).click();
    await page.getByRole('button', { name: 'Review recipients' }).click();
    await expect.element(page.getByText('2099-03-01 · 2099-03-08')).toBeVisible();
    const send = page.getByRole('button', { name: 'Send message' });
    await expect.element(send).toBeDisabled();
    await page.getByRole('checkbox', { name: 'I’ve reviewed these conflicts' }).click();
    await send.click();
    expect(actions.send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        fingerprint: 'reviewed',
        audience: 'request',
        body: 'Welcome',
        plans: plans.map(({ id, version }) => ({ id, version })),
      }),
    );
    await expect
      .element(page.getByText('Saved in My schedule. Notifications queued.'))
      .toBeVisible();
  });
});
