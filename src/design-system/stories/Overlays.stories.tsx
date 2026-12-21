import preview from '@sundae/storybook/preview';
import { expect, waitFor, within } from 'storybook/test';
import { storyMessages } from './messages';
import { ContextHelp, EditService } from './Overlays';
import { usage } from './usage';

const meta = preview.meta({
  title: 'Components/Overlays',
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Use Dialog to edit a record. Give it a title, description and visible close action. For a consequential change use AlertDialog, name the affected record and focus Cancel. Escape should restore focus to the trigger.

Use Popover for controls that belong to a specific trigger. Keep Tooltip hints supplementary and group them in a TooltipProvider. Wrap the trigger and content in the same Surface to preserve Stage colors through portals.`,
      },
    },
  },
});

export const DialogAndAlertDialog = meta.story({
  parameters: usage(`import { Button } from '@sundae/design-system/components/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@sundae/design-system/components/dialog';

<Dialog>
  <DialogTrigger asChild><Button>{t('service')}</Button></DialogTrigger>
  <DialogContent>
    <DialogTitle>{t('service')}</DialogTitle>
    <DialogDescription>{t('hall')}</DialogDescription>
    <DialogClose asChild><Button>{t('close')}</Button></DialogClose>
  </DialogContent>
</Dialog>;`),
  render: () => <EditService />,
  async play({ canvas, canvasElement, userEvent }) {
    const labels = storyMessages().Stories;
    const edit = canvas.getByRole('button', { name: labels.edit });
    const reset = canvas.getByRole('button', { name: labels.reset });
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(edit);
    const dialog = within(await page.findByRole('dialog'));
    await expect(dialog.getByRole('textbox')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(edit).toHaveFocus();
    });
    await userEvent.click(reset);
    const confirmation = within(await page.findByRole('alertdialog'));
    const cancel = confirmation.getByRole('button', { name: labels.cancel });
    await expect(cancel).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(reset).toHaveFocus();
    });
  },
});

export const TooltipAndPopover = meta.story({ render: () => <ContextHelp /> });
