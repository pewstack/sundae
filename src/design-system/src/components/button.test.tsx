import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Button } from './button';

describe(Button, () => {
  it('keeps its name and prevents a second submission while busy', async () => {
    const view = await render(
      <Button type="submit" loading>
        Save
      </Button>,
    );
    const button = page.getByRole('button', { name: 'Save' });

    await expect.element(button).toBeDisabled();
    await expect.element(button).toHaveAttribute('aria-busy', 'true');

    await view.rerender(<Button type="submit">Save</Button>);

    await expect.element(button).toBeEnabled();
    await expect.element(button).not.toHaveAttribute('aria-busy');
  });

  it('keeps link semantics when composed with an anchor', async () => {
    await render(
      <Button asChild>
        <a href="#team">Team</a>
      </Button>,
    );

    const link = page.getByRole('link', { name: 'Team' });

    await expect.element(link).toHaveAttribute('href', '#team');
    await expect.element(link).not.toHaveAttribute('type');
  });
});
