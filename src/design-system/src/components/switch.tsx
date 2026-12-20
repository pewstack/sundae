'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Switch as SwitchPrimitive } from 'radix-ui';

export function Switch(props: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      {...props}
      data-slot="switch"
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-input p-0.5 transition-colors after:absolute after:top-1/2 after:left-1/2 after:h-target after:w-full after:min-w-target after:-translate-1/2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary',
        props.className,
      )}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none size-4 rounded-full bg-card shadow-raised transition-transform data-[state=checked]:translate-x-4"
      />
    </SwitchPrimitive.Root>
  );
}
