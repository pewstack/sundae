import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Checkbox } from './checkbox';
import { Label } from './label';
import { RadioGroup, RadioGroupItem } from './radio-group';

describe(RadioGroup, () => {
  it('submits keyboard selections and a mixed checkbox as native form values', async () => {
    await render(
      <form aria-label="Settings">
        <RadioGroup aria-label="Audience" name="audience" defaultValue="team">
          <Label>
            <RadioGroupItem value="team" />
            Team
          </Label>
          <Label>
            <RadioGroupItem value="all" />
            Everyone
          </Label>
        </RadioGroup>
        <Label>
          <Checkbox name="notify" defaultChecked="indeterminate" />
          Notify
        </Label>
      </form>,
    );

    const form = page.getByRole('form').element();
    if (!(form instanceof HTMLFormElement)) {
      throw new TypeError('Expected a form');
    }

    expect(new FormData(form).has('notify')).toBeFalsy();

    await page.getByRole('radio', { name: 'Team' }).click();
    const everyone = page.getByRole('radio', { name: 'Everyone' });
    // Radix selects on focus while the arrow key is held.
    await userEvent.keyboard('{ArrowDown>}');

    await expect.element(everyone).toHaveFocus();

    await userEvent.keyboard('{/ArrowDown}');

    await expect.element(everyone).toBeChecked();

    await page.getByText('Notify').click();

    await expect.element(page.getByRole('checkbox', { name: 'Notify' })).toBeChecked();
    expect(Object.fromEntries(new FormData(form))).toStrictEqual({ audience: 'all', notify: 'on' });
  });
});
