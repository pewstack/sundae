import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { Overview, OverviewActions, PlannerResult } from '../../contracts';
import messages from '../../locales/en.json';
import { BatchDialog } from './BatchDialog';

const overview: Overview = {
  period: { from: '2030-03-03', to: '2030-03-31' },
  compare: false,
  types: [{ id: 'sun', version: 1, name: 'Sunday', venue: 'Hall', timezone: 'UTC', time: '10:00' }],
  plans: [],
};

function canUnload() {
  return window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}

describe(BatchDialog, () => {
  it('retains the selected team for matching roles through review and assignment', async () => {
    const role = { name: 'Sound', time: '10:00', serviceTypeId: 'sun' };
    const people = [
      { userId: 'grace', name: 'Grace', dates: [], assigned: 0, pending: 0, accepted: 0 },
    ];
    const team = {
      roles: [{ ...role, group: 'Worship' }, { ...role, group: 'Production' }, role],
      people,
    };
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({
        fingerprint: 'review',
        dates: [{ date: overview.period.from, userId: 'grace' }],
      })
      .mockResolvedValueOnce('ok');
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <BatchDialog
          mode="rotate"
          overview={{ ...overview, team }}
          onBatch={batch}
          onPeriod={vi.fn<() => void>()}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Rotate volunteers' }).click();
    const position = page.getByRole('combobox', { name: 'Position' });
    await expect.element(position).toHaveTextContent('Production · Sound · 10:00');
    await position.selectOptions('2');
    await expect.element(position).toHaveValue('2');
    await position.selectOptions('1');
    await page.getByRole('checkbox', { name: 'Grace' }).click();
    await expect.element(position).toHaveValue('1');
    expect(canUnload()).toBeFalsy();
    await page.getByRole('button', { name: 'Review dates' }).click();
    await expect
      .element(page.getByText('Production · Sound · 10:00', { exact: true }))
      .toBeVisible();
    await page.getByRole('button', { name: 'Assign volunteers' }).click();
    expect(canUnload()).toBeTruthy();
    const rotation = {
      ...overview.period,
      ...role,
      group: 'Production',
      type: 'rotate',
      every: 1,
      users: ['grace'],
    };
    expect(batch.mock.calls).toStrictEqual([
      [rotation, undefined],
      [rotation, 'review'],
    ]);
  });

  it('disables reviewed theme and scripture while creating drafts', async () => {
    const creation = Promise.withResolvers<PlannerResult>();
    const batch = vi
      .fn<OverviewActions['batch']>()
      .mockResolvedValueOnce({ fingerprint: 'review', dates: [{ date: overview.period.from }] })
      .mockReturnValueOnce(creation.promise);
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <BatchDialog
          mode="repeat"
          overview={overview}
          onBatch={batch}
          onPeriod={vi.fn<() => void>()}
        />
      </IntlProvider>,
    );
    await page.getByRole('button', { name: 'Plan multiple services' }).click();
    await page.getByRole('button', { name: 'Review dates' }).click();
    const theme = page.getByRole('textbox', { name: 'Theme' });
    const scripture = page.getByRole('textbox', { name: 'Scripture' });
    expect(canUnload()).toBeTruthy();
    await theme.fill('Freedom');
    await scripture.fill('Exodus 12');
    await page.getByRole('button', { name: 'Create drafts' }).click();
    await expect.element(theme).toBeDisabled();
    await expect.element(scripture).toBeDisabled();
    expect(canUnload()).toBeFalsy();

    creation.resolve('failed');
    await expect.element(theme).toBeEnabled();
    await expect.element(scripture).toBeEnabled();
    await expect.element(theme).toHaveValue('Freedom');
    await expect.element(scripture).toHaveValue('Exodus 12');
    expect(canUnload()).toBeFalsy();
  });
});
