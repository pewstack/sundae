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

describe(BatchDialog, () => {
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
    await theme.fill('Freedom');
    await scripture.fill('Exodus 12');
    await page.getByRole('button', { name: 'Create drafts' }).click();
    await expect.element(theme).toBeDisabled();
    await expect.element(scripture).toBeDisabled();

    creation.resolve('failed');
    await expect.element(theme).toBeEnabled();
    await expect.element(scripture).toBeEnabled();
    await expect.element(theme).toHaveValue('Freedom');
    await expect.element(scripture).toHaveValue('Exodus 12');
  });
});
