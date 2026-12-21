'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useSurfaceAttributes } from './surface';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export function PopoverContent(props: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const surface = useSurfaceAttributes();

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align="start"
        sideOffset={6}
        collisionPadding={12}
        {...surface}
        {...props}
        data-slot="popover-content"
        className={cn(
          'z-50 grid max-h-(--radix-popover-content-available-height) w-72 max-w-(--radix-popover-content-available-width) gap-2 overflow-y-auto rounded-lg border border-border bg-popover p-3 text-body-sm wrap-anywhere text-popover-foreground shadow-floating',
          props.className,
        )}
      />
    </PopoverPrimitive.Portal>
  );
}
