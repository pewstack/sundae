'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Toast as ToastPrimitive } from 'radix-ui';

export const ToastProvider = ToastPrimitive.Provider;
export const ToastAction = ToastPrimitive.Action;
export const ToastClose = ToastPrimitive.Close;

export function ToastViewport(props: React.ComponentProps<typeof ToastPrimitive.Viewport>) {
  return (
    <ToastPrimitive.Viewport
      {...props}
      data-slot="toast-viewport"
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 flex max-h-dvh flex-col gap-2 overflow-y-auto p-3 empty:hidden sm:start-auto sm:w-96',
        props.className,
      )}
    />
  );
}

export function Toast(props: React.ComponentProps<typeof ToastPrimitive.Root>) {
  return (
    <ToastPrimitive.Root
      {...props}
      data-slot="toast"
      className={cn(
        'flex items-center justify-between gap-2 rounded-md border border-border bg-popover p-2 ps-3 text-body-sm wrap-anywhere text-popover-foreground shadow-floating data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[swipe=move]:translate-y-(--radix-toast-swipe-move-y)',
        props.className,
      )}
    />
  );
}

export function ToastTitle(props: React.ComponentProps<typeof ToastPrimitive.Title>) {
  return (
    <ToastPrimitive.Title
      {...props}
      data-slot="toast-title"
      className={cn('text-label', props.className)}
    />
  );
}

export function ToastDescription(props: React.ComponentProps<typeof ToastPrimitive.Description>) {
  return (
    <ToastPrimitive.Description
      {...props}
      data-slot="toast-description"
      className={cn('text-caption text-muted-foreground', props.className)}
    />
  );
}
