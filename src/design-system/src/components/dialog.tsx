'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useSurfaceTheme } from './surface';

export const dialogOverlayStyles = 'fixed inset-0 z-50 bg-stage/48';
export const dialogContentStyles =
  'fixed inset-x-0 bottom-0 z-50 grid grid-cols-1 wrap-anywhere max-h-[90dvh] w-full gap-3 overflow-y-auto rounded-t-lg border border-border bg-popover p-4 text-body-sm text-popover-foreground shadow-overlay sm:top-1/2 sm:bottom-auto sm:mx-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-lg';

export function DialogHeader(props: React.ComponentProps<'div'>) {
  return <div {...props} data-slot="dialog-header" className={cn('grid gap-1', props.className)} />;
}

export function DialogTitle(props: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      {...props}
      data-slot="dialog-title"
      className={cn('text-heading-3', props.className)}
    />
  );
}

export function DialogDescription(props: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      {...props}
      data-slot="dialog-description"
      className={cn('text-body-sm text-muted-foreground', props.className)}
    />
  );
}

export function DialogFooter(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="dialog-footer"
      className={cn(
        'flex flex-wrap justify-end gap-2 max-sm:[&>[data-slot=button]]:grow',
        props.className,
      )}
    />
  );
}

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent(props: React.ComponentProps<typeof DialogPrimitive.Content>) {
  const theme = useSurfaceTheme();

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-theme={theme}
        data-slot="dialog-overlay"
        className={dialogOverlayStyles}
      />
      <DialogPrimitive.Content
        data-theme={theme}
        {...props}
        data-slot="dialog-content"
        className={cn(dialogContentStyles, props.className)}
      />
    </DialogPrimitive.Portal>
  );
}
