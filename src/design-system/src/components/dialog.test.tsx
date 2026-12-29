import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Button } from './button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './dialog';

describe(Dialog, () => {
  it('returns focus to the trigger after Escape', async () => {
    await render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Edit service</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Service details</DialogTitle>
          <DialogDescription>Review the plan.</DialogDescription>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>,
    );

    const trigger = page.getByRole('button', { name: 'Edit service' });
    await trigger.click();

    await expect.element(page.getByRole('dialog', { name: 'Service details' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    await expect.element(trigger).toHaveFocus();
  });
});
