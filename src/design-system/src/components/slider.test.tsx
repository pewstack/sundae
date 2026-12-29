import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Field } from './field';
import { Slider } from './slider';

describe(Slider, () => {
  it('exposes field errors on the focusable thumb', async () => {
    await render(
      <Field label="Volume" error="Lower the volume.">
        <Slider aria-label="Volume" />
      </Field>,
    );
    const slider = page.getByRole('slider', { name: 'Volume' });

    await expect.element(slider).toHaveAttribute('aria-invalid', 'true');
    await expect.element(slider).toHaveAccessibleDescription('Lower the volume.');
  });

  it('exposes the label and steps between limits by keyboard', async () => {
    await render(<Slider aria-label="Volume" defaultValue={[40]} step={5} max={60} />);
    const slider = page.getByRole('slider', { name: 'Volume' });

    await userEvent.tab();

    await expect.element(slider).toHaveFocus();

    await userEvent.keyboard('{ArrowRight}');

    await expect.element(slider).toHaveAttribute('aria-valuenow', '45');

    await userEvent.keyboard('{End}');

    await expect.element(slider).toHaveAttribute('aria-valuenow', '60');

    await userEvent.keyboard('{Home}');

    await expect.element(slider).toHaveAttribute('aria-valuenow', '0');
  });
});
