import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { ChurchActions } from '../../contracts';
import messages from '../../locales/en.json';
import { ChurchTimezone } from './ChurchTimezone';

describe(ChurchTimezone, () => {
  it('keeps a saved time zone selected when the browser lists another name', async () => {
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ChurchTimezone
          timezone="US/Eastern"
          onSave={vi.fn<ChurchActions['setChurchTimezone']>()}
        />
      </IntlProvider>,
    );

    await expect
      .element(page.getByRole('combobox', { name: 'Church time zone' }))
      .toHaveValue('US/Eastern');
    await expect.element(page.getByRole('button', { name: 'Save time zone' })).toBeDisabled();
  });

  it('retains the selection when a save fails', async () => {
    const save = vi
      .fn<ChurchActions['setChurchTimezone']>()
      .mockRejectedValue(new Error('Save failed'));
    await render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <ChurchTimezone timezone="UTC" onSave={save} />
      </IntlProvider>,
    );
    const zone = page.getByRole('combobox', { name: 'Church time zone' });
    const button = page.getByRole('button', { name: 'Save time zone' });

    await expect.element(button).toBeDisabled();

    await zone.selectOptions('America/New_York');
    await button.click();

    expect(save).toHaveBeenCalledExactlyOnceWith('America/New_York');
    await expect.element(page.getByRole('alert')).toBeVisible();
    await expect.element(zone).toHaveValue('America/New_York');

    await zone.selectOptions('UTC');

    await expect.element(button).toBeDisabled();
    await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
  });
});
