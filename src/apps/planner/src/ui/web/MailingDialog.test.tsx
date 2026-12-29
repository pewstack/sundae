import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { MailingActions } from '../../contracts';
import messages from '../../locales/en.json';
import { MailingDialog } from './MailingDialog';

describe(MailingDialog, () => {
  it('reviews the sole remaining plan even if its date was unchecked', async () => {
    const plan = { id: 'sun', date: '2099-03-01', version: 3, title: 'Sunday' };
    const actions = {
      scheduler: false,
      preview: vi.fn<MailingActions['preview']>().mockResolvedValue({
        fingerprint: 'reviewed',
        template: '',
        recipients: [],
      }),
      send: vi.fn<MailingActions['send']>(),
    };
    const dialogFor = (plans: (typeof plan)[]) => (
      <IntlProvider messages={messages} locale="en" timeZone="UTC">
        <MailingDialog actions={actions} plans={plans} custom />
      </IntlProvider>
    );
    const screen = await render(dialogFor([plan, { ...plan, id: 'later', date: '2099-03-08' }]));
    await page.getByRole('button', { name: 'Requests and messages' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: '2099-03-01 · Sunday' }).click();
    await screen.rerender(dialogFor([plan]));

    await expect.element(dialog.getByText('2099-03-01 · Sunday')).toBeVisible();
    await expect.element(dialog.getByRole('checkbox')).not.toBeInTheDocument();
    await expect.element(dialog).not.toHaveTextContent('24 plans');
    await expect.element(dialog.getByText(messages.Planner.scheduler_off)).toBeVisible();

    await dialog.getByRole('button', { name: 'Review recipients' }).click();

    expect(actions.preview).toHaveBeenCalledExactlyOnceWith({
      audience: 'request',
      plans: [{ id: plan.id, version: plan.version }],
    });
  });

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
        <MailingDialog
          actions={actions}
          plans={[...plans, { id: 'extra', date: '2099-03-15', version: 1, title: 'Sunday' }]}
          custom
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Requests and messages' }).click();
    await page.getByRole('checkbox', { name: '2099-03-15 · Sunday' }).click();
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
