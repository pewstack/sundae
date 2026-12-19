'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { useSurfaceTheme } from './surface';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent(props: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  const theme = useSurfaceTheme();

  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={6}
        collisionPadding={12}
        data-theme={theme}
        {...props}
        data-slot="tooltip-content"
        className={cn(
          'z-50 w-fit max-w-[min(18rem,var(--radix-tooltip-content-available-width))] rounded-sm bg-foreground px-3 py-1.5 text-caption wrap-anywhere text-background shadow-raised',
          props.className,
        )}
      />
    </TooltipPrimitive.Portal>
  );
}
