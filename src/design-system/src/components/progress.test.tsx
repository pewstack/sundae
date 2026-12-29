import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Progress } from './progress';

describe(Progress, () => {
  it('reports the actual count and percentage on a ring', async () => {
    await render(<Progress variant="ring" value={3} max={6} aria-label="Accepted" />);

    const ring = page.getByRole('progressbar', { name: 'Accepted' });

    await expect.element(ring).toHaveAttribute('aria-valuenow', '3');
    await expect.element(ring).toHaveAttribute('aria-valuemax', '6');
    await expect.element(ring).toHaveAttribute('aria-valuetext', '50%');
  });

  it('limits values to the available range', async () => {
    const view = await render(<Progress value={-1} aria-label="Upload" />);
    const bar = page.getByRole('progressbar', { name: 'Upload' });

    await expect.element(bar).toHaveAttribute('aria-valuenow', '0');

    await view.rerender(<Progress value={9} max={8} aria-label="Upload" />);

    await expect.element(bar).toHaveAttribute('aria-valuenow', '8');
  });
});
