import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Surface } from './surface';

describe(Surface, () => {
  it('keeps the app palette and focuses the safe action in a Stage confirmation', async () => {
    await render(
      <Surface data-palette="rose">
        <Surface data-theme="stage">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button>Remove member</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>Remove member?</AlertDialogTitle>
              <AlertDialogDescription>This removes access.</AlertDialogDescription>
              <AlertDialogCancel asChild>
                <Button>Cancel</Button>
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button>Remove</Button>
              </AlertDialogAction>
            </AlertDialogContent>
          </AlertDialog>
        </Surface>
      </Surface>,
    );

    const trigger = page.getByRole('button', { name: 'Remove member', exact: true });
    await trigger.click();
    const dialog = page.getByRole('alertdialog');

    await expect.element(dialog).toHaveAttribute('data-theme', 'stage');
    await expect.element(dialog).toHaveAttribute('data-palette', 'rose');
    await expect.element(page.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    await expect.element(trigger).toHaveFocus();
  });

  it('scopes a portalled menu to the trigger and skips disabled actions', async () => {
    await render(
      <Surface data-theme="stage">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>Actions</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem disabled>Delete</DropdownMenuItem>
            <DropdownMenuItem>Rename</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Surface>,
    );

    const trigger = page.getByRole('button', { name: 'Actions' });
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');

    await expect.element(page.getByRole('menu')).toHaveAttribute('data-theme', 'stage');
    await expect.element(page.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    await expect.element(trigger).toHaveFocus();
  });
});
