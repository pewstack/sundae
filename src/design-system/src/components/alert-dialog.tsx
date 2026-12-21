'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { dialogContentStyles, dialogOverlayStyles } from './dialog';
import { useSurfaceAttributes } from './surface';

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
export const AlertDialogCancel = AlertDialogPrimitive.Cancel;
export const AlertDialogAction = AlertDialogPrimitive.Action;
export { DialogHeader as AlertDialogHeader, DialogFooter as AlertDialogFooter } from './dialog';

export function AlertDialogContent(
  props: React.ComponentProps<typeof AlertDialogPrimitive.Content>,
) {
  const surface = useSurfaceAttributes();

  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay
        {...surface}
        data-slot="dialog-overlay"
        className={dialogOverlayStyles}
      />
      <AlertDialogPrimitive.Content
        {...surface}
        {...props}
        data-slot="dialog-content"
        className={cn(dialogContentStyles, 'sm:max-w-md', props.className)}
      />
    </AlertDialogPrimitive.Portal>
  );
}

export function AlertDialogTitle(props: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      {...props}
      data-slot="dialog-title"
      className={cn('text-heading-3', props.className)}
    />
  );
}

export function AlertDialogDescription(
  props: React.ComponentProps<typeof AlertDialogPrimitive.Description>,
) {
  return (
    <AlertDialogPrimitive.Description
      {...props}
      data-slot="dialog-description"
      className={cn('text-body-sm text-muted-foreground', props.className)}
    />
  );
}
